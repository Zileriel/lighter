import { useState } from 'react';
import type { Asset } from '../domain';
import { Thumbnail } from './PixelCanvas';
export function TileMap({asset,frame,scale}:{asset:Asset;frame:number;scale:number}) {
  const [cells,setCells]=useState<boolean[]>(()=>Array.from({length:36},(_,i)=> {
    const x=i%6,y=Math.floor(i/6);return x>0&&x<5&&y>0&&y<5&&!(x===4&&y===1);
  }));
  const hasMasks=asset.frames.some(f=>f.tileMask!==undefined);
  const at=(x:number,y:number)=>x>=0&&y>=0&&x<6&&y<6&&cells[y*6+x];
  return <div className="tilemap-center">
    <div className="tilemap-grid" style={{gridTemplateColumns:'repeat(6, '+Math.max(16,asset.width*scale)+'px)'}}>
      {cells.map((on,i)=>{
        const x=i%6,y=Math.floor(i/6),mask=(at(x,y-1)?1:0)|(at(x+1,y)?2:0)|(at(x,y+1)?4:0)|(at(x-1,y)?8:0);
        const index=hasMasks?asset.frames.findIndex(f=>f.tileMask===mask):frame;
        return <button key={i} className={'tile-cell '+(!on?'empty':'')} style={{width:Math.max(16,asset.width*scale),height:Math.max(16,asset.height*scale)}}
          aria-label={'Toggle tile '+(i+1)} title={'Tile '+(i+1)+' · mask '+mask} onClick={()=>setCells(c=>c.map((v,j)=>j===i?!v:v))}>
          {on&&<Thumbnail asset={asset} frame={index<0?frame:index}/>}
        </button>;
      })}
    </div>
    <small>Click a cell to toggle terrain</small>
  </div>;
}
