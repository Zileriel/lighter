import { promises as fs } from 'node:fs';
import path from 'node:path';
import { sampleProject } from '../src/art';
import { framePng } from '../server/render';
const project=sampleProject();
await fs.mkdir('samples',{recursive:true});
await fs.writeFile('samples/evergreen.pixel.json',JSON.stringify(project));
for(const a of project.assets)await fs.writeFile(path.join('samples',a.name.toLowerCase().replaceAll(' ','-')+'.png'),framePng(a));
console.log('Wrote the Evergreen sample project and native-resolution PNGs.');
