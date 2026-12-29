import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import { z } from 'zod';
import { ProjectStore } from './store';
import { assetSchema, projectSchema, requestSchema } from './schema';
import { providerAvailable, runAgent } from './agent';
import { exportAsset, exportOptions } from './exporter';
import { imageImportSchema, importImage } from './importer';

export function createApp(directory=process.env.PIXEL_DATA_DIR||path.resolve('.pixel-projects')) {
  const app=express(), store=new ProjectStore(directory);
  let running=0;
  app.disable('x-powered-by');
  app.use((req:Request,res:Response,next:NextFunction)=>{
    const host=req.hostname.replace(/^\[|\]$/g,'');
    if(!['localhost','127.0.0.1','::1'].includes(host)) {res.status(403).json({error:'Local access only.'});return;}
    if(['POST','PUT','DELETE','PATCH'].includes(req.method)) {
      const origin=req.get('origin');
      if(origin) {
        try {if(new URL(origin).host!==req.get('host')) throw new Error();}
        catch {res.status(403).json({error:'Cross-origin requests are not allowed.'});return;}
      }
      if(req.method!=='DELETE' && !req.is('application/json')) {res.status(415).json({error:'JSON required.'});return;}
    }
    res.setHeader('X-Content-Type-Options','nosniff');next();
  });
  app.use('/api',express.json({limit:'64mb'}));
  app.get('/api/status',(_req,res)=>res.json({provider:providerAvailable(),version:'1.0.0'}));
  app.get('/api/projects',async (_req,res)=>res.json(await store.list()));
  app.get('/api/projects/:id/history',async (req,res)=>res.json(await store.history(req.params.id)));
  app.get('/api/projects/:id/history/:revision',async (req,res)=>{
    try {res.json(await store.revision(req.params.id,req.params.revision));}
    catch {res.status(404).json({error:'Revision could not be opened.'});}
  });
  app.get('/api/projects/:id',async (req,res)=>{
    try {res.json(await store.read(req.params.id));} catch {res.status(404).json({error:'Project could not be opened.'});}
  });
  app.put('/api/projects/:id',async (req,res)=>{
    const p=projectSchema.parse(req.body);
    if(p.id!==req.params.id) {res.status(400).json({error:'Project ID mismatch.'});return;}
    await store.save(p);res.json({ok:true});
  });
  app.delete('/api/projects/:id',async (req,res)=>{await store.remove(req.params.id);res.json({ok:true});});
  app.post('/api/agent',async (req,res)=>{
    const request=requestSchema.parse(req.body);
    if(running>=2) {res.status(429).json({error:'Two generation tasks are already running.'});return;}
    running++;
    const controller=new AbortController();
    res.on('close',()=>controller.abort());
    res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control','no-store');res.flushHeaders();
    const send=(data:unknown)=>{if(!res.destroyed)res.write(JSON.stringify(data)+'\n');};
    try {
      const result=await runAgent(request,event=>send({type:'activity',...event}),controller.signal);
      send({type:'result',result});
    } catch(error) {if(!controller.signal.aborted)send({type:'error',error:error instanceof Error?error.message:'Generation failed.'});}
    finally {running--;res.end();}
  });
  app.post('/api/export',async (req,res)=>{
    const body=z.object({asset:assetSchema,options:exportOptions,project:projectSchema.optional()}).parse(req.body);
    const result=await exportAsset(body.asset,body.options,body.project);
    const name=body.asset.name.replace(/[^a-z0-9_-]+/gi,'-').slice(0,80)||'asset';
    res.setHeader('Content-Type',result.mime);
    res.setHeader('Content-Disposition','attachment; filename="'+name+'.'+result.ext+'"');res.send(result.data);
  });
  app.post('/api/import-image',async (req,res)=>{
    const input=imageImportSchema.parse(req.body);
    res.json(await importImage(input));
  });
  app.use('/api',(_req,res)=>res.status(404).json({error:'Unknown endpoint.'}));
  app.use((error:unknown,_req:Request,res:Response,next:NextFunction)=>{
    if(res.headersSent) {next(error);return;}
    const message=error instanceof z.ZodError?'Invalid project or request data.':error instanceof Error?error.message:'Request failed.';
    res.status(error instanceof z.ZodError?400:500).json({error:message});
  });
  return app;
}
