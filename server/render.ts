import { PNG } from 'pngjs';
import { composite, pixelBytes, type Asset, type Frame } from '../src/domain';
export function framePng(asset:Asset, frame:Frame=asset.frames[0], scale=1): Buffer {
  const w=asset.width,h=asset.height,p=composite(frame,w*h),bytes=pixelBytes(p);
  const png=new PNG({width:w*scale,height:h*scale});
  for(let y=0;y<h*scale;y++) for(let x=0;x<w*scale;x++) {
    const src=(Math.floor(y/scale)*w+Math.floor(x/scale))*4, dst=(y*w*scale+x)*4;
    for(let c=0;c<4;c++) png.data[dst+c]=bytes[src+c];
  }
  return PNG.sync.write(png);
}
