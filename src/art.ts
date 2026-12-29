import { DEFAULT_PALETTE, colorNumber, makeFrame, uid, type Asset, type AssetKind, type Frame, type Project } from './domain';
import { Raster, type DrawCommand } from './engine';

const C = {
  ink:'#211c30', dark:'#302640', plum:'#453553', shade:'#60465f', rose:'#a46d74',
  steel:'#38445c', mid:'#4f6077', blue:'#70859a', light:'#a2b3bf', silver:'#d7d9d2',
  cream:'#f4e5c4', brown:'#56382d', leather:'#885335', bronze:'#b87b42',
  gold:'#e6ac58', shine:'#ffe08b', white:'#f4f2dc', moss:'#284b49',
  leaf:'#397460', green:'#61a272', lime:'#a3c77a', wine:'#63384b', red:'#b95755',
};
type Tone = keyof typeof C;
type XY = [number,number];
function painter(r: Raster) {
  return {
    p:(tone:Tone, pts:XY[])=>r.polygon(pts.map(([x,y])=>({x,y})),colorNumber(C[tone])),
    l:(tone:Tone,x:number,y:number,a:number,b:number)=>r.line(x,y,a,b,colorNumber(C[tone])),
    b:(tone:Tone,x:number,y:number,w:number,h:number)=>r.rect(x,y,w,h,colorNumber(C[tone])),
    e:(tone:Tone,x:number,y:number,w:number,h:number)=>r.ellipse(x,y,w,h,colorNumber(C[tone])),
  };
}
// Each material is painted in large clusters, with separate edge, shadow and light passes.
export function knight(r: Raster, direction='South', phase=0) {
  const {p,l,b,e}=painter(r);
  const step=Math.round(Math.sin(phase*Math.PI*2)*2), bob=Math.round(Math.cos(phase*Math.PI*2)-1);
  // Cloak and trailing hem
  p('ink',[[10,14],[18,12],[23,17],[24,27],[21,32],[17,34],[12,32],[7,34],[5,30],[7,21]]);
  p('wine',[[10,16],[18,14],[21,18],[22,27],[19,31],[15,32],[11,30],[7,32],[7,28]]);
  p('red',[[10,17],[14,16],[12,23],[9,29],[7,30],[8,24]]);
  l('rose',9,22,8,27);
  // Boots and greaves, with alternating contacts
  for (const [x,off] of [[11,step],[18,-step]]) {
    p('ink',[[x,25],[x+5,25],[x+5,32+off],[x+6,35+off],[x+5,37+off],[x-1,37+off],[x-2,35+off],[x,31]]);
    p('steel',[[x+1,26],[x+4,26],[x+4,32+off],[x+3,34+off],[x,33+off]]);
    p('blue',[[x+1,27],[x+3,27],[x+2,31+off],[x,32+off]]);
    p('leather',[[x-1,34+off],[x+3,34+off],[x+5,35+off],[x+4,36+off],[x-1,36+off]]);
    l('bronze',x,34+off,x+3,34+off);
  }
  // Breastplate, belt and waist
  p('ink',[[10,15],[17,13],[22,16],[23,23],[20,28],[12,29],[9,24],[8,19]]);
  p('steel',[[11,16],[17,15],[21,17],[21,23],[18,26],[12,26],[10,22]]);
  p('mid',[[11,17],[16,15],[19,17],[17,22],[12,23],[10,20]]);
  p('blue',[[12,17],[16,16],[17,18],[14,21],[11,21]]);
  l('light',12,17,15,16); l('gold',11,24,20,23);
  p('brown',[[11,25],[20,24],[20,27],[13,28],[11,27]]);
  b('gold',15,25,3,2); b('brown',16,25,1,1);
  // Far arm and gauntlet
  p('ink',[[20,16],[23,16],[25,20],[25,24],[23,26],[20,24],[19,20]]);
  p('mid',[[21,17],[23,18],[24,21],[22,23],[20,20]]);
  l('light',21,18,23,19);
  p('bronze',[[22,23],[24,22],[25,24],[23,25],[21,24]]);
  // Face and helmet, oriented to the selected view
  p('ink',[[10,5],[14,3],[19,4],[22,7],[22,12],[19,16],[13,16],[9,12],[8,8]]);
  p('steel',[[10,6],[14,4],[19,5],[21,8],[20,12],[17,15],[12,14],[10,11]]);
  p('mid',[[10,7],[14,5],[18,5],[19,8],[16,11],[11,11]]);
  p('blue',[[11,7],[14,5],[17,6],[15,8],[11,9]]);
  l('light',12,6,15,5); b('silver',11,7,2,1);
  if(direction==='North') {
    p('mid',[[11,10],[19,9],[19,12],[17,14],[13,13]]);
    l('gold',12,12,18,12);
  } else {
    const shift=direction==='East'?2:direction==='West'?-2:0;
    p('ink',[[11+shift,10],[20+shift,9],[20+shift,12],[16+shift,14],[12+shift,13]]);
    l('gold',13+shift,10,19+shift,10);
    b('shine',15+shift,11,2,1);
    l('blue',13,14,17,15);
  }
  // Crest and plume
  p('ink',[[11,5],[9,4],[8,2],[10,0],[15,0],[18,2],[19,4],[15,4],[12,6]]);
  p('red',[[10,2],[12,1],[15,1],[17,2],[14,3],[11,4]]);
  l('rose',11,2,14,1); b('gold',13,4,4,1);
  // Near pauldron and shield
  p('ink',[[8,15],[11,14],[14,16],[14,19],[11,22],[7,21],[6,18]]);
  p('mid',[[8,16],[11,15],[13,17],[12,19],[8,20],[7,18]]);
  p('blue',[[8,16],[11,16],[12,17],[9,18],[7,18]]);
  l('light',8,16,10,15); l('gold',8,20,11,20);
  p('ink',[[3,20],[8,18],[13,20],[13,26],[11,30],[7,33],[3,29],[1,24],[1,21]]);
  p('bronze',[[3,21],[8,19],[12,21],[12,25],[10,29],[7,31],[4,28],[2,24]]);
  p('steel',[[4,22],[8,20],[11,22],[11,25],[9,28],[7,30],[5,27],[3,24]]);
  p('mid',[[4,22],[8,21],[8,28],[6,27],[4,24]]);
  l('light',4,22,7,21); l('gold',7,22,7,27); l('gold',5,24,9,24);
  b('shine',7,24,1,1);
  // Sword held on the right, with a bright bevel and gold guard
  const sx=direction==='West'?-2:0;
  p('ink',[[24+sx,22],[25+sx,9],[29+sx,3],[30+sx,10],[28+sx,23]]);
  p('light',[[25+sx,21],[26+sx,10],[29+sx,5],[28+sx,13],[27+sx,21]]);
  p('silver',[[26+sx,17],[27+sx,10],[29+sx,5],[27+sx,15]]);
  l('blue',28+sx,11,27+sx,20);
  p('ink',[[22+sx,21],[24+sx,20],[30+sx,22],[30+sx,24],[27+sx,24],[23+sx,23]]);
  l('gold',23+sx,21,29+sx,23); l('shine',24+sx,21,27+sx,22);
  l('leather',25+sx,24,24+sx,27); b('gold',23+sx,27,2,1);
  void bob; void e;
}
export function potion(r: Raster) {
  const {p,l,b,e}=painter(r);
  p('ink',[[12,4],[19,4],[20,7],[18,10],[18,14],[23,18],[25,23],[24,29],[21,32],[10,32],[6,29],[5,23],[8,18],[13,14],[13,10],[11,8]]);
  p('blue',[[14,9],[17,9],[17,15],[22,19],[23,23],[22,28],[19,30],[10,30],[7,27],[7,22],[10,18],[14,15]]);
  p('wine',[[8,22],[12,20],[19,21],[22,20],[23,24],[21,28],[18,30],[10,29],[7,26]]);
  p('red',[[8,23],[13,22],[20,23],[22,22],[20,26],[17,28],[10,27],[8,26]]);
  l('rose',10,22,17,23); l('cream',10,19,12,17); b('white',9,20,1,3);
  p('leather',[[12,4],[19,4],[18,8],[13,8]]);
  l('gold',13,4,18,4); b('bronze',14,5,3,1); l('light',12,9,19,9);
  e('gold',13,24,3,3); b('shine',14,24,1,1);
}
export function crystal(r: Raster) {
  const {p,l}=painter(r);
  p('ink',[[5,25],[8,14],[12,16],[14,6],[20,1],[25,10],[24,18],[29,14],[30,22],[26,30],[17,34],[8,31]]);
  p('moss',[[7,25],[9,16],[13,19],[16,28],[12,30]]);
  p('leaf',[[8,24],[9,17],[12,20],[13,26]]);
  p('shade',[[13,26],[15,8],[20,3],[24,11],[21,26],[17,31]]);
  p('rose',[[15,9],[20,4],[19,19],[15,26],[14,24]]);
  p('plum',[[20,5],[24,11],[21,24],[18,29],[19,19]]);
  l('cream',16,9,19,5); l('rose',16,12,15,19);
  p('mid',[[21,25],[28,16],[28,22],[25,28],[18,31]]);
  l('light',23,23,27,18);
}
export function terrain(r: Raster, seed=1) {
  // Periodic texture: wrap every mark across edges and keep boundary pixels uniform.
  const {width:w,height:h}=r;
  r.rect(0,0,w,h,colorNumber(C.leaf));
  let state=seed>>>0;
  const rand=()=>{state=(state*1664525+1013904223)>>>0;return state/4294967296;};
  for(let n=0;n<w*h/12;n++) {
    const x=Math.floor(rand()*w),y=Math.floor(rand()*h);
    const tone=colorNumber(rand()>.5?C.green:C.moss);
    for(const [a,b] of [[0,0],[1,-1],[2,-1]]) r.set((x+a+w)%w,(y+b+h)%h,tone);
  }
  const edge=colorNumber(C.leaf);
  r.rect(0,0,w,1,edge);r.rect(0,h-1,w,1,edge);r.rect(0,0,1,h,edge);r.rect(w-1,0,1,h,edge);
}
export function sword(r:Raster) {
  const {p,l,b}=painter(r);
  p('ink',[[4,31],[10,23],[9,20],[13,17],[16,18],[26,5],[31,2],[30,11],[19,24],[20,27],[16,29],[13,27],[8,35],[5,36],[2,34]]);
  p('steel',[[14,21],[26,7],[29,5],[28,11],[18,23],[16,25]]);
  p('light',[[15,20],[26,7],[29,5],[20,18],[17,22]]);
  l('silver',18,18,27,8);l('blue',20,21,28,12);
  p('bronze',[[9,20],[11,19],[20,26],[18,28],[15,25]]);
  l('shine',11,20,18,26);
  p('leather',[[11,25],[14,27],[7,34],[4,32]]);
  l('gold',8,29,10,31);b('gold',3,32,3,3);
}
export function tree(r:Raster) {
  const {p,l,b}=painter(r);
  p('ink',[[12,21],[20,20],[19,31],[23,35],[19,37],[9,37],[7,35],[12,31]]);
  p('leather',[[14,22],[18,22],[17,31],[20,35],[15,34],[10,36],[14,30]]);
  l('bronze',14,25,14,32);
  p('ink',[[2,19],[5,12],[9,9],[12,4],[19,2],[25,7],[27,12],[31,16],[30,23],[24,27],[18,26],[12,28],[6,25]]);
  p('moss',[[3,18],[8,11],[13,6],[20,4],[25,9],[27,15],[29,18],[27,23],[22,25],[17,23],[11,26],[6,23]]);
  p('leaf',[[5,17],[10,11],[14,7],[20,5],[23,9],[22,15],[17,18],[13,23],[7,22]]);
  p('green',[[8,15],[12,10],[16,7],[20,7],[19,11],[15,12],[12,17],[8,19]]);
  p('green',[[19,16],[23,12],[26,15],[27,18],[22,20],[18,20]]);
  l('lime',12,11,15,9);l('lime',9,15,11,13);b('lime',21,15,2,1);
}
export function building(r:Raster,iso=true) {
  const {p,l,b}=painter(r);
  if(iso) {
    p('ink',[[2,17],[17,9],[30,16],[30,29],[16,38],[2,30]]);
    p('leather',[[3,18],[16,25],[16,36],[3,29]]);
    p('brown',[[17,25],[29,18],[29,28],[17,35]]);
    p('ink',[[1,16],[15,4],[19,3],[31,15],[30,19],[17,27],[1,19]]);
    p('wine',[[2,16],[15,5],[18,5],[29,16],[17,23]]);
    p('red',[[3,16],[15,6],[18,6],[16,14],[16,22]]);
    for(let i=0;i<4;i++){l('rose',5+i*3,15-i*2,15+i,20-i*2);l('shade',18+i*2,8+i*2,19+i*2,17+i);}
    p('ink',[[8,25],[12,27],[12,33],[8,31]]);l('gold',9,26,9,30);
    p('ink',[[21,26],[25,24],[25,30],[21,32]]);l('gold',22,27,24,26);
  } else {
    p('ink',[[3,17],[16,4],[29,17],[29,36],[3,36]]);
    b('leather',5,18,22,16);p('wine',[[2,17],[16,5],[30,17]]);
    l('red',4,16,16,6);b('ink',13,24,6,11);b('brown',14,25,4,10);
    b('gold',6,22,5,5);b('gold',22,22,4,5);
  }
}
export function projectedBuilding(r:Raster,azimuth:number,elevation:number,ratio:number) {
  const {p}=painter(r),a=azimuth*Math.PI/180,e=elevation*Math.PI/180;
  type XYZ=[number,number,number];
  const raw=([x,y,z]:XYZ):XY=>[(x*Math.cos(a)-y*Math.sin(a))*ratio,(x*Math.sin(a)+y*Math.cos(a))*Math.sin(e)-z*Math.cos(e)];
  const corners:XYZ[]=[];
  for(const x of [-1,1])for(const y of [-.85,.85])for(const z of [0,1.3])corners.push([x,y,z]);
  const bounds=[...corners,[-1,0,1.9],[1,0,1.9] as XYZ].map(v=>raw(v as XYZ));
  const minX=Math.min(...bounds.map(v=>v[0])),maxX=Math.max(...bounds.map(v=>v[0]));
  const minY=Math.min(...bounds.map(v=>v[1])),maxY=Math.max(...bounds.map(v=>v[1]));
  const project=(v:XYZ):XY=>{const [x,y]=raw(v);return [Math.round(16+((x-minX)/(maxX-minX||1)-.5)*28*Math.min(1,ratio/1.5)),Math.round(3+(y-minY)/(maxY-minY||1)*34)];};
  const face=(tone:Tone,pts:XYZ[])=>p(tone,pts.map(project));
  const x=Math.sin(a)>=0?1:-1,y=Math.cos(a)>=0 ? .85 : -.85;
  face('ink',[[-1,y,0],[1,y,0],[1,y,1.3],[-1,y,1.3]]);
  face('leather',[[-.92,y,.08],[.92,y,.08],[.92,y,1.23],[-.92,y,1.23]]);
  face('ink',[[x,-.85,0],[x,.85,0],[x,.85,1.3],[x,-.85,1.3]]);
  face('brown',[[x,-.78,.08],[x,.78,.08],[x,.78,1.23],[x,-.78,1.23]]);
  face('ink',[[-.25,y,0],[.25,y,0],[.25,y,.85],[-.25,y,.85]]);
  face('gold',[[-.78,y,.52],[-.48,y,.52],[-.48,y,.92],[-.78,y,.92]]);
  face('gold',[[x,-.34,.5],[x,.05,.5],[x,.05,.92],[x,-.34,.92]]);
  face('wine',[[-1,-.85,1.3],[1,-.85,1.3],[1,0,1.9],[-1,0,1.9]]);
  face('red',[[-1,.85,1.3],[1,.85,1.3],[1,0,1.9],[-1,0,1.9]]);
}
export function creature(r:Raster) {
  const {p,l,b,e}=painter(r);
  p('ink',[[3,28],[8,25],[12,20],[15,15],[23,15],[26,21],[27,29],[24,34],[13,35],[8,31],[4,32],[1,29]]);
  p('moss',[[4,28],[10,25],[15,18],[22,18],[25,23],[24,30],[20,33],[13,32],[9,29]]);
  p('leaf',[[10,25],[15,19],[21,19],[23,23],[18,27],[12,29]]);
  p('ink',[[17,13],[20,8],[22,9],[25,4],[26,10],[30,13],[30,18],[25,21],[20,20],[17,17]]);
  p('green',[[18,14],[21,10],[24,11],[26,8],[26,12],[29,14],[28,17],[24,19],[20,18]]);
  p('lime',[[19,13],[21,10],[23,11],[22,14]]);
  b('ink',24,13,3,2);b('shine',25,13,1,1);l('brown',26,18,29,17);
  p('ink',[[12,27],[16,26],[18,30],[17,35],[12,35],[11,33],[14,31]]);
  p('leaf',[[13,28],[16,28],[16,32],[14,33],[12,33]]);
  e('gold',19,30,4,4);l('lime',13,22,17,19);
}
export function chest(r:Raster) {
  const {p,l,b}=painter(r);
  p('ink',[[3,19],[6,13],[13,10],[23,12],[29,18],[29,30],[23,34],[5,31],[2,26]]);
  p('leather',[[4,19],[7,14],[14,12],[22,14],[26,18],[22,22],[5,21]]);
  p('bronze',[[6,16],[12,13],[17,14],[14,18],[5,19]]);
  p('brown',[[4,22],[22,25],[27,20],[27,29],[22,32],[5,29]]);
  p('leather',[[5,23],[21,26],[21,30],[6,28]]);
  l('gold',4,20,22,23);l('bronze',22,23,28,19);
  b('gold',12,22,4,6);b('brown',13,24,2,2);
}
export function knightView(r:Raster,direction:string,phase:number,motion='walk') {
  const {p,l,b}=painter(r),rear=['North','Northeast','Northwest'].includes(direction);
  const side=['East','West'].includes(direction), mirror=direction==='West';
  // Project geometry before rasterization so the target grid remains native.
  if(mirror || ['Southeast','Southwest','Northeast','Northwest'].includes(direction)) {
    const reverse=direction==='West',east=direction.endsWith('east');
    const map=(x:number,y:number):XY=>[reverse?31-x:Math.round(16+(x-16)*(x<16?(east ? .78 : 1.04):(east ? 1.04 : .78))),y];
    class Projected extends Raster {
      override polygon(pts:{x:number;y:number}[],c:number) {r.polygon(pts.map(q=>{const [x,y]=map(q.x,q.y);return {x,y};}),c);}
      override line(x:number,y:number,a:number,b:number,c:number) {const s=map(x,y),e=map(a,b);r.line(s[0],s[1],e[0],e[1],c);}
      override rect(x:number,y:number,w:number,h:number,c:number) {this.polygon([{x,y},{x:x+w-1,y},{x:x+w-1,y:y+h-1},{x,y:y+h-1}],c);}
    }
    knightView(new Projected(32,40,r.pixels),reverse?'East':rear?'North':'South',phase,motion);
    return;
  }
  const wave=Math.sin(phase*Math.PI*2), lift=Math.cos(phase*Math.PI*2);
  const action=motion.toLowerCase(), running=/run|heavy/.test(action), jumping=/jump/.test(action);
  const step=Math.round(wave*(running?4:3)), bob=/idle/.test(action)?0:Math.round((1-lift)*(jumping?3:1));
  const shift=jumping?-bob:0;
  // Cape
  p('ink',[[10,14],[19,13],[23,18],[24,28],[20,33],[14,32],[7,35],[5,30],[7,20]]);
  p('wine',[[10,16],[18,15],[21,19],[22,27],[19,31],[14,30],[7,33],[8,24]]);
  p('red',[[10,17],[14,16],[12,24],[8,30],[8,24]]);
  // Two articulated legs keep their contact points in opposite phases.
  for(const [x,off] of [[11,step],[18,-step]]) {
    const yy=shift;
    p('ink',[[x,25+yy],[x+5,25+yy],[x+4+off,32+yy],[x+6+off,35+yy],[x+5+off,37+yy],[x-1+off,37+yy],[x-2+off,35+yy],[x+off,31+yy]]);
    p('steel',[[x+1,26+yy],[x+4,26+yy],[x+3+off,32+yy],[x+off,34+yy],[x+off,31+yy]]);
    l('blue',x+1,28+yy,x+1+off,32+yy);
    p('leather',[[x-1+off,34+yy],[x+3+off,34+yy],[x+5+off,35+yy],[x+4+off,36+yy],[x-1+off,36+yy]]);
    l('bronze',x+off,34+yy,x+3+off,34+yy);
  }
  const y=shift;
  p('ink',[[10,15+y],[17,13+y],[22,16+y],[23,23+y],[20,28+y],[12,29+y],[9,24+y],[8,19+y]]);
  p('steel',[[11,16+y],[17,15+y],[21,17+y],[21,23+y],[18,26+y],[12,26+y],[10,22+y]]);
  if(rear) {
    p('wine',[[11,16+y],[18,15+y],[21,18+y],[20,25+y],[14,29+y],[10,26+y]]);
    p('red',[[11,17+y],[15,16+y],[14,24+y],[11,26+y]]);
    l('gold',11,17+y,19,17+y);
  } else {
    p('mid',[[11,17+y],[16,15+y],[19,17+y],[17,22+y],[12,23+y],[10,20+y]]);
    p('blue',[[12,17+y],[16,16+y],[17,18+y],[14,21+y],[11,21+y]]);
    l('light',12,17+y,15,16+y);
  }
  l('gold',11,24+y,20,23+y);b('brown',12,26+y,8,2);b('gold',15,25+y,3,2);
  p('ink',[[10,5+y],[14,3+y],[19,4+y],[22,7+y],[22,12+y],[19,16+y],[13,16+y],[9,12+y],[8,8+y]]);
  p('steel',[[10,6+y],[14,4+y],[19,5+y],[21,8+y],[20,12+y],[17,15+y],[12,14+y],[10,11+y]]);
  p('mid',[[10,7+y],[14,5+y],[18,5+y],[19,8+y],[16,11+y],[11,11+y]]);
  p('blue',[[11,7+y],[14,5+y],[17,6+y],[15,8+y],[11,9+y]]);
  l('light',12,6+y,15,5+y);
  if(rear) {
    l('gold',12,12+y,19,12+y);b('blue',12,10+y,7,1);
  } else if(side) {
    p('ink',[[16,9+y],[22,9+y],[21,12+y],[17,14+y]]);
    l('shine',18,10+y,21,10+y);
  } else {
    p('ink',[[11,10+y],[20,10+y],[19,13+y],[14,14+y],[12,13+y]]);
    l('gold',12,10+y,19,10+y);b('shine',13,11+y,2,1);b('shine',17,11+y,2,1);
  }
  p('ink',[[11,5+y],[9,4+y],[8,2+y],[10,0+y],[15,0+y],[18,2+y],[19,4+y],[15,4+y],[12,6+y]]);
  p('red',[[10,2+y],[12,1+y],[15,1+y],[17,2+y],[14,3+y],[11,4+y]]);
  l('rose',11,2+y,14,1+y);b('gold',13,4+y,4,1);
  const swordLeft=!side&&!rear, handX=swordLeft?7:24;
  const attack=/attack|cast|swing|strike/.test(action);
  const angle=attack?(-.15+Math.max(0,wave)*1.25)*(swordLeft?-1:1):side?Math.round(wave)*.08:0;
  const handY=22+y+(attack?Math.round(-Math.max(0,wave)*3):0);
  const armX=swordLeft?9:22;
  p('ink',[[armX-2,16+y],[armX+2,16+y],[handX+2,21+y],[handX+1,25+y],[handX-2,24+y],[armX-3,20+y]]);
  p('mid',[[armX-1,17+y],[armX+1,17+y],[handX+1,21+y],[handX-1,23+y],[armX-2,20+y]]);
  l('light',armX-1,17+y,armX+1,17+y);b('bronze',handX-1,handY,3,3);
  const rotate=(pts:XY[])=>pts.map(([x,yy]):XY=>{
    const dx=x,dy=yy;
    return [Math.round(handX+dx*Math.cos(angle)-dy*Math.sin(angle)),Math.round(handY+dx*Math.sin(angle)+dy*Math.cos(angle))];
  });
  p('ink',rotate([[-2,0],[-1,-12],[2,-19],[4,-13],[2,0]]));
  p('light',rotate([[-1,-2],[0,-12],[2,-17],[1,-10],[1,-2]]));
  p('silver',rotate([[0,-8],[1,-13],[2,-17],[1,-10]]));
  p('bronze',rotate([[-4,0],[4,0],[4,2],[-4,2]]));
  p('gold',rotate([[-3,0],[3,0],[3,1],[-3,1]]));
  // Shield is carried on the opposite arm.
  const sx=swordLeft?24:7;
  p('ink',[[sx-4,20+y],[sx,18+y],[sx+5,20+y],[sx+5,26+y],[sx,32+y],[sx-4,27+y]]);
  p('bronze',[[sx-3,21+y],[sx,19+y],[sx+4,21+y],[sx+4,26+y],[sx,30+y],[sx-3,26+y]]);
  p('steel',[[sx-2,22+y],[sx,20+y],[sx+3,22+y],[sx+3,25+y],[sx,29+y],[sx-2,26+y]]);
  l('gold',sx,21+y,sx,27+y);l('gold',sx-2,24+y,sx+2,24+y);
}
export function knightOverhead(r:Raster,phase=0) {
  const {p,l,b,e}=painter(r),step=Math.round(Math.sin(phase*Math.PI*2)*2);
  e('ink',7,8,18,24);e('wine',8,9,16,21);
  p('steel',[[9,14],[14,10],[21,12],[23,18],[21,24],[13,26],[8,21]]);
  e('mid',6,15,7,9);e('blue',7,16,5,5);e('mid',20,15,7,9);
  e('ink',10,10,12,13);e('mid',11,11,10,11);e('blue',12,12,7,7);
  l('light',13,13,16,12);l('red',15,11,16,20);l('gold',13,21,19,21);
  b('leather',12,26+step,4,5);b('leather',18,26-step,4,5);
  p('ink',[[25,12],[28,4],[30,2],[30,10],[27,23]]);
  l('light',27,17,29,5);l('gold',24,20,29,21);
  e('bronze',3,19,9,12);e('steel',4,20,7,10);l('gold',7,22,7,27);
}
export function transitionTile(r:Raster,mask:number) {
  const w=r.width,h=r.height,grass=colorNumber(C.leaf),dirt=colorNumber(C.leather),edge=colorNumber(C.moss);
  r.rect(0,0,w,h,grass);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++) {
    const distance=Math.min(mask&1?Infinity:y,mask&2?Infinity:w-1-x,mask&4?Infinity:h-1-y,mask&8?Infinity:x);
    if(distance<Math.max(1,Math.floor(Math.min(w,h)/5)))r.set(x,y,dirt);
    else if(distance<Math.max(2,Math.floor(Math.min(w,h)/5)+1))r.set(x,y,edge);
    else if(x>1&&y>1&&x<w-2&&y<h-2&&(x*7+y*11)%23===0)r.set(x,y,colorNumber(C.green));
  }
  for(let x=1;x<w-1;x++){r.set(x,0,mask&1?grass:dirt);r.set(x,h-1,mask&4?grass:dirt);}
  for(let y=1;y<h-1;y++){r.set(0,y,mask&8?grass:dirt);r.set(w-1,y,mask&2?grass:dirt);}
  // Corners use a common color so every legal edge pairing agrees.
  for(const [x,y] of [[0,0],[w-1,0],[0,h-1],[w-1,h-1]])r.set(x,y,edge);
}
function fit(r:Raster, draw:(r:Raster)=>void, bw=32,bh=40) {
  const scale=Math.min(r.width/bw,r.height/bh);
  const ox=Math.floor((r.width-bw*scale)/2), oy=Math.floor((r.height-bh*scale)/2);
  const X=(x:number)=>Math.round(ox+x*scale), Y=(y:number)=>Math.round(oy+y*scale);
  class Geometry extends Raster {
    override polygon(points:{x:number;y:number}[], c:number) { r.polygon(points.map(p=>({x:X(p.x),y:Y(p.y)})),c); }
    override line(x:number,y:number,a:number,b:number,c:number) { r.line(X(x),Y(y),X(a),Y(b),c); }
    override rect(x:number,y:number,w:number,h:number,c:number) { r.rect(X(x),Y(y),Math.max(1,X(x+w)-X(x)),Math.max(1,Y(y+h)-Y(y)),c); }
    override ellipse(x:number,y:number,w:number,h:number,c:number) { r.ellipse(X(x),Y(y),Math.max(1,X(x+w)-X(x)),Math.max(1,Y(y+h)-Y(y)),c); }
  }
  draw(new Geometry(bw,bh,r.pixels));
}
export type ArtOptions={style:string;perspective:string;motion:string;directional?:boolean;projection?:{azimuth:number;elevation:number;ratio:number}};
export function createAsset(name:string, kind:AssetKind, width:number, height:number, motif:string, count=1, directions=['South'],options?:ArtOptions): Asset {
  const frames:Frame[]=[];
  for(const direction of directions) for(let i=0;i<count;i++) {
    const f=makeFrame(width,height); f.direction=direction;
    const r=new Raster(width,height,f.layers[0].pixels);
    if(motif==='terrain') terrain(r);
    else if(motif==='potion') fit(r,potion,32,36);
    else if(motif==='crystal') fit(r,crystal,32,36);
    else if(motif==='sword') fit(r,sword,32,36);
    else if(motif==='tree') fit(r,tree,32,40);
    else if(motif==='building') fit(r,rr=>{
      if(options && /custom|dimetric|oblique|top.down|overhead/i.test(options.perspective)) {
        const p=options.projection??{azimuth:45,elevation:/top|overhead/i.test(options.perspective)?90:30,ratio:1};
        projectedBuilding(rr,p.azimuth,p.elevation,p.ratio);
      } else building(rr,!options||/iso|three.quarter|angled/i.test(options.perspective));
    },32,40);
    else if(motif==='creature') fit(r,creature,32,40);
    else if(motif==='chest') fit(r,chest,32,36);
    else if(options) fit(r,rr=>{
      if(/^(top.down|overhead)$/i.test(options.perspective)) {f.direction='Overhead';knightOverhead(rr,i/count);}
      else if(options.perspective==='Custom' && options.projection && !options.directional) {
        const {azimuth,elevation,ratio}=options.projection;
        if(elevation>=70) {f.direction='Overhead';knightOverhead(rr,i/count);}
        else {
          const direction=azimuth>=135&&azimuth<225?'North':azimuth>=225&&azimuth<315?'West':azimuth>=45&&azimuth<135?'East':'South';
          const sx=Math.min(1,ratio/1.5),shear=(elevation-30)/180;
          const map=(x:number,y:number):XY=>[Math.round(16+(x-16)*sx),Math.round(y+(x-16)*shear)];
          class Projection extends Raster {
            override polygon(pts:{x:number;y:number}[],c:number) {rr.polygon(pts.map(q=>{const [x,y]=map(q.x,q.y);return {x,y};}),c);}
            override line(x:number,y:number,a:number,b:number,c:number) {const s=map(x,y),e=map(a,b);rr.line(s[0],s[1],e[0],e[1],c);}
            override rect(x:number,y:number,w:number,h:number,c:number) {this.polygon([{x,y},{x:x+w-1,y},{x:x+w-1,y:y+h-1},{x,y:y+h-1}],c);}
          }
          f.direction=direction;knightView(new Projection(32,40,rr.pixels),direction,i/count,options.motion);
        }
      }
      else {
        const view=directions.length===1 && !options.directional ? /rear/i.test(options.perspective)?'North':/front/i.test(options.perspective)?'South':
          /side/i.test(options.perspective)?'East':/isometric|dimetric|three.quarter|angled|oblique/i.test(options.perspective)?'Southeast':direction : direction;
        f.direction=view;knightView(rr,view,i/count,options.motion);
      }
    });
    else fit(r,rr=>knight(rr,direction,i/count));
    frames.push(f);
  }
  return {id:uid(),name,kind,width,height,frames,style:options?.style??'Classic RPG',perspective:options?.perspective??'Side view',tags:[],
    identity:{id:uid(),description:name,palette:[...DEFAULT_PALETTE],proportions:'Compact 2:5 head to body',features:[motif],lighting:'Upper left',approved:false},
    revisions:[]};
}
export function createTransitions(name:string,width:number,height:number):Asset {
  const asset=createAsset(name,'tileset',width,height,'terrain');
  asset.frames=[];
  for(let mask=0;mask<16;mask++) {
    const f=makeFrame(width,height);f.tileMask=mask;f.direction='Mask '+mask;
    transitionTile(new Raster(width,height,f.layers[0].pixels),mask);asset.frames.push(f);
  }
  asset.tileSize=Math.min(width,height);asset.tags=['autotile','cardinal'];return asset;
}
export function applyCommands(r:Raster, commands:DrawCommand[]) { for(const c of commands) r.execute(c); }
export function sampleProject(): Project {
  const assets=[
    createAsset('Ironclad Knight','character',32,40,'knight',6),
    createAsset('Health Potion','sprite',24,24,'potion'),
    createAsset('Crystal Shard','sprite',24,28,'crystal'),
    createAsset('Forest Floor','tileset',16,16,'terrain'),
  ];
  assets[3].tileSize=16;
  return {version:1,id:uid(),name:'Evergreen RPG',updated:new Date().toISOString(),assets,
    palette:[...DEFAULT_PALETTE],rules:{lighting:'Upper left',strictPalette:true,style:'Classic RPG'}};
}
