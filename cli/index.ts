import { parseArgs } from 'node:util';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { DEFAULT_PALETTE, PALETTES, uid, type AssetKind, type Project } from '../src/domain';
import { localGenerate, localMotif, type GenerationRequest } from '../src/workflows';
import { requestSchema } from '../server/schema';
import { exportAsset, exportOptions } from '../server/exporter';

const help = `Lighter CLI — pixel art sprite generator

Usage:
  lighter generate "a blue potion" [options]
  lighter list
  lighter --version

Options:
  -o, --output PATH       Output file (default sprite.png)
  -s, --size N|WxH        Canvas size (default 32)
  -f, --format FORMAT     png, indexed, sheet, apng, gif, webp, frames,
                          metadata, project, bundle (default inferred from output)
  -k, --kind KIND         sprite, character, tileset, effect
      --frames N          Animation frames (1–16)
      --fps N             Frames per second (1–60)
      --motion TEXT       Motion description
      --direction NAME    Direction, comma-separated (default South)
      --palette NAME      Atelier dusk, Game Boy, Warm earth, Ocean
      --provider NAME     local or openai (default local)
      --model NAME        OpenAI model (default gpt-4.1)
      --style TEXT        Style description
      --scale N           Export scale (1–8, nearest neighbor)
      --columns N         Sheet columns
      --force             Allow replacing an existing output
  -h, --help              Show help

Local motifs include potion, crystal, sword, tree, building, chest,
creature, terrain and knight. OpenAI requires OPENAI_API_KEY and may incur costs.
`;
const version = '1.0.0';
async function main() {
  const { values: v, positionals } = parseArgs({allowPositionals:true, strict:true, options:{
    help:{type:'boolean',short:'h'},version:{type:'boolean',short:'v'},
    output:{type:'string',short:'o'},size:{type:'string',short:'s'},format:{type:'string',short:'f'},
    kind:{type:'string',short:'k'},frames:{type:'string'},fps:{type:'string'},motion:{type:'string'},
    direction:{type:'string'},palette:{type:'string'},provider:{type:'string'},model:{type:'string'},
    style:{type:'string'},scale:{type:'string'},columns:{type:'string'},force:{type:'boolean'}
  }});
  if(v.help || (!positionals.length&&!v.version)) {console.log(help);return;}
  if(v.version) {console.log(version);return;}
  const [command,...words]=positionals;
  if(command==='list') {console.log('Local motifs: potion, crystal, sword, tree, building, chest, creature, terrain, knight');console.log('Palettes: '+Object.keys(PALETTES).join(', '));return;}
  if(command!=='generate') throw new Error('Unknown command. Run lighter --help.');
  const prompt=words.join(' ').trim();
  if(!prompt) throw new Error('Provide a sprite description.');
  const size=/^(\d+)(?:x(\d+))?$/i.exec(v.size??'32');
  if(!size) throw new Error('Size must be N or WxH.');
  const paletteName=v.palette??'Atelier dusk';
  const palette=PALETTES[paletteName];
  if(!palette) throw new Error('Unknown palette. Run lighter list.');
  const provider=v.provider??'local';
  const req=requestSchema.parse({
    prompt,operation:'create',width:Number(size[1]),height:Number(size[2]??size[1]),
    kind:v.kind??'sprite',frames:Number(v.frames??1),fps:Number(v.fps??8),
    directions:(v.direction??'South').split(',').map(s=>s.trim()).filter(Boolean),
    palette:[...palette],strict:true,style:v.style??'Pixel art',perspective:'Front',
    iterations:0,provider,model:v.model??'gpt-4.1',maxTokens:12000,motion:v.motion??prompt
  });
  const output=path.resolve(v.output??'sprite.png');
  const ext=path.extname(output).slice(1).toLowerCase();
  const format=v.format??({png:'png',apng:'apng',gif:'gif',webp:'webp',json:'metadata',zip:'bundle'} as Record<string,string>)[ext]??'png';
  const opts=exportOptions.parse({format,scale:Number(v.scale??1),columns:Number(v.columns??4)});
  if(!v.force) {try {await fs.access(output);throw new Error('Output already exists. Use --force to replace it.');} catch(e) {if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}}
  if(provider==='local'&&!localMotif(prompt)) throw new Error('Unsupported local motif. Run lighter list or select --provider openai.');
  const result=provider==='local'?localGenerate(req):await (await import('../server/agent')).runAgent(req,()=>{},AbortSignal.timeout(300000));
  const project:Project={version:1,id:uid(),name:result.asset.name,updated:new Date().toISOString(),assets:[result.asset],palette:[...palette],rules:{lighting:'Upper left',strictPalette:true,style:req.style}};
  const exported=await exportAsset(result.asset,opts,project);
  await fs.writeFile(output,exported.data,{flag:v.force?'w':'wx'});
  console.log('Saved '+output+' ('+result.asset.width+'x'+result.asset.height+', '+result.asset.frames.length+' frame(s))');
}
main().catch(e=>{console.error('lighter: '+(e instanceof Error?e.message:String(e)));process.exitCode=1;});
