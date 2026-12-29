import { afterEach, describe, expect, it, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import sharp from 'sharp';
import { createApp } from '../server/app';
import { ProjectStore } from '../server/store';
import { exportAsset, exportOptions, apng } from '../server/exporter';
import { sampleProject, createAsset } from '../src/art';
import { runAgent } from '../server/agent';
import { DEFAULT_PALETTE } from '../src/domain';
import type { GenerationRequest } from '../src/workflows';
const dirs:string[]=[];
afterEach(async()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();for(const d of dirs.splice(0))await fs.rm(d,{recursive:true,force:true});});
async function temp(){const d=await fs.mkdtemp(path.join(os.tmpdir(),'pixel-test-'));dirs.push(d);return d;}
const req=():GenerationRequest=>({prompt:'A potion',operation:'create',width:16,height:16,kind:'sprite',frames:1,directions:['South'],palette:DEFAULT_PALETTE,strict:true,style:'Classic RPG',perspective:'Side view',iterations:1,provider:'openai',model:'gpt-4.1',maxTokens:6000,fps:8,motion:''});
describe('storage and API',()=>{
  it('saves atomically and recovers the previous version from backup',async()=>{
    const d=await temp(),store=new ProjectStore(d),p=sampleProject();await store.save(p);
    await store.save({...p,name:'New name'});await fs.writeFile(path.join(d,p.id+'.json'),'{broken');
    expect((await store.read(p.id)).name).toBe(p.name);
    await expect(store.read('../outside')).rejects.toThrow('Invalid project ID');
    await store.remove(p.id);expect(await store.list()).toEqual([]);
  });
  it('serves project persistence and streams local generation',async()=>{
    const d=await temp(),server=createApp(d).listen(0,'127.0.0.1');
    await new Promise<void>(r=>server.once('listening',r));
    const addr=server.address();if(!addr||typeof addr==='string')throw new Error('No address');
    const url='http://127.0.0.1:'+addr.port;
    try {
      const p=sampleProject();
      const put=await fetch(url+'/api/projects/'+p.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)});
      expect(put.status).toBe(200);
      expect((await (await fetch(url+'/api/projects')).json() as unknown[])).toHaveLength(1);
      const response=await fetch(url+'/api/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...req(),provider:'local'})});
      const events=(await response.text()).trim().split('\n').map(l=>JSON.parse(l));
      expect(events.at(-1).type).toBe('result');expect(events[0].stage).toBe('Planning');
      const blocked=await fetch(url+'/api/agent',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://example.com'},body:'{}'});
      expect(blocked.status).toBe(403);
    } finally {server.close();}
  });
});
describe('exports',()=>{
  it('exports exact pixels, indexed PNG, sheets and animation frames',async()=>{
    const a=createAsset('Knight','character',32,40,'knight',3);
    const png=await exportAsset(a,exportOptions.parse({format:'png'}));
    const decoded=PNG.sync.read(png.data);expect([decoded.width,decoded.height]).toEqual([32,40]);
    const indexed=await exportAsset(a,exportOptions.parse({format:'indexed'}));expect(indexed.data[25]).toBe(3);
    expect(PNG.sync.read(indexed.data).width).toBe(32);
    const sheet=await exportAsset(a,exportOptions.parse({format:'sheet',columns:2,spacing:2,padding:1,extrusion:1}));
    expect((await sharp(sheet.data).metadata()).width).toBe(72);
    const animation=apng(a);expect(animation.includes(Buffer.from('acTL'))).toBe(true);
    expect(animation.readUInt32BE(animation.indexOf(Buffer.from('acTL'))+4)).toBe(3);
    const gif=await exportAsset(a,exportOptions.parse({format:'gif'}));
    expect((await sharp(gif.data,{animated:true}).metadata()).pages).toBe(3);
    const webp=await exportAsset(a,exportOptions.parse({format:'webp'}));
    expect((await sharp(webp.data,{animated:true}).metadata()).pages).toBe(3);
  });
});
describe('provider agent',()=>{
  const response=(plan:object,input:number,output:number)=>Response.json({id:'resp_test',status:'completed',
    output:[{id:'msg_test',type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:JSON.stringify(plan),annotations:[]}]}],
    usage:{input_tokens:input,output_tokens:output,total_tokens:input+output}});
  it('validates tool plans, renders and reviews with a mocked provider',async()=>{
    vi.stubEnv('OPENAI_API_KEY','test-key');
    const command={type:'rect',x:3,y:3,x2:0,y2:0,w:8,h:8,points:[],color:'#e6ac58',from:'#000000'};
    const fetchMock=vi.fn().mockResolvedValueOnce(response({name:'Potion',issues:[],commands:[command]},10,20))
      .mockResolvedValueOnce(response({name:'Review',issues:[],commands:[]},5,5));
    vi.stubGlobal('fetch',fetchMock);
    const stages:string[]=[];const result=await runAgent(req(),e=>stages.push(e.stage),new AbortController().signal);
    expect(result.usage).toEqual({input:15,output:25});expect(stages).toContain('Inspecting');
    const body=JSON.parse(String(fetchMock.mock.calls[0][1].body));
    expect(body.tools[0].name).toBe('inspect_canvas');expect(body.text.format.type).toBe('json_schema');
    expect(result.asset.frames[0].layers[0].pixels.filter(Boolean)).toHaveLength(64);
  });
  it('propagates provider failures and cancellation',async()=>{
    vi.stubEnv('OPENAI_API_KEY','test-key');vi.stubGlobal('fetch',vi.fn().mockResolvedValue(new Response('',{status:401})));
    await expect(runAgent(req(),()=>{},new AbortController().signal)).rejects.toThrow('401');
    const c=new AbortController();c.abort();await expect(runAgent(req(),()=>{},c.signal)).rejects.toThrow();
  });
  it('executes the SDK canvas tool before accepting a structured plan',async()=>{
    vi.stubEnv('OPENAI_API_KEY','test-key');
    const fetchMock=vi.fn().mockResolvedValueOnce(Response.json({id:'resp_tool',status:'completed',
      output:[{id:'fc_test',type:'function_call',name:'inspect_canvas',call_id:'call_test',arguments:'{}',status:'completed'}],
      usage:{input_tokens:4,output_tokens:3,total_tokens:7}}))
      .mockResolvedValueOnce(response({name:'Tool sprite',issues:[],commands:[
        {type:'pixel',x:1,y:1,x2:0,y2:0,w:0,h:0,points:[],color:'#e6ac58',from:'#000000'}]},5,6));
    vi.stubGlobal('fetch',fetchMock);
    const result=await runAgent({...req(),iterations:0},()=>{},new AbortController().signal);
    expect(result.usage).toEqual({input:9,output:9});
    const second=JSON.parse(String(fetchMock.mock.calls[1][1].body));
    expect(JSON.stringify(second.input)).toContain('function_call_output');
    expect(result.asset.frames[0].layers[0].pixels.filter(Boolean)).toHaveLength(1);
  });
});
