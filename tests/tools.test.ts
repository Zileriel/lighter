import { describe, expect, it } from 'vitest';
import { createAsset, createTransitions, sampleProject } from '../src/art';
import { colorNumber, composite, DEFAULT_PALETTE } from '../src/domain';
import { animateAsset, applyRevision } from '../src/workflows';
import { executeTools } from '../server/tools';
import { projectSchema } from '../server/schema';
import { importImage } from '../server/importer';
import { framePng } from '../server/render';
import { exportAsset, exportOptions } from '../server/exporter';
import { compatibleEdges, edgeSignature } from '../src/engine';
import sharp from 'sharp';
describe('validated tools',()=>{
  it('draws, inspects, masks and compares without modifying the source',()=>{
    const a=createAsset('Test','sprite',8,8,'potion'),id=a.frames[0].layers[0].id;
    const result=executeTools(a,[
      {tool:'draw',frame:0,layerId:id,commands:[{type:'rect',x:0,y:0,w:2,h:2,color:'#e6ac58'},{type:'outline',color:'#211c30'}]},
      {tool:'frame',frame:0,action:'duplicate'},
      {tool:'compare',a:0,b:1},{tool:'inspect',frame:0},{tool:'preview',frame:0,scale:2}
    ],DEFAULT_PALETTE);
    expect(result.asset.frames).toHaveLength(2);expect(result.results).toHaveLength(5);
    expect(a.frames).toHaveLength(1);expect(result.asset.frames[0].layers[0].pixels[0]).toBe(colorNumber('#e6ac58'));
    const masked=structuredClone(a);masked.frames[0].layers[0].mask=Array(64).fill(0);
    expect(composite(masked.frames[0],64).every(v=>v===0)).toBe(true);
  });
  it('rejects invalid batches and preserves locked regions and layers',()=>{
    const a=createAsset('Knight','character',32,40,'knight'),id=a.frames[0].layers[0].id;
    a.lockedRegions=[{x:0,y:0,w:32,h:40}];
    const revised=applyRevision(a,[{type:'replace',from:'#b95755',color:'#61a272'}]);
    expect(revised).toEqual(a);
    expect(()=>executeTools(a,[{tool:'draw',frame:0,layerId:id,commands:[{type:'pixel',x:999,y:0,color:'#ffffff'}]}])).toThrow();
    a.frames[0].layers[0].locked=true;
    expect(()=>executeTools(a,[{tool:'draw',frame:0,layerId:id,commands:[]}])).toThrow('locked');
  });
  it('creates distinct directional views and cardinal transition tiles',()=>{
    const a=createAsset('Knight','character',32,40,'knight');
    const views=animateAsset(a,2,['South','North','East','West'],'walk',8);
    expect(views.frames).toHaveLength(8);
    expect(views.frames[2].layers[0].pixels).not.toEqual(views.frames[4].layers[0].pixels);
    const tiles=createTransitions('Grass',16,16);
    expect(tiles.frames.map(f=>f.tileMask)).toEqual(Array.from({length:16},(_,i)=>i));
    const edges=tiles.frames.map(f=>edgeSignature(f.layers[0].pixels,16,16));
    for(let i=0;i<16;i++)for(let j=0;j<16;j++) {
      if(Boolean(i&2)===Boolean(j&8))expect(compatibleEdges(edges[i].east,edges[j].west)).toBe(true);
      if(Boolean(i&4)===Boolean(j&1))expect(compatibleEdges(edges[i].south,edges[j].north)).toBe(true);
    }
    const p=sampleProject();p.assets.push(tiles);expect(projectSchema.safeParse(p).success).toBe(true);
  });
});
describe('image interchange',()=>{
  it('imports native PNG sheets and preserves pixel values',async()=>{
    const a=createAsset('Potion','sprite',16,16,'potion');
    const data=framePng(a).toString('base64');
    const result=await importImage({name:'Imported',data,columns:2,rows:1,duration:125,kind:'sprite'});
    expect([result.width,result.height,result.frames.length]).toEqual([8,16,2]);
    expect(result.frames[0].layers[0].pixels[0]).toBe(a.frames[0].layers[0].pixels[0]);
  });
  it('retains the page count when scaling animated exports',async()=>{
    const a=createAsset('Knight','character',32,40,'knight',3);
    for(const format of ['gif','webp'] as const) {
      const out=await exportAsset(a,exportOptions.parse({format,scale:2}));
      const meta=await sharp(out.data,{animated:true}).metadata();
      expect(meta.pages).toBe(3);expect(meta.width).toBe(64);expect(meta.pageHeight).toBe(80);
    }
  });
});
