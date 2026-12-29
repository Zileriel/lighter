import { promises as fs } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { createAsset } from '../src/art';
import { animateAsset, enforcePalette, applyRevision } from '../src/workflows';
import { DEFAULT_PALETTE, type Asset, type AssetKind } from '../src/domain';
import { analyze, validateAsset } from '../src/engine';
import { framePng } from '../server/render';
import { runAgent } from '../server/agent';
import type { GenerationRequest } from '../src/workflows';
const cases:{name:string;w:number;h:number;motif:string;kind:AssetKind;frames?:number;dirs?:string[];motion?:string;edit?:boolean}[]=[
  {name:'Limited potion',w:16,h:16,motif:'potion',kind:'sprite'},
  {name:'Fantasy weapon',w:32,h:32,motif:'sword',kind:'sprite'},
  {name:'Forest creature',w:64,h:64,motif:'creature',kind:'sprite'},
  {name:'Humanoid',w:32,h:48,motif:'knight',kind:'character'},
  {name:'Turnaround',w:32,h:48,motif:'knight',kind:'character',dirs:['South','East','North','West']},
  {name:'Eight direction walk',w:32,h:48,motif:'knight',kind:'character',frames:6,dirs:['South','Southeast','East','Northeast','North','Northwest','West','Southwest'],motion:'walk'},
  {name:'Idle from sprite',w:32,h:40,motif:'knight',kind:'character',frames:4,motion:'idle'},
  {name:'Attack',w:32,h:40,motif:'knight',kind:'character',frames:6,motion:'attack'},
  {name:'Grass terrain',w:16,h:16,motif:'terrain',kind:'tileset'},
  {name:'Terrain transition',w:16,h:16,motif:'terrain',kind:'tileset'},
  {name:'Isometric building',w:64,h:64,motif:'building',kind:'sprite'},
  {name:'Forest prop',w:32,h:40,motif:'tree',kind:'sprite'},
  {name:'Targeted recolor',w:32,h:40,motif:'knight',kind:'character',edit:true},
  {name:'Frame revision',w:32,h:40,motif:'knight',kind:'character',frames:4,motion:'walk',edit:true},
];
const root=path.resolve('dist/evaluation');await fs.mkdir(root,{recursive:true});
const report:{name:string;file:string;frames:number;milliseconds:number;issues:string[];stats:ReturnType<typeof analyze>;review:string}[]=[];
for(const c of cases) {
  const start=performance.now();
  let a:Asset=createAsset(c.name,c.kind,c.w,c.h,c.motif,1,c.dirs??['South']);
  if(c.frames)a=animateAsset(a,c.frames,c.dirs??['South'],c.motion??'idle',8);
  if(c.edit) {
    const changed=applyRevision({...a,frames:[a.frames[0]]},[{type:'replace',from:'#b95755',color:'#61a272'}]);
    a.frames[0]=changed.frames[0];
  }
  const palette=c.name==='Limited potion'?DEFAULT_PALETTE.slice(0,12):DEFAULT_PALETTE;
  enforcePalette(a,palette);
  const issues=validateAsset(a,palette),stats=analyze(a.frames[0],a.width,a.height);
  const scale=Math.min(6,Math.floor(128/Math.max(a.width,a.height)));
  const cellW=a.width*scale+8,cellH=a.height*scale+8,cols=Math.min(8,a.frames.length),rows=Math.ceil(a.frames.length/cols);
  const overlays=await Promise.all(a.frames.map(async(f,i)=>({input:await sharp(framePng(a,f,scale)).png().toBuffer(),left:(i%cols)*cellW+4,top:Math.floor(i/cols)*cellH+4})));
  const file=c.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.png';
  await sharp({create:{width:cellW*cols,height:cellH*rows,channels:4,background:'#252730'}}).composite(overlays).png().toFile(path.join(root,file));
  report.push({name:c.name,file,frames:a.frames.length,milliseconds:Math.round(performance.now()-start),issues,stats,review:'Human artistic review pending'});
}
if(process.env.PIXEL_EVALUATE_PROVIDER==='1') {
  const req:GenerationRequest={prompt:'A red health potion',operation:'create',width:16,height:16,kind:'sprite',frames:1,directions:['South'],palette:DEFAULT_PALETTE,strict:true,style:'Classic RPG',perspective:'Side view',iterations:1,provider:'openai',model:process.env.PIXEL_MODEL||'gpt-4.1',maxTokens:6000,fps:8,motion:''};
  const result=await runAgent(req,()=>{},new AbortController().signal);
  await fs.writeFile(path.join(root,'provider-potion.png'),framePng(result.asset,result.asset.frames[0],8));
  await fs.writeFile(path.join(root,'provider-usage.json'),JSON.stringify(result.usage??{},null,2));
}
await fs.writeFile(path.join(root,'report.json'),JSON.stringify(report,null,2));
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
await fs.writeFile(path.join(root,'index.html'),'<!doctype html><meta charset="utf-8"><title>Pixel Atelier evaluation</title><style>body{background:#1d1e24;color:#eee;font:15px system-ui;margin:32px}section{border:1px solid #444;padding:16px;margin:16px 0}img{image-rendering:pixelated;max-width:100%}small{color:#aaa}</style><h1>Pixel Atelier evaluation</h1><p>Rendered local outputs. Artistic judgments require human review.</p>'+report.map(r=>'<section><h2>'+escape(r.name)+'</h2><img src="'+r.file+'"><p>'+r.frames+' frames · '+r.milliseconds+' ms · '+r.stats.colors+' colors · '+r.stats.isolated+' isolated pixels</p><small>'+escape(r.issues.join('; ')||r.review)+'</small></section>').join(''));
console.log('Evaluation report: '+path.join(root,'index.html'));
