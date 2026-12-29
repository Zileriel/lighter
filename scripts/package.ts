import { promises as fs } from 'node:fs';
import path from 'node:path';
import { zipSync, strToU8 } from 'fflate';
const files:Record<string,Uint8Array>={};
async function collect(dir:string) {
  for(const entry of await fs.readdir(dir,{withFileTypes:true})) {
    const file=path.join(dir,entry.name);
    if(entry.isDirectory())await collect(file);
    else files[file.replaceAll('\\','/')]=await fs.readFile(file);
  }
}
await collect('dist/client');await collect('dist/server');
for(const name of ['package.json','package-lock.json','README.md','LICENSE'])files[name]=await fs.readFile(name);
files['start.cmd']=strToU8('@echo off\r\ncd /d "%~dp0"\r\nif not exist node_modules npm ci --omit=dev\r\nset NODE_ENV=production\r\nnode dist/server/index.js\r\n');
files['start.sh']=strToU8('#!/bin/sh\ncd "$(dirname "$0")"\n[ -d node_modules ] || npm ci --omit=dev\nNODE_ENV=production node dist/server/index.js\n');
await fs.writeFile('pixel-atelier.zip',zipSync(files,{level:6}));
console.log('Created pixel-atelier.zip. Node.js 22.12 or newer is required.');
