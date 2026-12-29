import sharp from 'sharp';
import { z } from 'zod';
import { colorHex, makeFrame, uid, type Asset, type AssetKind } from '../src/domain';
export const imageImportSchema=z.object({
  name:z.string().min(1).max(100),data:z.string().max(22000000),
  columns:z.number().int().min(1).max(128),rows:z.number().int().min(1).max(128),
  duration:z.number().int().min(10).max(65535),kind:z.enum(['sprite','character','tileset','effect'])
});
export async function importImage(input:z.infer<typeof imageImportSchema>):Promise<Asset> {
  const data=Buffer.from(input.data,'base64');
  if(data.length>16000000)throw new Error('Image exceeds the 16 MB limit.');
  const image=sharp(data,{animated:true,limitInputPixels:8000000}),meta=await image.metadata();
  if(!['png','gif','webp','jpeg'].includes(meta.format??''))throw new Error('Unsupported image format.');
  const width=meta.width??0,height=meta.pageHeight??meta.height??0,pages=meta.pages??1;
  const sheet=input.columns*input.rows;
  if(sheet>1&&pages>1)throw new Error('Import an animation or a sprite sheet one at a time.');
  if(!width||!height||width%input.columns||height%input.rows)throw new Error('Sheet dimensions must divide evenly into the selected grid.');
  const w=width/input.columns,h=height/input.rows;
  if(w>256||h>256||sheet*pages>128)throw new Error('Each frame must be at most 256 × 256, with at most 128 frames.');
  const {data:raw}=await image.ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const frames=[];
  for(let page=0;page<pages;page++)for(let row=0;row<input.rows;row++)for(let col=0;col<input.columns;col++) {
    const f=makeFrame(w,h);f.duration=Math.max(10,meta.delay?.[page]??input.duration);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
      const at=((page*height+row*h+y)*width+col*w+x)*4;
      f.layers[0].pixels[y*w+x]=raw[at+3]<128?0:((raw[at]<<24)|(raw[at+1]<<16)|(raw[at+2]<<8)|255)>>>0;
    }
    frames.push(f);
  }
  const palette=[...new Set(frames.flatMap(f=>f.layers[0].pixels).filter(Boolean).map(colorHex))].slice(0,256);
  return {id:uid(),name:input.name,kind:input.kind as AssetKind,width:w,height:h,frames,style:'Imported',perspective:'Side view',tags:['imported'],revisions:[],
    ...(input.kind==='tileset'?{tileSize:Math.min(w,h)}:{}),
    identity:{id:uid(),description:input.name,palette,proportions:'',features:[],lighting:'Upper left',approved:false}};
}
