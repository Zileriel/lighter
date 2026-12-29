import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Project } from '../src/domain';
import { projectSchema } from './schema';
const validId=(id:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
export class ProjectStore {
  private pending=new Map<string,Promise<void>>();
  constructor(private directory:string) {}
  private file(id:string) {
    if(!validId(id)) throw new Error('Invalid project ID.');
    return path.join(this.directory,id+'.json');
  }
  async list() {
    await fs.mkdir(this.directory,{recursive:true});
    const files=await fs.readdir(this.directory),out:{id:string;name:string;updated:string;assets:number}[]=[];
    for(const file of files) {
      if(!file.endsWith('.json') || !validId(file.slice(0,-5))) continue;
      try {const p=await this.read(file.slice(0,-5));out.push({id:p.id,name:p.name,updated:p.updated,assets:p.assets.length});} catch { /* A damaged file remains available for manual recovery. */ }
    }
    return out.sort((a,b)=>b.updated.localeCompare(a.updated));
  }
  async read(id:string):Promise<Project> {
    const file=this.file(id);
    try {return projectSchema.parse(JSON.parse(await fs.readFile(file,'utf8')));}
    catch(error) {
      try {return projectSchema.parse(JSON.parse(await fs.readFile(file+'.bak','utf8')));}
      catch {throw error;}
    }
  }
  async save(project:Project) {
    const file=this.file(project.id),previous=this.pending.get(project.id)??Promise.resolve();
    const task=previous.catch(()=>{}).then(async()=>{
      await fs.mkdir(this.directory,{recursive:true});
      const tmp=file+'.'+randomUUID()+'.tmp';
      try {
        const content=JSON.stringify(project);
        const existing=await fs.readFile(file,'utf8').catch(()=>undefined);
        if(existing===content)return;
        await fs.writeFile(tmp,content,'utf8');
        try {
          await fs.copyFile(file,file+'.bak');
          const history=path.join(this.directory,'history',project.id);
          await fs.mkdir(history,{recursive:true});
          await fs.copyFile(file,path.join(history,Date.now()+'-'+randomUUID()+'.json'));
          const entries=(await fs.readdir(history)).filter(n=>n.endsWith('.json')).sort().reverse();
          for(const old of entries.slice(20))await fs.rm(path.join(history,old));
        } catch(e) {if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
        await fs.rename(tmp,file);
      } finally {await fs.rm(tmp,{force:true});}
    });
    this.pending.set(project.id,task);
    try {await task;} finally {if(this.pending.get(project.id)===task)this.pending.delete(project.id);}
  }
  async remove(id:string) {
    const file=this.file(id);
    await this.pending.get(id);
    await fs.rm(file,{force:true});await fs.rm(file+'.bak',{force:true});
    await fs.rm(path.join(this.directory,'history',id),{recursive:true,force:true});
  }
  async history(id:string) {
    this.file(id);
    const dir=path.join(this.directory,'history',id);
    const files=await fs.readdir(dir).catch(()=>[] as string[]);
    return files.filter(f=>/^\d+-[0-9a-f-]{36}\.json$/i.test(f)).sort().reverse()
      .map(file=>({id:file.slice(0,-5),date:new Date(Number(file.split('-')[0])).toISOString()}));
  }
  async revision(id:string,revision:string):Promise<Project> {
    this.file(id);
    if(!/^\d+-[0-9a-f-]{36}$/i.test(revision))throw new Error('Invalid revision ID.');
    const file=path.join(this.directory,'history',id,revision+'.json');
    return projectSchema.parse(JSON.parse(await fs.readFile(file,'utf8')));
  }
}
