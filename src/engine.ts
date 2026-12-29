import { colorNumber, composite, type Asset, type Frame, type Layer, type Point } from './domain';

export type DrawCommand =
  | { type: 'pixel'; x: number; y: number; color: string }
  | { type: 'line'; x: number; y: number; x2: number; y2: number; color: string }
  | { type: 'rect' | 'ellipse'; x: number; y: number; w: number; h: number; color: string }
  | { type: 'polygon'; points: Point[]; color: string }
  | { type: 'curve'; points: Point[]; color: string }
  | { type: 'pattern'; x: number; y: number; w: number; h: number; color: string; from: string }
  | { type: 'outline'; color: string }
  | { type: 'fill'; x: number; y: number; color: string }
  | { type: 'replace'; from: string; color: string };
export class Raster {
  constructor(public width: number, public height: number, public pixels: number[]) {}
  get(x: number, y: number) { return x >= 0 && y >= 0 && x < this.width && y < this.height ? this.pixels[y*this.width+x] : 0; }
  set(x: number, y: number, color: number) {
    if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < this.width && y < this.height)
      this.pixels[y*this.width+x] = color;
  }
  line(x: number, y: number, x2: number, y2: number, color: number) {
    x = Math.round(x); y = Math.round(y); x2 = Math.round(x2); y2 = Math.round(y2);
    const dx = Math.abs(x2-x), sx = x < x2 ? 1 : -1, dy = -Math.abs(y2-y), sy = y < y2 ? 1 : -1;
    let err = dx+dy;
    for (let n = 0; n < 4096; n++) {
      this.set(x,y,color); if (x === x2 && y === y2) break;
      const e = 2*err; if (e >= dy) { err += dy; x += sx; } if (e <= dx) { err += dx; y += sy; }
    }
  }
  rect(x: number, y: number, w: number, h: number, color: number) {
    for (let j = Math.max(0,y); j < Math.min(this.height,y+h); j++)
      for (let i = Math.max(0,x); i < Math.min(this.width,x+w); i++) this.set(i,j,color);
  }
  ellipse(x: number, y: number, w: number, h: number, color: number) {
    if (w <= 0 || h <= 0) return;
    for (let j = Math.max(0,y); j < Math.min(this.height,y+h); j++)
      for (let i = Math.max(0,x); i < Math.min(this.width,x+w); i++)
        if (((i-x-(w-1)/2)/(w/2))**2 + ((j-y-(h-1)/2)/(h/2))**2 <= 1) this.set(i,j,color);
  }
  polygon(points: Point[], color: number) {
    if (points.length < 3) return;
    const minY = Math.max(0,Math.min(...points.map(p=>p.y))), maxY = Math.min(this.height-1,Math.max(...points.map(p=>p.y)));
    for (let y=minY; y<=maxY; y++) {
      const xs: number[] = [];
      for (let i=0,j=points.length-1;i<points.length;j=i++) {
        const a=points[j], b=points[i];
        if ((a.y > y) !== (b.y > y)) xs.push(a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y));
      }
      xs.sort((a,b)=>a-b);
      for (let i=0;i+1<xs.length;i+=2) for (let x=Math.ceil(xs[i]);x<=Math.floor(xs[i+1]);x++) this.set(x,y,color);
    }
    points.forEach((p,i)=>{const q=points[(i+1)%points.length];this.line(p.x,p.y,q.x,q.y,color);});
  }
  fill(x: number, y: number, color: number) {
    if (x<0 || y<0 || x>=this.width || y>=this.height) return;
    const old=this.get(x,y); if (old===color) return;
    const stack=[y*this.width+x]; this.pixels[stack[0]]=color;
    while (stack.length) {
      const p=stack.pop()!, px=p%this.width, py=Math.floor(p/this.width);
      for (const [nx,ny] of [[px-1,py],[px+1,py],[px,py-1],[px,py+1]]) {
        if (nx<0 || ny<0 || nx>=this.width || ny>=this.height) continue;
        const n=ny*this.width+nx;
        if (this.pixels[n]===old) { this.pixels[n]=color; stack.push(n); }
      }
    }
  }
  replace(from: number, to: number) { for (let i=0;i<this.pixels.length;i++) if (this.pixels[i]===from) this.pixels[i]=to; }
  execute(c: DrawCommand) {
    const color=colorNumber(c.color);
    switch(c.type) {
      case 'pixel': this.set(c.x,c.y,color); break;
      case 'line': this.line(c.x,c.y,c.x2,c.y2,color); break;
      case 'rect': this.rect(c.x,c.y,c.w,c.h,color); break;
      case 'ellipse': this.ellipse(c.x,c.y,c.w,c.h,color); break;
      case 'polygon': this.polygon(c.points,color); break;
      case 'curve': {
        if(c.points.length<3)break;
        const [a,b,d]=c.points;
        let last=a;
        const steps=Math.max(2,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)+Math.hypot(b.x-d.x,b.y-d.y)));
        for(let i=1;i<=steps;i++) {
          const t=i/steps,u=1-t,next={x:Math.round(u*u*a.x+2*u*t*b.x+t*t*d.x),y:Math.round(u*u*a.y+2*u*t*b.y+t*t*d.y)};
          this.line(last.x,last.y,next.x,next.y,color);last=next;
        }
        break;
      }
      case 'pattern':
        for(let y=Math.max(0,c.y);y<Math.min(this.height,c.y+c.h);y++)
          for(let x=Math.max(0,c.x);x<Math.min(this.width,c.x+c.w);x++)this.set(x,y,(x+y)%2?color:colorNumber(c.from));
        break;
      case 'outline': {
        const before=[...this.pixels];
        for(let y=0;y<this.height;y++)for(let x=0;x<this.width;x++) {
          const i=y*this.width+x;if(before[i])continue;
          if((x>0&&before[i-1])||(x<this.width-1&&before[i+1])||(y>0&&before[i-this.width])||(y<this.height-1&&before[i+this.width]))this.pixels[i]=color;
        }
        break;
      }
      case 'fill': this.fill(c.x,c.y,color); break;
      case 'replace': this.replace(colorNumber(c.from),color); break;
    }
  }
}
export type Region = { x: number; y: number; w: number; h: number };
export function transformRegion(r: Raster, region: Region, dx: number, dy: number, mode: 'move'|'flipX'|'flipY'|'rotate'|'copy') {
  const {x,y,w,h}=region, data: number[]=[];
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) data.push(r.get(x+i,y+j));
  if(mode==='move' || mode==='rotate') r.rect(x,y,w,h,0);
  for(let j=0;j<h;j++) for(let i=0;i<w;i++) {
    const nx=mode==='flipX'?w-1-i:mode==='rotate'?h-1-j:i;
    const ny=mode==='flipY'?h-1-j:mode==='rotate'?i:j;
    r.set(x+nx+dx,y+ny+dy,data[j*w+i]);
  }
}
export function analyze(frame: Frame, width: number, height: number) {
  const p=composite(frame,width*height), colors=new Set<number>(), seen=new Uint8Array(p.length);
  let count=0, isolated=0, clusters=0, minX=width, minY=height, maxX=-1, maxY=-1;
  for(let i=0;i<p.length;i++) {
    if(!p[i]) continue;
    const x=i%width,y=Math.floor(i/width); count++; colors.add(p[i]);
    minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y);
    const neighbors=[x>0?i-1:-1,x<width-1?i+1:-1,y>0?i-width:-1,y<height-1?i+width:-1];
    if(!neighbors.some(n=>n>=0 && p[n]===p[i])) isolated++;
    if(seen[i]) continue;
    clusters++; const stack=[i]; seen[i]=1;
    while(stack.length) {
      const k=stack.pop()!, kx=k%width, ky=Math.floor(k/width);
      for(const n of [kx>0?k-1:-1,kx<width-1?k+1:-1,ky>0?k-width:-1,ky<height-1?k+width:-1])
        if(n>=0 && !seen[n] && p[n]===p[i]) {seen[n]=1;stack.push(n);}
    }
  }
  return { colors: colors.size, opaque: count, isolated, clusters, bounds: maxX<0?null:{x:minX,y:minY,w:maxX-minX+1,h:maxY-minY+1} };
}
export function validateAsset(asset: Asset, palette?: string[]) {
  const issues: string[]=[];
  if(!asset.frames.length) issues.push('At least one frame is required.');
  const allowed=palette?new Set([0,...palette.map(colorNumber)]):null;
  for(const [i,f] of asset.frames.entries()) {
    if(f.duration<10 || !Number.isFinite(f.duration)) issues.push('Invalid duration in frame '+(i+1));
    if(!f.layers.length) issues.push('Missing layers in frame '+(i+1));
    for(const l of f.layers) {
      if(l.pixels.length!==asset.width*asset.height) issues.push('Invalid layer size in frame '+(i+1));
      if(allowed && l.pixels.some(p=>!allowed.has(p))) issues.push('Palette violation in frame '+(i+1));
    }
  }
  return [...new Set(issues)];
}
export function writableLayer(frame: Frame, id?: string): Layer {
  const layer=frame.layers.find(l=>l.id===id) ?? frame.layers[frame.layers.length-1];
  if(frame.locked || layer.locked) throw new Error('This frame or layer is locked.');
  return layer;
}
export function edgeSignature(pixels: number[], width: number, height: number) {
  return { north:pixels.slice(0,width), south:pixels.slice((height-1)*width,height*width),
    west:Array.from({length:height},(_,y)=>pixels[y*width]), east:Array.from({length:height},(_,y)=>pixels[y*width+width-1]) };
}
export function compatibleEdges(a: number[], b: number[]) { return a.length===b.length && a.every((v,i)=>v===b[i]); }
