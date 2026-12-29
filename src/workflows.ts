import { createAsset } from './art';
import { colorHex, colorNumber, cloneFrame, composite, type Asset, type AssetKind, type Frame } from './domain';
import { analyze, Raster, validateAsset, type DrawCommand, type Region } from './engine';

export type GenerationRequest = {
  prompt: string; operation: 'create'|'animate'|'edit'; width: number; height: number; kind: AssetKind; frames: number;
  directions: string[]; palette: string[]; strict: boolean; style: string; perspective: string;
  iterations: number; provider: 'local' | 'openai'; model: string; maxTokens: number;
  source?: Asset; region?: Region; lockedColors?: string[]; frameIndex?: number; fps: number; motion: string;
};
export type Activity = { stage: string; message: string };
export type GenerationResult = { asset: Asset; notes: string[]; usage?: { input: number; output: number }; score: number };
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
  if(/terrain|grass|floor|tile|water|road/.test(p)) return 'terrain';
  if(/knight|warrior|soldier|armor|armour|sword|character|humanoid|walk|idle/.test(p)) return 'knight';
  return null;
}
// Motion is derived from one approved frame, so color and equipment stay consistent.
export function animateAsset(source: Asset, count: number, directions: string[], motion: string, fps: number): Asset {
  const out=structuredClone(source), base=source.frames[0], frames:Frame[]=[];
  const w=source.width,h=source.height;
  for(const direction of directions) for(let i=0;i<count;i++) {
    const f=cloneFrame(base); f.direction=direction; f.duration=Math.max(10,Math.round(1000/fps));
    const phase=i/count*Math.PI*2;
    for(const l of f.layers) {
      const original=[...l.pixels]; l.pixels.fill(0);
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        const v=original[y*w+x]; if(!v) continue;
        const lower=y>h*.64, amount=motion.toLowerCase().includes('idle')?0:Math.round(Math.sin(phase)*(w/16));
        const dx=lower?amount*(x<w/2?1:-1):0;
        const dy=Math.round((Math.cos(phase)-1)*(motion.toLowerCase().includes('heavy')?1.5:.65));
        const nx=x+dx,ny=y+dy;
        if(nx>=0&&nx<w&&ny>=0&&ny<h) l.pixels[ny*w+nx]=v;
      }
    }
    frames.push(f);
  }
  out.frames=frames; return out;
}
export function applyRevision(asset: Asset, commands: DrawCommand[], region?: Region, lockedColors: string[]=[]): Asset {
  const out=structuredClone(asset), locked=new Set(lockedColors.map(colorNumber));
  for(const f of out.frames) {
    if(f.locked) continue;
    const l=f.layers[f.layers.length-1]; if(!l || l.locked) continue;
    const before=[...l.pixels], r=new Raster(out.width,out.height,l.pixels);
    commands.forEach(c=>r.execute(c));
    for(let i=0;i<l.pixels.length;i++) {
      const x=i%out.width,y=Math.floor(i/out.width);
      if(locked.has(before[i]) || (region && (x<region.x||y<region.y||x>=region.x+region.w||y>=region.y+region.h))) l.pixels[i]=before[i];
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
    if(req.operation==='edit' && match && match.length>=2) asset=applyRevision(req.source,[{type:'replace',from:match[0],color:match[1]}],req.region,req.lockedColors);
    else if(req.operation==='edit') throw new Error('Local edits require two hex colors, for example replace #70859a with #4f6077.');
    else asset=animateAsset(req.source,req.frames,req.directions,req.motion||req.prompt,req.fps);
  } else {
    asset=createAsset(req.prompt.slice(0,40).replace(/[.!?].*$/,'') || 'New asset',req.kind,req.width,req.height,motif!,req.frames,req.directions);
    asset.style=req.style; asset.perspective=req.perspective;
  }
  if(req.strict) enforcePalette(asset,req.palette);
  if(req.operation!=='edit') for(const f of asset.frames) f.duration=Math.max(10,Math.round(1000/req.fps));
  const issues=validateAsset(asset,req.strict?req.palette:undefined);
  const stats=analyze(asset.frames[0],asset.width,asset.height);
  return {asset,notes:[...issues,stats.bounds?'Silhouette and pixel grid verified.':'The artwork is empty.'],score:issues.length?0:stats.bounds?1:0};
}
export function summarizeColors(frame: Frame, width: number, height: number) {
  return [...new Set(composite(frame,width*height).filter(Boolean).map(colorHex))];
}
