import { z } from 'zod';
import { createAsset } from '../src/art';
import { cloneFrame, composite, type Asset, type Frame } from '../src/domain';
import { analyze, Raster, validateAsset, type DrawCommand } from '../src/engine';
import { animateAsset, applyRevision, enforcePalette, localGenerate, paletteCommands, type Activity, type GenerationRequest, type GenerationResult } from '../src/workflows';
import { commandSchema } from './schema';
import { framePng } from './render';
import { executeTools } from './tools';

type Emit=(event:Activity)=>void;
const hex=z.string().regex(/^#[0-9a-f]{6}$/i);
const commandWire=z.object({
  type:z.enum(['pixel','line','rect','ellipse','polygon','curve','pattern','outline','fill','replace']),
  x:z.number().int(),y:z.number().int(),x2:z.number().int(),y2:z.number().int(),
  w:z.number().int(),h:z.number().int(),points:z.array(z.object({x:z.number().int(),y:z.number().int()})).max(64),
  color:hex,from:hex
});
const wireResponse=z.object({name:z.string().min(1).max(100),issues:z.array(z.string().max(200)).max(20),commands:z.array(commandWire).max(400)});
const pointSchema={type:'object',properties:{x:{type:'integer'},y:{type:'integer'}},required:['x','y'],additionalProperties:false};
const wireProperties={
  type:{type:'string',enum:['pixel','line','rect','ellipse','polygon','curve','pattern','outline','fill','replace']},
  x:{type:'integer'},y:{type:'integer'},x2:{type:'integer'},y2:{type:'integer'},w:{type:'integer'},h:{type:'integer'},
  points:{type:'array',items:pointSchema},color:{type:'string'},from:{type:'string'}
};
const responseFormat={type:'json_schema',name:'pixel_drawing',strict:true,schema:{
  type:'object',properties:{name:{type:'string'},issues:{type:'array',items:{type:'string'}},
    commands:{type:'array',items:{type:'object',properties:wireProperties,required:Object.keys(wireProperties),additionalProperties:false}}},
  required:['name','issues','commands'],additionalProperties:false
}};
function decodeCommand(c:z.infer<typeof commandWire>): DrawCommand | null {
  const {type,x,y,x2,y2,w,h,points,color,from}=c;
  const candidate=type==='pixel'||type==='fill'?{type,x,y,color}
    :type==='line'?{type,x,y,x2,y2,color}
    :type==='rect'||type==='ellipse'?{type,x,y,w,h,color}
    :type==='polygon'||type==='curve'?{type,points,color}:type==='outline'?{type,color}:
      type==='pattern'?{type,x,y,w,h,from,color}:{type,from,color};
  const parsed=commandSchema.safeParse(candidate); return parsed.success?parsed.data:null;
}
function imageInput(asset:Asset, frame?:Frame) {
  const scale=Math.min(8,Math.max(1,Math.floor(512/Math.max(asset.width,asset.height))));
  return {type:'input_image',image_url:'data:image/png;base64,'+framePng(asset,frame??asset.frames[0],scale).toString('base64')};
}
function endpoint() {
  const base=(process.env.OPENAI_BASE_URL||'https://api.openai.com/v1').replace(/\/$/,'');
  const url=new URL(base);
  if(url.protocol!=='https:' && !(url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))
    throw new Error('The provider URL must use HTTPS or loopback HTTP.');
  return base+'/responses';
}
export function providerAvailable() { return Boolean(process.env.OPENAI_API_KEY || process.env.OPENAI_BASE_URL); }
async function ask(req:GenerationRequest, instruction:string, reference:Asset|undefined, signal:AbortSignal, maxOutput:number,model=req.model) {
  const key=process.env.OPENAI_API_KEY;
  if(!providerAvailable()) throw new Error('Set OPENAI_API_KEY on the studio server to enable the OpenAI provider.');
  const content:object[]=[{type:'input_text',text:instruction}];
  if(reference) content.push(imageInput(reference,reference.frames[req.frameIndex??0]));
  const body={model,input:[{role:'system',content:
    'You are a skilled pixel artist. Return an ordered program of pixel-native drawing operations. Use compact polygons and clusters for silhouettes, shadows, highlights and selective outlines. Coordinates are integer native pixels, origin top left. All commands use color as #RRGGBB; unused numeric fields may be 0, points may be empty, from may be #000000. Never output code. For edits preserve unrelated pixels. Critique the supplied preview and propose only targeted corrections when asked.'},
    {role:'user',content}],text:{format:responseFormat},max_output_tokens:maxOutput};
  const retries=req.retries??1;
  for(let attempt=0;attempt<=retries;attempt++) {
    const response=await fetch(endpoint(),{method:'POST',headers:{'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})},
      body:JSON.stringify(body),signal:AbortSignal.any([signal,AbortSignal.timeout((req.timeoutSeconds??90)*1000)])});
    if((response.status===429 || response.status>=500) && attempt<retries) {
      await new Promise<void>((resolve,reject)=>{const t=setTimeout(resolve,750);signal.addEventListener('abort',()=>{clearTimeout(t);reject(signal.reason);},{once:true});});
      continue;
    }
    if(!response.ok) throw new Error('Provider request failed (HTTP '+response.status+'). Check your provider configuration.');
    const data=await response.json() as {output?:{content?:{type:string;text?:string}[]}[];output_text?:string;usage?:{input_tokens?:number;output_tokens?:number};status?:string};
    const text=data.output_text??data.output?.flatMap(o=>o.content??[]).find(c=>c.type==='output_text')?.text;
    if(!text) throw new Error('The provider returned no drawing plan'+(data.status==='incomplete'?' before the token limit was reached.':'.'));
    let parsed:z.infer<typeof wireResponse>;
    try {parsed=wireResponse.parse(JSON.parse(text));} catch {throw new Error('The provider returned an invalid drawing plan.');}
    const commands=parsed.commands.map(decodeCommand).filter((c):c is DrawCommand=>c!==null);
    if(parsed.commands.length && !commands.length) throw new Error('All provider drawing commands failed validation.');
    return {...parsed,commands,usage:{input:data.usage?.input_tokens??0,output:data.usage?.output_tokens??0}};
  }
  throw new Error('Provider request failed.');
}
function quality(asset:Asset, req:GenerationRequest) {
  if(validateAsset(asset,req.strict?req.palette:undefined).length) return 0;
  const stats=analyze(asset.frames[0],asset.width,asset.height);
  if(!stats.bounds) return 0;
  const isolated=stats.isolated/Math.max(1,stats.opaque);
  return Math.max(0,Math.min(1,0.8-isolated+Math.min(stats.colors,8)/40));
}
export async function runAgent(req:GenerationRequest, emit:Emit, signal:AbortSignal):Promise<GenerationResult> {
  const stage=(stage:string,message:string)=>{signal.throwIfAborted();emit({stage,message});};
  stage('Planning','Reading requirements and project constraints.');
  if(req.provider==='local') {
    stage(req.operation==='animate'?'Animating':'Drawing','Constructing pixels with the local artist.');
    const result=localGenerate(req);
    stage('Validating','Checking dimensions, palette and pixel structure.');
    return result;
  }
  const usage:{input:number;output:number;cost?:number}={input:0,output:0}, notes:string[]=[];
  if(req.maxCost!==undefined && (req.inputRate===undefined||req.outputRate===undefined))
    throw new Error('Enter input and output prices to use a cost limit.');
  if(req.inputRate!==undefined && req.outputRate!==undefined)usage.cost=0;
  // The token allowance is shared across planning and critique calls.
  let remaining=req.maxTokens;
  const call=async (instruction:string,ref?:Asset,review=false)=>{
    if(remaining<512) throw new Error('The generation token budget is exhausted.');
    const allowance=Math.min(remaining,Math.max(512,Math.floor(req.maxTokens/Math.max(2,req.iterations+1))));
    if(req.maxCost!==undefined) {
      const estimate=((Buffer.byteLength(instruction)+512+(ref?8192:0))*(req.inputRate??0)+allowance*(req.outputRate??0))/1000000;
      if((usage.cost??0)+estimate>req.maxCost)throw new Error('The estimated provider cost would exceed the configured limit.');
    }
    const response=await ask(req,instruction,ref,signal,allowance,review?(req.critiqueModel||req.model):req.model);
    remaining-=response.usage.output; usage.input+=response.usage.input;usage.output+=response.usage.output;
    if(usage.cost!==undefined)usage.cost=(usage.input*(req.inputRate??0)+usage.output*(req.outputRate??0))/1000000;
    return response;
  };
  const brief='Request: '+req.prompt+'\nCanvas: '+req.width+' by '+req.height+
    '. Style: '+req.style+'. Perspective: '+req.perspective+'. Palette: '+req.palette.join(', ')+
    '. Strict palette: '+req.strict+'. Lighting: '+(req.lighting??'Upper left')+'. Direction: '+req.directions[0]+'.'+
    (req.projection?' Projection: '+JSON.stringify(req.projection)+'.':'');
  let asset:Asset;
  if(req.operation==='create') {
    stage('Drawing','Building the silhouette, materials and details.');
    const plan=await call(brief+' Create a complete drawing program on a transparent canvas. Use any supplied reference for style and identity.',req.reference);
    asset=createAsset(plan.name,req.kind,req.width,req.height,'potion');
    asset.identity.features=[req.prompt.slice(0,100)];asset.identity.description=req.prompt.slice(0,500);asset.identity.palette=[...req.palette];
    asset.frames[0].layers[0].pixels.fill(0);
    asset=executeTools(asset,[{tool:'draw',frame:0,layerId:asset.frames[0].layers[0].id,commands:plan.commands}],req.strict?req.palette:undefined).asset;
    notes.push(...plan.issues);
    asset.style=req.style; asset.perspective=req.perspective;
  } else {
    if(!req.source) throw new Error('Choose a source asset first.');
    asset=structuredClone(req.source);
  }
  if(req.operation==='edit') {
    stage('Revising','Inspecting the source and planning a targeted edit.');
    const plan=await call(brief+' Apply only the requested changes to the supplied artwork. Return drawing commands for the changed region only.',asset);
    const target=asset.frames[req.frameIndex??0];
    if(!target) throw new Error('The selected frame does not exist.');
    const single={...asset,frames:[target]};
    const revised=applyRevision(single,req.strict?paletteCommands(plan.commands,req.palette):plan.commands,req.region,req.lockedColors,req.layerId);
    asset.frames[req.frameIndex??0]=revised.frames[0];notes.push(...plan.issues);
  } else {
    stage('Animating','Constructing coordinated poses from the shared artwork.');
    asset=animateAsset(asset,req.frames,req.directions,req.motion,req.fps,req.operation==='animate'?req.frameIndex??0:0);
    // Directional views are separately drawn against the same visual reference.
    if(req.directions.length>1) {
      const base=structuredClone(asset);
      for(let d=1;d<req.directions.length;d++) {
        stage('Drawing','Constructing the '+req.directions[d]+' view.');
        const view=await call(brief+' Draw the same asset viewed from '+req.directions[d]+
          '. Preserve identity, proportions, equipment and anatomical handedness. Return commands to redraw on a cleared canvas.',base);
        const f=cloneFrame(base.frames[0]);f.layers=[{...f.layers[0],pixels:Array(asset.width*asset.height).fill(0)}];
        const raster=new Raster(asset.width,asset.height,f.layers[0].pixels); view.commands.forEach(c=>raster.execute(c));
        const directionAsset=animateAsset({...base,frames:[f]},req.frames,[req.directions[d]],req.motion,req.fps);
        asset.frames.splice(d*req.frames,req.frames,...directionAsset.frames);
      }
    }
  }
  if(req.strict && req.operation!=='edit') enforcePalette(asset,req.palette);
  stage('Inspecting','Rendering the result and checking technical constraints.');
  let best=quality(asset,req);
  for(let i=0;i<req.iterations && remaining>=512 && req.operation!=='edit';i++) {
    let critique:Awaited<ReturnType<typeof ask>>;
    try {
      critique=await call('Inspect this pixel art against the brief. '+brief+
        ' Identify specific visible issues. If useful, return targeted commands to correct them; otherwise return an empty commands array.',asset,true);
    } catch(error) {
      signal.throwIfAborted();
      notes.push('Visual review stopped: '+(error instanceof Error?error.message:'Provider unavailable.')+' The current result was retained.');
      break;
    }
    notes.push(...critique.issues);
    if(!critique.commands.length) break;
    stage('Revising','Testing targeted corrections against the previous version.');
    const candidate=structuredClone(asset);
    candidate.frames[0]=applyRevision({...candidate,frames:[candidate.frames[0]]},critique.commands,req.region,req.lockedColors).frames[0];
    if(req.strict) enforcePalette(candidate,req.palette);
    const score=quality(candidate,req);
    if(score>=best && score>0) {asset=candidate;best=score;} else {notes.push('A revision was discarded after technical review.');break;}
  }
  const issues=validateAsset(asset,req.strict?req.palette:undefined);
  if(!analyze(asset.frames[0],asset.width,asset.height).bounds)throw new Error('The provider produced an empty canvas.');
  stage('Validating',issues.length?'Reviewing remaining technical issues.':'Final pixel and palette checks passed.');
  return {asset,notes:[...new Set([...notes,...issues])],usage,score:best};
}
