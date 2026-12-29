import { describe, expect, it } from 'vitest';
import { colorHex, colorNumber, composite, cloneFrame, makeFrame, DEFAULT_PALETTE } from '../src/domain';
import { Raster, analyze, compatibleEdges, edgeSignature, transformRegion, validateAsset } from '../src/engine';
import { createAsset, sampleProject, terrain, transitionTile } from '../src/art';
import { animateAsset, applyRevision, enforcePalette, localGenerate, type GenerationRequest } from '../src/workflows';
import { assetSchema, projectSchema, requestSchema, commandSchema } from '../server/schema';
const request=():GenerationRequest=>({prompt:'Create a potion',operation:'create',width:16,height:16,kind:'sprite',frames:1,directions:['South'],palette:DEFAULT_PALETTE,strict:true,style:'Classic RPG',perspective:'Side view',iterations:1,provider:'local',model:'gpt-4.1',maxTokens:6000,fps:8,motion:''});
describe('pixel raster',()=>{
  it('round trips opaque colors and transparency',()=>{
    expect(colorHex(colorNumber('#aabbcc'))).toBe('#aabbcc');expect(colorHex(0)).toBe('transparent');
  });
  it('draws lines, fills bounded regions and clips shapes',()=>{
    const r=new Raster(5,5,Array(25).fill(0)),red=colorNumber('#ff0000'),blue=colorNumber('#0000ff');
    r.line(2,0,2,4,red);r.fill(0,0,blue);
    expect(r.get(1,4)).toBe(blue);expect(r.get(3,4)).toBe(0);
    r.polygon([{x:3,y:0},{x:4,y:0},{x:4,y:2}],red);
    r.rect(-2,-2,3,3,red);expect(r.get(0,0)).toBe(red);
    r.ellipse(0,0,3,3,blue);expect(r.get(1,1)).toBe(blue);
  });
  it('copies and transforms selections without reading overwritten pixels',()=>{
    const r=new Raster(3,2,[1,2,3,4,5,6]);
    transformRegion(r,{x:0,y:0,w:3,h:2},0,0,'flipX');expect(r.pixels).toEqual([3,2,1,6,5,4]);
    transformRegion(r,{x:0,y:0,w:3,h:2},0,0,'rotate');expect(r.pixels).toEqual([6,3,0,5,2,0]);
  });
  it('composites visible layers and duplicates frames independently',()=>{
    const f=makeFrame(2,2);f.layers[0].pixels[0]=1;
    const c=cloneFrame(f);c.layers[0].pixels[0]=2;c.layers[0].visible=false;
    expect(composite(f,4)[0]).toBe(1);expect(composite(c,4)[0]).toBe(0);expect(c.id).not.toBe(f.id);
  });
});
describe('art and workflows',()=>{
  it('validates the sample and rejects invalid commands and dimensions',()=>{
    const p=sampleProject();expect(projectSchema.safeParse(p).success).toBe(true);
    expect(commandSchema.safeParse({type:'line',x:0,y:0,x2:900,y2:0,color:'#ffffff'}).success).toBe(false);
    expect(requestSchema.safeParse({...request(),width:999}).success).toBe(false);
    p.assets[0].frames[0].layers[0].pixels.pop();expect(assetSchema.safeParse(p.assets[0]).success).toBe(false);
  });
  it('generates native pixels and enforces a strict palette',()=>{
    const result=localGenerate({...request(),palette:['#211c30','#e6ac58']});
    expect(validateAsset(result.asset,['#211c30','#e6ac58'])).toEqual([]);
    expect(analyze(result.asset.frames[0],16,16).opaque).toBeGreaterThan(0);
  });
  it('preserves locked frames, colors and pixels outside a selection',()=>{
    const a=createAsset('Knight','character',32,40,'knight',2);
    a.frames[1].locked=true;
    const b=applyRevision(a,[{type:'replace',from:'#b95755',color:'#61a272'}],{x:0,y:0,w:20,h:10});
    expect(b.frames[1]).toEqual(a.frames[1]);
    expect(b.frames[0].layers[0].pixels.slice(320)).toEqual(a.frames[0].layers[0].pixels.slice(320));
    const c=applyRevision(a,[{type:'replace',from:'#b95755',color:'#61a272'}],undefined,['#b95755']);
    expect(c.frames[0]).toEqual(a.frames[0]);
  });
  it('creates exactly the requested number of frames and directions',()=>{
    const a=createAsset('Knight','character',32,40,'knight');
    const b=animateAsset(a,6,['South','East','North','West'],'walk',12);
    expect(b.frames).toHaveLength(24);expect(b.frames[0].duration).toBe(83);
    expect(b.frames[6].direction).toBe('East');expect(a.frames).toHaveLength(1);
    expect(validateAsset(b)).toEqual([]);
  });
  it('checks seamless terrain edges and transition masks',()=>{
    const r=new Raster(16,16,Array(256).fill(0));terrain(r,42);
    const e=edgeSignature(r.pixels,16,16);expect(compatibleEdges(e.east,e.west)).toBe(true);expect(compatibleEdges(e.north,e.south)).toBe(true);
    const a=new Raster(16,16,Array(256).fill(0)),b=new Raster(16,16,Array(256).fill(0));
    transitionTile(a,2);transitionTile(b,8);
    expect(compatibleEdges(edgeSignature(a.pixels,16,16).east,edgeSignature(b.pixels,16,16).west)).toBe(true);
  });
  it('maps every color to the selected palette',()=>{
    const a=createAsset('Potion','sprite',24,24,'potion');enforcePalette(a,['#000000','#ffffff']);
    expect(validateAsset(a,['#000000','#ffffff'])).toEqual([]);
  });
  it('reports unsupported offline requests',()=>expect(()=>localGenerate({...request(),prompt:'A spaceship'})).toThrow('Local mode'));
});
