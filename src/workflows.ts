import { createAsset, createTransitions } from './art';
import { colorHex, colorNumber, cloneFrame, composite, type Asset, type AssetKind, type Frame } from './domain';
import { analyze, Raster, validateAsset, type DrawCommand, type Region } from './engine';

export type GenerationRequest = {
  prompt: string; operation: 'create'|'animate'|'edit'; width: number; height: number; kind: AssetKind; frames: number;
  directions: string[]; palette: string[]; strict: boolean; style: string; perspective: string;
  iterations: number; provider: 'local' | 'openai'; model: string; maxTokens: number;
  source?: Asset; region?: Region; lockedColors?: string[]; frameIndex?: number; fps: number; motion: string;
  reference?:Asset; layerId?:string;
  critiqueModel?:string; timeoutSeconds?:number; retries?:number; maxCost?:number; inputRate?:number; outputRate?:number;
  lighting?:string;
  projection?:{azimuth:number;elevation:number;ratio:number};
};
export type Activity = { stage: string; message: string };
export type GenerationResult = { asset: Asset; notes: string[]; usage?: { input: number; output: number; cost?:number }; score: number };
export function nearestColor(value: number, palette: string[]): number {
  if(!value || !palette.length) return value;
  const rgb=[value>>>24,(value>>>16)&255,(value>>>8)&255];
  let best=0,dist=Infinity;
  for(const hex of palette) {
    const n=colorNumber(hex), d=(rgb[0]-(n>>>24))**2+(rgb[1]-((n>>>16)&255))**2+(rgb[2]-((n>>>8)&255))**2;
    if(d<dist) {dist=d;best=n;}
  }
  return best;
}
export function enforcePalette(asset: Asset, palette: string[]) {
  const cache=new Map<number,number>();
  for(const f of asset.frames) for(const l of f.layers) l.pixels=l.pixels.map(v=>{
    if(!cache.has(v)) cache.set(v,nearestColor(v,palette)); return cache.get(v)!;
  });
}
export function localMotif(prompt: string): string | null {
  const p=prompt.toLowerCase();
  if(/potion|bottle|elixir/.test(p)) return 'potion';
  if(/crystal|gem|shard/.test(p)) return 'crystal';
  if(/building|house|cottage|hut/.test(p)) return 'building';
  if(/tree|plant|bush|vegetation/.test(p)) return 'tree';
  if(/chest|treasure/.test(p)) return 'chest';
  if(/creature|dragon|monster|lizard|beast/.test(p)) return 'creature';
  if(/sword|blade|weapon/.test(p) && !/knight|warrior|character/.test(p)) return 'sword';
  if(/terrain|grass|floor|tile|water|road/.test(p)) return 'terrain';
  if(/knight|warrior|soldier|armor|armour|sword|character|humanoid|walk|idle/.test(p)) return 'knight';
  return null;
}
// Motion is derived from one approved frame, so color and equipment stay consistent.
export function animateAsset(source: Asset, count: number, directions: string[], motion: string, fps: number,baseIndex=0): Asset {
  const out=structuredClone(source), base=source.frames[baseIndex]??source.frames[0], frames:Frame[]=[];
  const w=source.width,h=source.height;
  const views=new Map<string,Asset>();
  for(const direction of directions) for(let i=0;i<count;i++) {
    if(source.identity.features.includes('knight') && direction!==base.direction) {
      let view=views.get(direction);
      if(!view) {view=createAsset(source.name,source.kind,w,h,'knight',count,[direction],{style:source.style,perspective:source.perspective,motion,directional:true});views.set(direction,view);}
      const f=view.frames[i];f.duration=Math.max(10,Math.round(1000/fps));
      const sourceColors=[...new Set(base.layers.flatMap(l=>l.pixels).filter(Boolean))].map(colorHex);
      if(sourceColors.length)for(const l of f.layers)l.pixels=l.pixels.map(v=>nearestColor(v,sourceColors));
      frames.push(f);continue;
    }
    const f=cloneFrame(base); f.direction=direction; f.duration=Math.max(10,Math.round(1000/fps));
    const phase=i/count*Math.PI*2;
    for(const l of f.layers) {
      const original=[...l.pixels]; l.pixels.fill(0);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        const v=original[y*w+x]; if(!v) continue;
        const action=motion.toLowerCase(),lower=y>h*.67;
        const amount=action.includes('idle')?0:Math.round(Math.sin(phase)*(w/(action.includes('run')?9:16)));
        const dx=source.kind==='character' && lower?amount*(x<w/2?1:-1):0;
        const strike=/attack|cast|swing|strike/.test(action) && x>w*.7 && y<h*.7 ? Math.max(0,Math.sin(phase)) : 0;
        const dy=Math.round((Math.cos(phase)-1)*(action.includes('heavy')?1.5:.65)+strike*h*.14);
        const reach=Math.round(strike*w*.13);
        if(source.kind!=='character' && /water|wave|flow/.test(action) && v) {
          const wave=Math.round(Math.sin(phase+y*.3));const nx=(x+wave+w)%w;
          l.pixels[y*w+nx]=v;continue;
        }
        const nx=x+dx+reach,ny=y+dy;
        if(nx>=0&&nx<w&&ny>=0&&ny<h) l.pixels[ny*w+nx]=v;
      }
    }
    frames.push(f);
  }
  out.frames=frames; return out;
}
export function paletteCommands(commands:DrawCommand[],palette:string[]):DrawCommand[] {
  const map=(c:string)=>colorHex(nearestColor(colorNumber(c),palette));
  return commands.map(c=>c.type==='pattern'?{...c,color:map(c.color),from:map(c.from)}:{...c,color:map(c.color)});
}
export function applyRevision(asset: Asset, commands: DrawCommand[], region?: Region, lockedColors: string[]=[],layerId?:string): Asset {
  const out=structuredClone(asset), locked=new Set(lockedColors.map(colorNumber));
  for(const f of out.frames) {
    if(f.locked) continue;
    const l=layerId?f.layers.find(l=>l.id===layerId):f.layers[f.layers.length-1]; if(!l || l.locked) continue;
    const before=[...l.pixels], r=new Raster(out.width,out.height,l.pixels);
    commands.forEach(c=>r.execute(c));
    for(let i=0;i<l.pixels.length;i++) {
      const x=i%out.width,y=Math.floor(i/out.width);
      const protectedRegion=asset.lockedRegions?.some(q=>x>=q.x&&y>=q.y&&x<q.x+q.w&&y<q.y+q.h);
      if(locked.has(before[i]) || protectedRegion || (region && (x<region.x||y<region.y||x>=region.x+region.w||y>=region.y+region.h))) l.pixels[i]=before[i];
    }
  }
  return out;
}
export function localGenerate(req: GenerationRequest): GenerationResult {
  const motif=localMotif(req.prompt);
  if(!motif && !req.source) throw new Error('Local mode supports knights, potions, crystals and terrain. Connect OpenAI for other descriptions.');
  let asset: Asset;
  if(req.source && req.operation!=='create') {
    const match=req.prompt.match(/#[0-9a-f]{6}/ig);
    if(req.operation==='edit' && match && match.length>=2) {
      asset=structuredClone(req.source);
      const index=req.frameIndex??0,target=asset.frames[index];
      if(!target)throw new Error('The selected frame does not exist.');
      const color=req.strict?colorHex(nearestColor(colorNumber(match[1]),req.palette)):match[1];
      asset.frames[index]=applyRevision({...asset,frames:[target]},[{type:'replace',from:match[0],color}],req.region,req.lockedColors,req.layerId).frames[0];
    }
    else if(req.operation==='edit') throw new Error('Local edits require two hex colors, for example replace #70859a with #4f6077.');
    else {
      if(req.directions.length>1 && !req.source.identity.features.includes('knight'))
        throw new Error('Local directional animation requires a knight reference. Select OpenAI for other directional views.');
      asset=animateAsset(req.source,req.frames,req.directions,req.motion||req.prompt,req.fps,req.frameIndex??0);
    }
  } else {
    const name=req.prompt.slice(0,40).replace(/[.!?].*$/,'') || 'New asset';
    asset=req.kind==='tileset' && /transition|wang|autotil|bitmask/i.test(req.prompt)
      ?createTransitions(name,req.width,req.height)
      :createAsset(name,req.kind,req.width,req.height,motif!,req.frames,req.directions,{style:req.style,perspective:req.perspective,motion:req.motion||req.prompt,projection:req.projection});
    if(req.directions.length>1 && motif!=='knight' && req.kind!=='tileset')
      throw new Error('Local directional views are available for knights. Select OpenAI for other assets.');
    asset.style=req.style; asset.perspective=req.perspective;
    if(req.kind==='tileset')asset.tileSize=Math.min(req.width,req.height);
    asset.identity.palette=[...req.palette];
    asset.identity.lighting=req.lighting??'Upper left';
    if(req.reference?.identity.palette.length) {
      enforcePalette(asset,req.reference.identity.palette);
      asset.identity.palette=[...req.reference.identity.palette];
    }
    applyStyle(asset,req.style);
    if(req.lighting && req.lighting!=='Upper left')relight(asset,req.lighting);
  }
  if(req.strict && req.operation!=='edit') enforcePalette(asset,req.palette);
  if(req.operation!=='edit') for(const f of asset.frames) f.duration=Math.max(10,Math.round(1000/req.fps));
  const issues=validateAsset(asset,req.strict?req.palette:undefined);
  const stats=analyze(asset.frames[0],asset.width,asset.height);
  const notes=[...issues,stats.bounds?'Silhouette and pixel grid verified.':'The artwork is empty.'];
  if(req.operation==='animate'&&req.directions.length>1)notes.push('Additional knight views use the shared local character design. Other sprites require a vision provider for new views.');
  return {asset,notes,score:issues.length?0:stats.bounds?1:0};
}
export function relight(asset:Asset,lighting:string) {
  const ramp=['#38445c','#4f6077','#70859a','#a2b3bf','#d7d9d2'].map(colorNumber);
  const warm=['#56382d','#885335','#b87b42','#e6ac58','#ffe08b'].map(colorNumber);
  const dx=lighting.includes('right')?1:lighting==='Top'?0:-1,dy=lighting.includes('Lower')?1:-1;
  for(const f of asset.frames)for(const l of f.layers) {
    const before=[...l.pixels],w=asset.width,h=asset.height;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
      const i=y*w+x,v=before[i],r=[ramp,warm].find(a=>a.includes(v));if(!r)continue;
      const nx=x+dx,ny=y+dy,neighbor=nx<0||ny<0||nx>=w||ny>=h?0:before[ny*w+nx];
      const at=r.indexOf(v);
      if(!neighbor && at<r.length-1)l.pixels[i]=r[at+1];
      else if(r.includes(neighbor)&&r.indexOf(neighbor)<at-1)l.pixels[i]=r[Math.max(0,at-1)];
    }
  }
}
export function applyStyle(asset:Asset,style:string) {
  const lower=style.toLowerCase();
  if(!/monochrome|limited palette|outline.free|minimalist|dithered|8.bit|handheld/.test(lower))return;
  for(const f of asset.frames)for(const l of f.layers) {
    if(/monochrome|handheld|8.bit|limited palette/.test(lower)) {
      const palette=lower.includes('monochrome')?['#202030','#555568','#9999aa','#eeeeee']
        :lower.includes('handheld')?['#0f380f','#306230','#8bac0f','#9bbc0f']
        :lower.includes('8-bit')?['#211c30','#453553','#38445c','#70859a','#f4e5c4','#885335','#e6ac58','#397460','#61a272','#b95755']
        :asset.identity.palette.slice(0,8);
      l.pixels=l.pixels.map(v=>nearestColor(v,palette));
    }
    if(/minimalist|outline.free|dithered/.test(lower)) {
      const before=[...l.pixels],w=asset.width,h=asset.height;
      for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++) {
        const i=y*w+x,v=before[i];if(!v)continue;
        const neighbors=[before[i-1],before[i+1],before[i-w],before[i+w]];
        if(lower.includes('outline') && (v>>>8)===0x211c30 && neighbors.includes(0)) {
          const replacement=neighbors.find(n=>n && n!==v);if(replacement)l.pixels[i]=replacement;
        }
        if(lower.includes('minimalist') && !neighbors.includes(v)) {
          const repeated=neighbors.find(n=>n && neighbors.filter(k=>k===n).length>=2);if(repeated)l.pixels[i]=repeated;
        }
        if(lower.includes('dithered') && (x+y)%2===0 && neighbors[0] && neighbors[0]===neighbors[1] && neighbors[0]!==v)l.pixels[i]=neighbors[0];
      }
    }
  }
}
export function summarizeColors(frame: Frame, width: number, height: number) {
  return [...new Set(composite(frame,width*height).filter(Boolean).map(colorHex))];
}
