import { deflateSync } from 'node:zlib';
import sharp from 'sharp';
import { zipSync, strToU8 } from 'fflate';
import { z } from 'zod';
import { composite, pixelBytes, type Asset, type Project } from '../src/domain';
import { framePng } from './render';

export const exportOptions=z.object({
  format:z.enum(['png','indexed','sheet','frames','gif','webp','apng','metadata','palette','project','bundle']),
  columns:z.number().int().min(1).max(128).default(4),spacing:z.number().int().min(0).max(32).default(0),
  padding:z.number().int().min(0).max(32).default(0),extrusion:z.number().int().min(0).max(8).default(0),
  powerOfTwo:z.boolean().default(false),scale:z.number().int().min(1).max(8).default(1),
  anchorX:z.number().min(0).max(1).default(.5),anchorY:z.number().min(0).max(1).default(1),
  engine:z.enum(['generic','Godot','Unity','GameMaker','Tiled']).default('generic'),
  order:z.enum(['timeline','direction']).default('timeline'),frame:z.number().int().min(0).max(127).default(0)
});
export type ExportOptions=z.infer<typeof exportOptions>;
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++) c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(data:Buffer) {let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function chunk(type:string,data:Buffer) {
  const name=Buffer.from(type), out=Buffer.alloc(data.length+12);
  out.writeUInt32BE(data.length);name.copy(out,4);data.copy(out,8);
  out.writeUInt32BE(crc32(Buffer.concat([name,data])),8+data.length);return out;
}
const signature=Buffer.from([137,80,78,71,13,10,26,10]);
function header(w:number,h:number,type:number) {
  const b=Buffer.alloc(13);b.writeUInt32BE(w);b.writeUInt32BE(h,4);b[8]=8;b[9]=type;return chunk('IHDR',b);
}
function scanlines(pixels:number[],w:number,h:number,scale:number,index?:Map<number,number>) {
  const channels=index?1:4, width=w*scale, data=Buffer.alloc((width*channels+1)*h*scale);
  for(let y=0;y<h*scale;y++) for(let x=0;x<width;x++) {
    const v=pixels[Math.floor(y/scale)*w+Math.floor(x/scale)], at=y*(width*channels+1)+1+x*channels;
    if(index) data[at]=index.get(v)??0;
    else {data[at]=v>>>24;data[at+1]=(v>>>16)&255;data[at+2]=(v>>>8)&255;data[at+3]=v&255;}
  }
  return deflateSync(data);
}
export function indexedPng(asset:Asset,frame=0,scale=1) {
  const pixels=composite(asset.frames[frame],asset.width*asset.height), colors=[...new Set([0,...pixels])];
  if(colors.length>256) throw new Error('Indexed PNG requires at most 256 colors including transparency.');
  const index=new Map(colors.map((v,i)=>[v,i])), plte=Buffer.alloc(colors.length*3);
  colors.forEach((v,i)=>{plte[i*3]=v>>>24;plte[i*3+1]=(v>>>16)&255;plte[i*3+2]=(v>>>8)&255;});
  return Buffer.concat([signature,header(asset.width*scale,asset.height*scale,3),chunk('PLTE',plte),chunk('tRNS',Buffer.from([0])),
    chunk('IDAT',scanlines(pixels,asset.width,asset.height,scale,index)),chunk('IEND',Buffer.alloc(0))]);
}
export function apng(asset:Asset,scale=1) {
  const w=asset.width,h=asset.height, actl=Buffer.alloc(8);actl.writeUInt32BE(asset.frames.length);
  const chunks=[signature,header(w*scale,h*scale,6),chunk('acTL',actl)];let seq=0;
  for(const [i,f] of asset.frames.entries()) {
    const fc=Buffer.alloc(26);fc.writeUInt32BE(seq++);fc.writeUInt32BE(w*scale,4);fc.writeUInt32BE(h*scale,8);
    fc.writeUInt16BE(Math.min(65535,f.duration),20);fc.writeUInt16BE(1000,22);
    chunks.push(chunk('fcTL',fc));
    const data=scanlines(composite(f,w*h),w,h,scale);
    if(!i) chunks.push(chunk('IDAT',data));
    else {const n=Buffer.alloc(4);n.writeUInt32BE(seq++);chunks.push(chunk('fdAT',Buffer.concat([n,data])));}
  }
  return Buffer.concat([...chunks,chunk('IEND',Buffer.alloc(0))]);
}
function ordered(asset:Asset,opts:ExportOptions) {
  return opts.order==='direction'?[...asset.frames].sort((a,b)=>a.direction.localeCompare(b.direction)):asset.frames;
}
export function sheetLayout(asset:Asset,opts:ExportOptions) {
  const frames=ordered(asset,opts), cols=Math.min(opts.columns,frames.length), rows=Math.ceil(frames.length/cols);
  const cellW=asset.width+opts.extrusion*2,cellH=asset.height+opts.extrusion*2;
  let width=opts.padding*2+cols*cellW+(cols-1)*opts.spacing, height=opts.padding*2+rows*cellH+(rows-1)*opts.spacing;
  const pow=(n:number)=>2**Math.ceil(Math.log2(n));
  if(opts.powerOfTwo) {width=pow(width);height=pow(height);}
  if(width*height*opts.scale**2>64000000) throw new Error('Sheet exceeds the export pixel budget.');
  const rects=frames.map((f,i)=>({id:f.id,direction:f.direction,duration:f.duration,
    x:opts.padding+(i%cols)*(cellW+opts.spacing)+opts.extrusion,
    y:opts.padding+Math.floor(i/cols)*(cellH+opts.spacing)+opts.extrusion,width:asset.width,height:asset.height}));
  return {width,height,frames,rects};
}
export function metadata(asset:Asset,opts:ExportOptions) {
  const {width,height,rects}=sheetLayout(asset,opts);
  if(opts.engine==='Tiled' && asset.kind==='tileset') {
    const columns=Math.min(opts.columns,asset.frames.length),step=opts.scale;
    return {type:'tileset',version:'1.10',tiledversion:'1.10',name:asset.name,
      tilewidth:asset.width*step,tileheight:asset.height*step,columns,tilecount:asset.frames.length,
      image:'sheet.png',imagewidth:width*step,imageheight:height*step,
      margin:(opts.padding+opts.extrusion)*step,spacing:(opts.spacing+opts.extrusion*2)*step,
      tiles:asset.frames.flatMap((f,id)=>f.tileMask===undefined?[]:[{id,properties:[{name:'cardinalMask',type:'int',value:f.tileMask}]}])};
  }
  return {engine:opts.engine,name:asset.name,size:{width,height},anchor:{x:opts.anchorX,y:opts.anchorY},
    frames:rects.map(r=>({...r,anchor:{x:Math.round(r.width*opts.anchorX),y:Math.round(r.height*opts.anchorY)}})),
    tileSize:asset.tileSize??null,tags:asset.tags,identity:asset.identity};
}
async function sheet(asset:Asset,opts:ExportOptions) {
  const {width,height,frames,rects}=sheetLayout(asset,opts), pixels=Array(width*height).fill(0) as number[];
  frames.forEach((f,i)=>{
    const src=composite(f,asset.width*asset.height),r=rects[i];
    for(let y=-opts.extrusion;y<asset.height+opts.extrusion;y++) for(let x=-opts.extrusion;x<asset.width+opts.extrusion;x++) {
      const sx=Math.max(0,Math.min(asset.width-1,x)),sy=Math.max(0,Math.min(asset.height-1,y));
      pixels[(r.y+y)*width+r.x+x]=src[sy*asset.width+sx];
    }
  });
  return sharp(Buffer.from(pixelBytes(pixels)),{raw:{width,height,channels:4}}).resize(width*opts.scale,height*opts.scale,{kernel:'nearest'}).png().toBuffer();
}
export async function exportAsset(asset:Asset,opts:ExportOptions,project?:Project):Promise<{data:Buffer;ext:string;mime:string}> {
  const frame=Math.min(opts.frame,asset.frames.length-1), json=(v:unknown)=>Buffer.from(JSON.stringify(v,null,2));
  if(opts.format==='project') {if(!project)throw new Error('Project required.');return {data:json(project),ext:'pixel.json',mime:'application/json'};}
  if(opts.format==='metadata') return {data:json(metadata(asset,opts)),ext:'json',mime:'application/json'};
  if(opts.format==='palette') {
    const palette=project?.palette??asset.identity.palette;
    return {data:Buffer.from('GIMP Palette\nName: Pixel Atelier\nColumns: 8\n#\n'+palette.map(c=>{const n=parseInt(c.slice(1),16);return [n>>>16,(n>>>8)&255,n&255,c].join(' ');}).join('\n')),ext:'gpl',mime:'text/plain'};
  }
  if(opts.format==='indexed') return {data:indexedPng(asset,frame,opts.scale),ext:'png',mime:'image/png'};
  if(opts.format==='apng') return {data:apng(asset,opts.scale),ext:'apng',mime:'image/png'};
  if(opts.format==='png') {
    const png=framePng(asset,asset.frames[frame]);
    return {data:opts.scale===1?png:await sharp(png).resize(asset.width*opts.scale,asset.height*opts.scale,{kernel:'nearest'}).png().toBuffer(),ext:'png',mime:'image/png'};
  }
  if(opts.format==='sheet') return {data:await sheet(asset,opts),ext:'png',mime:'image/png'};
  if(opts.format==='gif'||opts.format==='webp') {
    const frames=ordered(asset,opts),w=asset.width,h=asset.height;
    if(w*h*frames.length*opts.scale**2>64000000) throw new Error('Animation exceeds the export pixel budget.');
    const sw=w*opts.scale,sh=h*opts.scale;
    const raw=Buffer.alloc(sw*sh*4*frames.length);
    frames.forEach((f,i)=>{
      const pixels=composite(f,w*h), bytes=Buffer.from(pixelBytes(pixels));
      for(let y=0;y<sh;y++)for(let x=0;x<sw;x++) {
        const from=(Math.floor(y/opts.scale)*w+Math.floor(x/opts.scale))*4,to=(i*sh*sw+y*sw+x)*4;
        bytes.copy(raw,to,from,from+4);
      }
    });
    const image=sharp(raw,{raw:{width:sw,height:sh*frames.length,channels:4,pageHeight:sh}});
    const delay=frames.map(f=>f.duration);
    const data=opts.format==='gif'?await image.gif({loop:0,delay,keepDuplicateFrames:true}).toBuffer():await image.webp({lossless:true,loop:0,delay}).toBuffer();
    const meta=await sharp(data,{animated:true}).metadata();
    if(frames.length>1 && (meta.pages??1)!==frames.length) throw new Error('The image encoder merged identical frames. Use APNG to preserve every frame.');
    return {data,ext:opts.format,mime:'image/'+opts.format};
  }
  const files:Record<string,Uint8Array>={};
  if(opts.format==='bundle') {files['sheet.png']=await sheet(asset,opts);files['metadata.json']=strToU8(JSON.stringify(metadata(asset,opts),null,2));}
  for(const [i,f] of ordered(asset,opts).entries()) {
    const png=framePng(asset,f);
    files['frames/'+String(i+1).padStart(3,'0')+'.png']=opts.scale===1?png:await sharp(png).resize(asset.width*opts.scale,asset.height*opts.scale,{kernel:'nearest'}).png().toBuffer();
  }
  return {data:Buffer.from(zipSync(files)),ext:'zip',mime:'application/zip'};
}
