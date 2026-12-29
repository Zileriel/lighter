import { z } from 'zod';
import { cloneFrame, composite, makeLayer, uid, type Asset } from '../src/domain';
import { analyze, edgeSignature, Raster, transformRegion } from '../src/engine';
import { applyRevision, paletteCommands } from '../src/workflows';
import { commandSchema } from './schema';
import { framePng } from './render';
const index=z.number().int().min(0).max(127);
const region=z.object({x:z.number().int().min(0).max(255),y:z.number().int().min(0).max(255),
  w:z.number().int().min(1).max(256),h:z.number().int().min(1).max(256)});
export const toolSchema=z.discriminatedUnion('tool',[
  z.object({tool:z.literal('inspect'),frame:index}),
  z.object({tool:z.literal('preview'),frame:index,scale:z.number().int().min(1).max(8)}),
  z.object({tool:z.literal('edges'),frame:index}),
  z.object({tool:z.literal('compare'),a:index,b:index}),
  z.object({tool:z.literal('draw'),frame:index,layerId:z.string().uuid(),commands:z.array(commandSchema).max(400)}),
  z.object({tool:z.literal('transform'),frame:index,layerId:z.string().uuid(),region,dx:z.number().int().min(-256).max(256),
    dy:z.number().int().min(-256).max(256),mode:z.enum(['move','copy','flipX','flipY','rotate'])}),
  z.object({tool:z.literal('layer'),frame:index,action:z.enum(['create','rename','delete','duplicate','up','down','visible','lock','merge']),
    layerId:z.string().uuid().optional(),name:z.string().min(1).max(100).optional()}),
  z.object({tool:z.literal('frame'),frame:index,action:z.enum(['duplicate','delete','lock','duration']),
    duration:z.number().int().min(10).max(65535).optional()})
]);
export type PixelTool=z.infer<typeof toolSchema>;
// A batch works on a copy. Invalid operations never partially modify the caller's asset.
export function executeTools(source:Asset,input:unknown,palette?:string[]) {
  const calls=z.array(toolSchema).max(100).parse(input),asset=structuredClone(source),results:unknown[]=[];
  for(const c of calls) {
    const f=asset.frames['frame' in c?c.frame:0];
    if(!f)throw new Error('Frame does not exist.');
    if(c.tool==='inspect') {results.push({tool:c.tool,...analyze(f,asset.width,asset.height),layers:f.layers.map(l=>({id:l.id,name:l.name,locked:l.locked,visible:l.visible}))});continue;}
    if(c.tool==='preview') {results.push({tool:c.tool,png:framePng(asset,f,c.scale).toString('base64')});continue;}
    if(c.tool==='edges') {results.push({tool:c.tool,edges:edgeSignature(composite(f,asset.width*asset.height),asset.width,asset.height)});continue;}
    if(c.tool==='compare') {
      const a=asset.frames[c.a],b=asset.frames[c.b];if(!a||!b)throw new Error('Comparison frame does not exist.');
      const x=composite(a,asset.width*asset.height),y=composite(b,asset.width*asset.height);
      results.push({tool:c.tool,changed:x.filter((v,i)=>v!==y[i]).length});continue;
    }
    if(f.locked && !(c.tool==='frame'&&c.action==='lock'))throw new Error('Frame is locked.');
    if(c.tool==='draw') {
      if(!f.layers.some(l=>l.id===c.layerId&&!l.locked))throw new Error('Layer is missing or locked.');
      const revised=applyRevision({...asset,frames:[f]},palette?paletteCommands(c.commands,palette):c.commands,undefined,[],c.layerId);
      asset.frames[c.frame]=revised.frames[0];
    } else if(c.tool==='transform') {
      const l=f.layers.find(l=>l.id===c.layerId);if(!l||l.locked)throw new Error('Layer is missing or locked.');
      const before=[...l.pixels];transformRegion(new Raster(asset.width,asset.height,l.pixels),c.region,c.dx,c.dy,c.mode);
      for(let y=0;y<asset.height;y++)for(let x=0;x<asset.width;x++)
        if(asset.lockedRegions?.some(r=>x>=r.x&&y>=r.y&&x<r.x+r.w&&y<r.y+r.h))l.pixels[y*asset.width+x]=before[y*asset.width+x];
    } else if(c.tool==='layer') {
      const i=f.layers.findIndex(l=>l.id===c.layerId),l=f.layers[i];
      if(c.action==='create') {if(f.layers.length>=16)throw new Error('Layer limit reached.');f.layers.push(makeLayer(asset.width,asset.height,c.name));}
      else {
        if(!l)throw new Error('Layer does not exist.');
        if(c.action==='lock')l.locked=!l.locked;
        else if(l.locked)throw new Error('Layer is locked.');
        else if(c.action==='rename'&&c.name)l.name=c.name;
        else if(c.action==='visible')l.visible=!l.visible;
        else if(c.action==='delete'&&f.layers.length>1)f.layers.splice(i,1);
        else if(c.action==='duplicate'&&f.layers.length<16)f.layers.splice(i+1,0,{...structuredClone(l),id:uid(),name:(l.name+' copy').slice(0,100)});
        else if(c.action==='up'&&i<f.layers.length-1)[f.layers[i],f.layers[i+1]]=[f.layers[i+1],f.layers[i]];
        else if(c.action==='down'&&i>0)[f.layers[i],f.layers[i-1]]=[f.layers[i-1],f.layers[i]];
        else if(c.action==='merge'&&i>0) {
          const below=f.layers[i-1];if(below.locked)throw new Error('Lower layer is locked.');
          if(l.visible)l.pixels.forEach((v,n)=>{if(v)below.pixels[n]=v;});f.layers.splice(i,1);
        }
      }
    } else if(c.tool==='frame') {
      if(c.action==='lock')f.locked=!f.locked;
      else if(c.action==='duplicate'&&asset.frames.length<128)asset.frames.splice(c.frame+1,0,cloneFrame(f));
      else if(c.action==='delete'&&asset.frames.length>1)asset.frames.splice(c.frame,1);
      else if(c.action==='duration'&&c.duration)f.duration=c.duration;
    }
    results.push({tool:c.tool,ok:true});
  }
  return {asset,results};
}
