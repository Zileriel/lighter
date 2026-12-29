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
        await fs.writeFile(tmp,JSON.stringify(project),'utf8');
        try {await fs.copyFile(file,file+'.bak');} catch(e) {if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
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
  }
}
