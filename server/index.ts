import path from 'node:path';
import { createServer as createHttpServer } from 'node:http';
import express from 'express';
import { createApp } from './app';
const app=createApp();
const httpServer=createHttpServer(app);
const production=process.env.NODE_ENV==='production' || import.meta.url.includes('/dist/server/');
if(production) {
  app.use(express.static(path.resolve('dist/client')));
  app.use((_req,res)=>res.sendFile(path.resolve('dist/client/index.html')));
} else {
  const {createServer}=await import('vite');
  const vite=await createServer({server:{middlewareMode:true,host:'127.0.0.1',hmr:{server:httpServer}},appType:'spa'});
  app.use(vite.middlewares);
}
const port=Number(process.env.PORT||5173);
httpServer.listen(port,'127.0.0.1',()=>console.log('Pixel Atelier is running at http://127.0.0.1:'+port));
