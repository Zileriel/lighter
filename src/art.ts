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
export function createAsset(name:string, kind:AssetKind, width:number, height:number, motif:string, count=1, directions=['South']): Asset {
  const frames:Frame[]=[];
  for(const direction of directions) for(let i=0;i<count;i++) {
    const f=makeFrame(width,height); f.direction=direction;
    const r=new Raster(width,height,f.layers[0].pixels);
    if(motif==='terrain') terrain(r);
    else if(motif==='potion') fit(r,potion,32,36);
    else if(motif==='crystal') fit(r,crystal,32,36);
    else fit(r,rr=>knight(rr,direction,i/count));
    frames.push(f);
  }
  return {id:uid(),name,kind,width,height,frames,style:'Classic RPG',perspective:'Side view',tags:[],
    identity:{id:uid(),description:name,palette:[...DEFAULT_PALETTE],proportions:'Compact 2:5 head to body',features:[motif],lighting:'Upper left',approved:false},
    revisions:[]};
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
