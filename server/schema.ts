import { z } from 'zod';
import type { Asset, Project } from '../src/domain';
import type { DrawCommand } from '../src/engine';
import type { GenerationRequest } from '../src/workflows';
const hex=z.string().regex(/^#[0-9a-f]{6}$/i);
const id=z.string().uuid();
const dimension=z.number().int().min(1).max(256);
const coord=z.number().int().min(-256).max(512);
const layer=z.object({id,name:z.string().max(100),visible:z.boolean(),locked:z.boolean(),
  pixels:z.array(z.number().int().min(0).max(4294967295)).max(65536),
  mask:z.array(z.number().int().min(0).max(1)).max(65536).optional()});
const frame=z.object({id,duration:z.number().int().min(10).max(65535),direction:z.string().max(30),locked:z.boolean(),layers:z.array(layer).min(1).max(16),tileMask:z.number().int().min(0).max(15).optional()});
export const assetSchema: z.ZodType<Asset> = z.object({
  id,name:z.string().min(1).max(100),kind:z.enum(['sprite','character','tileset','effect']),
  width:dimension,height:dimension,frames:z.array(frame).min(1).max(128),
  identity:z.object({id,description:z.string().max(500),palette:z.array(hex).max(256),
    proportions:z.string().max(200),features:z.array(z.string().max(100)).max(50),lighting:z.string().max(80),approved:z.boolean()}),
  style:z.string().max(80),perspective:z.string().max(80),tags:z.array(z.string().max(50)).max(50),
  tileSize:dimension.optional(),revisions:z.array(z.object({date:z.string(),label:z.string().max(200)})).max(200),
  lockedRegions:z.array(z.object({x:coord,y:coord,w:dimension,h:dimension})).max(100).optional()
}).superRefine((a,ctx)=>{
  let total=0;
  for(const f of a.frames) for(const l of f.layers) {
    total+=l.pixels.length;
    if(l.pixels.length!==a.width*a.height) ctx.addIssue({code:'custom',message:'Layer dimensions do not match asset.'});
    if(l.mask && l.mask.length!==a.width*a.height)ctx.addIssue({code:'custom',message:'Mask dimensions do not match asset.'});
    if(l.pixels.some(p=>p!==0 && (p&255)!==255)) ctx.addIssue({code:'custom',message:'Only opaque or transparent pixels are supported.'});
  }
  if(total>12000000) ctx.addIssue({code:'custom',message:'Asset exceeds pixel budget.'});
});
export const projectSchema: z.ZodType<Project> = z.object({
  version:z.literal(1),id,name:z.string().min(1).max(100),updated:z.string(),
  assets:z.array(assetSchema).max(300),palette:z.array(hex).min(1).max(256),
  rules:z.object({lighting:z.string().max(80),strictPalette:z.boolean(),style:z.string().max(80)}),
  conversations:z.array(z.object({date:z.string(),prompt:z.string().max(3000),operation:z.enum(['create','animate','edit']),
    assetId:id,notes:z.array(z.string().max(500)).max(50),usage:z.object({input:z.number().int().nonnegative(),output:z.number().int().nonnegative(),cost:z.number().nonnegative().optional()}).optional()})).max(200).optional()
});
export const requestSchema: z.ZodType<GenerationRequest> = z.object({
  prompt:z.string().min(1).max(3000),operation:z.enum(['create','animate','edit']),width:dimension,height:dimension,kind:z.enum(['sprite','character','tileset','effect']),
  frames:z.number().int().min(1).max(16),directions:z.array(z.string().max(30)).min(1).max(8),
  palette:z.array(hex).min(1).max(256),strict:z.boolean(),style:z.string().max(80),perspective:z.string().max(80),
  iterations:z.number().int().min(0).max(3),provider:z.enum(['local','openai']),model:z.string().regex(/^[a-zA-Z0-9._:-]{1,80}$/),
  maxTokens:z.number().int().min(512).max(32000),source:assetSchema.optional(),reference:assetSchema.optional(),layerId:id.optional(),
  region:z.object({x:coord,y:coord,w:dimension,h:dimension}).optional(),lockedColors:z.array(hex).max(256).optional(),frameIndex:z.number().int().min(0).max(127).optional(),
  fps:z.number().int().min(1).max(60),motion:z.string().max(3000),
  critiqueModel:z.string().regex(/^[a-zA-Z0-9._:-]{1,80}$/).optional(),
  timeoutSeconds:z.number().int().min(5).max(300).optional(),retries:z.number().int().min(0).max(2).optional(),
  maxCost:z.number().positive().max(1000).optional(),inputRate:z.number().nonnegative().max(10000).optional(),
  outputRate:z.number().nonnegative().max(10000).optional(),lighting:z.string().max(80).optional(),
  projection:z.object({azimuth:z.number().min(0).max(360),elevation:z.number().min(0).max(90),ratio:z.number().min(.25).max(4)}).optional()
}).superRefine((r,ctx)=>{
  if(r.width*r.height*r.frames*r.directions.length>8000000) ctx.addIssue({code:'custom',message:'Requested animation exceeds pixel budget.'});
  if(r.operation!=='create'&&!r.source)ctx.addIssue({code:'custom',message:'A source asset is required.'});
  if(r.source && r.frameIndex!==undefined && r.frameIndex>=r.source.frames.length)ctx.addIssue({code:'custom',message:'The selected frame does not exist.'});
});
export const commandSchema: z.ZodType<DrawCommand> = z.discriminatedUnion('type',[
  z.object({type:z.literal('pixel'),x:coord,y:coord,color:hex}),
  z.object({type:z.literal('line'),x:coord,y:coord,x2:coord,y2:coord,color:hex}),
  z.object({type:z.enum(['rect','ellipse']),x:coord,y:coord,w:dimension,h:dimension,color:hex}),
  z.object({type:z.literal('polygon'),points:z.array(z.object({x:coord,y:coord})).min(3).max(64),color:hex}),
  z.object({type:z.literal('curve'),points:z.array(z.object({x:coord,y:coord})).length(3),color:hex}),
  z.object({type:z.literal('pattern'),x:coord,y:coord,w:dimension,h:dimension,color:hex,from:hex}),
  z.object({type:z.literal('outline'),color:hex}),
  z.object({type:z.literal('fill'),x:coord,y:coord,color:hex}),
  z.object({type:z.literal('replace'),from:hex,color:hex})
]);
