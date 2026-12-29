import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { colorHex, colorNumber, composite, pixelBytes, type Asset, type Frame } from '../domain';
import { Raster, transformRegion, type Region } from '../engine';
import { TileMap } from './TileMap';
export type Tool='pencil'|'eraser'|'fill'|'eyedropper'|'line'|'rect'|'ellipse'|'select'|'move';
export function Thumbnail({asset,frame=0,className=''}:{asset:Asset;frame?:number;className?:string}) {
  const ref=useRef<HTMLCanvasElement>(null), f=asset.frames[Math.min(frame,asset.frames.length-1)];
  useLayoutEffect(()=>{
    const ctx=ref.current?.getContext('2d');if(!ctx||!f)return;
    ctx.putImageData(new ImageData(pixelBytes(composite(f,asset.width*asset.height)),asset.width,asset.height),0,0);
  },[asset,f]);
  return <canvas ref={ref} width={asset.width} height={asset.height} className={'thumbnail '+className} aria-label={asset.name+' preview'} />;
}
type Props={
  asset:Asset; frameIndex:number; layerId:string; tool:Tool; color:string; grid:boolean; zoom:number|null;
  symmetry:boolean; brush:number; pixelPerfect:boolean; onion:boolean; selection:Region|null;
  maskMode:boolean;
  onSelection:(r:Region|null)=>void; onColor:(c:string)=>void; onCommit:(pixels:number[])=>void;
  onCursor:(p:{x:number;y:number}|null)=>void; tilePreview:boolean;
};
export function PixelCanvas(props:Props) {
  const {asset,frameIndex,layerId,tool,color,grid,zoom,symmetry,brush,pixelPerfect,onion,selection,onSelection,onColor,onCommit,onCursor,tilePreview,maskMode}=props;
  const stage=useRef<HTMLDivElement>(null), canvas=useRef<HTMLCanvasElement>(null);
  const [size,setSize]=useState({w:600,h:450}), [draft,setDraft]=useState<number[]|null>(null);
  const stroke=useRef<{start:{x:number;y:number};last:{x:number;y:number};previous?:{x:number;y:number};base:number[];pixels:number[];selection?:Region;pan?:{x:number;y:number;left:number;top:number}}|null>(null);
  const frame=asset.frames[frameIndex]??asset.frames[0];
  const layer=frame.layers.find(l=>l.id===layerId)??frame.layers[frame.layers.length-1];
  const fit=Math.max(1,Math.floor(Math.min((size.w-64)/asset.width,(size.h-16)/asset.height)));
  const scale=zoom??Math.min(16,tilePreview?Math.max(1,Math.floor(Math.min(size.w/(asset.width*6+2),size.h/(asset.height*6+2)))):fit);
  useEffect(()=>{
    if(!stage.current)return;
    const observer=new ResizeObserver(([e])=>setSize({w:e.contentRect.width,h:e.contentRect.height}));
    observer.observe(stage.current);return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{
    const ctx=canvas.current?.getContext('2d');if(!ctx)return;
    const pixels=composite(frame,asset.width*asset.height);
    if(draft) {
      const copy=structuredClone(frame),target=copy.layers.find(l=>l.id===layer.id);
      if(target) {if(maskMode)target.mask=draft.map(v=>v?1:0);else target.pixels=draft;}
      pixels.splice(0,pixels.length,...composite(copy,asset.width*asset.height));
    }
    if(onion && frameIndex>0) {
      const prev=composite(asset.frames[frameIndex-1],asset.width*asset.height);
      const bytes=pixelBytes(pixels);
      prev.forEach((v,i)=>{if(v&&!pixels[i]){bytes[i*4]=180;bytes[i*4+1]=130;bytes[i*4+2]=240;bytes[i*4+3]=80;}});
      ctx.putImageData(new ImageData(bytes,asset.width,asset.height),0,0);
    } else ctx.putImageData(new ImageData(pixelBytes(pixels),asset.width,asset.height),0,0);
  },[asset,frame,frameIndex,layer.id,draft,onion,maskMode]);
  const point=(e:ReactPointerEvent<HTMLCanvasElement>)=>{
    const rect=e.currentTarget.getBoundingClientRect();
    return {x:Math.max(0,Math.min(asset.width-1,Math.floor((e.clientX-rect.left)/rect.width*asset.width))),
      y:Math.max(0,Math.min(asset.height-1,Math.floor((e.clientY-rect.top)/rect.height*asset.height)))};
  };
  const paint=(r:Raster,x:number,y:number)=>{
    const value=tool==='eraser'?0:maskMode?1:colorNumber(color),offset=Math.floor((brush-1)/2);
    r.rect(x-offset,y-offset,brush,brush,value);
    if(symmetry)r.rect(asset.width-1-x-offset,y-offset,brush,brush,value);
  };
  const clip=(pixels:number[],base:number[],q?:Region)=>{
    if(!q)return;
    for(let y=0;y<asset.height;y++)for(let x=0;x<asset.width;x++)
      if(x<q.x||y<q.y||x>=q.x+q.w||y>=q.y+q.h)pixels[y*asset.width+x]=base[y*asset.width+x];
  };
  const down=(e:ReactPointerEvent<HTMLCanvasElement>)=>{
    if(e.button===1 || e.altKey) {
      e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
      stroke.current={start:point(e),last:point(e),base:[],pixels:[],pan:{x:e.clientX,y:e.clientY,left:stage.current?.scrollLeft??0,top:stage.current?.scrollTop??0}};return;
    }
    if(e.button!==0)return;
    const p=point(e);
    if(tool==='eyedropper') {const v=composite(frame,asset.width*asset.height)[p.y*asset.width+p.x];if(v)onColor(colorHex(v));return;}
    if(tool==='select') {
      e.currentTarget.setPointerCapture(e.pointerId);
      stroke.current={start:p,last:p,base:[],pixels:[]};onSelection({x:p.x,y:p.y,w:1,h:1});return;
    }
    if(frame.locked || layer.locked) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const base=maskMode?[...(layer.mask??Array(asset.width*asset.height).fill(1))]:[...layer.pixels], pixels=[...base],r=new Raster(asset.width,asset.height,pixels);
    stroke.current={start:p,last:p,base,pixels,selection:selection??undefined};
    if(tool==='pencil'||tool==='eraser')paint(r,p.x,p.y);
    if(tool==='fill')r.fill(p.x,p.y,maskMode?1:colorNumber(color));
    clip(pixels,base,selection??undefined);
    setDraft([...pixels]);
  };
  const move=(e:ReactPointerEvent<HTMLCanvasElement>)=>{
    const p=point(e);onCursor(p);
    const s=stroke.current;if(!s)return;
    if(s.pan && stage.current) {stage.current.scrollLeft=s.pan.left-e.clientX+s.pan.x;stage.current.scrollTop=s.pan.top-e.clientY+s.pan.y;return;}
    if(tool==='select') {
      onSelection({x:Math.min(s.start.x,p.x),y:Math.min(s.start.y,p.y),w:Math.abs(p.x-s.start.x)+1,h:Math.abs(p.y-s.start.y)+1});return;
    }
    if(!s.pixels.length)return;
    if(!['pencil','eraser','fill'].includes(tool)) s.pixels=[...s.base];
    const r=new Raster(asset.width,asset.height,s.pixels);
    if(tool==='pencil'||tool==='eraser') {
      const origin=s.last,dx=p.x-origin.x,dy=p.y-origin.y;
      const n=Math.max(Math.abs(dx),Math.abs(dy),1);
      for(let i=1;i<=n;i++) {
        const next={x:Math.round(origin.x+dx*i/n),y:Math.round(origin.y+dy*i/n)},prev=s.previous,last=s.last;
        if(pixelPerfect && brush===1 && !symmetry && prev &&
          Math.abs(next.x-prev.x)===1 && Math.abs(next.y-prev.y)===1 &&
          (next.x===last.x||next.y===last.y) && (prev.x===last.x||prev.y===last.y)) {
          r.set(last.x,last.y,s.base[last.y*asset.width+last.x]);
        }
        paint(r,next.x,next.y);s.previous=last;s.last=next;
      }
    } else if(tool==='line') r.line(s.start.x,s.start.y,p.x,p.y,maskMode?1:colorNumber(color));
    else if(tool==='rect'||tool==='ellipse') {
      const x=Math.min(s.start.x,p.x),y=Math.min(s.start.y,p.y),w=Math.abs(p.x-s.start.x)+1,h=Math.abs(p.y-s.start.y)+1;
      if(tool==='rect') r.rect(x,y,w,h,maskMode?1:colorNumber(color));else r.ellipse(x,y,w,h,maskMode?1:colorNumber(color));
    } else if(tool==='move' && s.selection) transformRegion(r,s.selection,p.x-s.start.x,p.y-s.start.y,'move');
    s.last=p;
    if(s.selection && tool!=='move') {
      clip(s.pixels,s.base,s.selection);
    }
    setDraft([...s.pixels]);
  };
  const up=()=>{
    const s=stroke.current;stroke.current=null;
    if(s?.pixels.length && !s.pan && tool!=='select') {
      onCommit(s.pixels);
      if(tool==='move'&&s.selection) {
        const q=s.selection;
        onSelection({...q,x:Math.max(0,Math.min(asset.width-q.w,q.x+s.last.x-s.start.x)),
          y:Math.max(0,Math.min(asset.height-q.h,q.y+s.last.y-s.start.y))});
      }
    }
    setDraft(null);
  };
  const canvasStyle={width:asset.width*scale,height:asset.height*scale};
  return <div className="canvas-stage" ref={stage} onPointerLeave={()=>onCursor(null)}>
    {tilePreview ? <TileMap key={asset.id} asset={asset} frame={frameIndex} scale={scale}/> : <div className="canvas-center">
      <div className="canvas-paper checker" style={{...canvasStyle,backgroundSize:(scale*8)+'px '+(scale*8)+'px'}}>
        <canvas ref={canvas} width={asset.width} height={asset.height} style={canvasStyle} className={'paint-canvas tool-'+tool}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Pixel editing canvas" />
        {grid && scale>=3 && <div className="pixel-grid" style={{backgroundSize:scale+'px '+scale+'px'}} />}
        {asset.lockedRegions?.map((r,i)=><div key={i} className="locked-region" style={{left:r.x*scale,top:r.y*scale,width:r.w*scale,height:r.h*scale}}/>)}
        {selection && <div className="selection-box" style={{left:selection.x*scale,top:selection.y*scale,width:selection.w*scale,height:selection.h*scale}} />}
      </div>
    </div>}
  </div>;
}
