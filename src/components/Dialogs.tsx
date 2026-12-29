import { useEffect, useState, type ChangeEvent } from 'react';
import { Download, FolderOpen, FilePlus2, Copy, Upload, Trash2, Check } from 'lucide-react';
import { DEFAULT_PALETTE, PALETTES, makeFrame, uid, type Asset, type AssetKind, type Project } from '../domain';
import { enforcePalette, summarizeColors } from '../workflows';
import { api, type ProjectSummary, type Studio } from '../useStudio';
import { Modal } from './UI';
export type Dialog='projects'|'history'|'newProject'|'newAsset'|'asset'|'palette'|'settings'|'export'|null;
type Props={dialog:Exclude<Dialog,null>;studio:Studio;close:()=>void;open:(d:Dialog)=>void;onImport:()=>void;onProject:(p:Project,savePrevious?:boolean)=>void};
export function Dialogs({dialog,studio:s,close,open,onImport,onProject}:Props) {
  const [name,setName]=useState(dialog==='asset'?s.asset?.name??'':dialog==='settings'?s.project.name:'');
  const [width,setWidth]=useState(32),[height,setHeight]=useState(32),[kind,setKind]=useState<AssetKind>('sprite');
  const [tags,setTags]=useState(s.asset?.tags.join(', ')??'');
  const [palette,setPalette]=useState(s.project.palette.join('\n')),[strict,setStrict]=useState(s.project.rules.strictPalette);
  const [remap,setRemap]=useState(false);
  const [style,setStyle]=useState(s.project.rules.style),[light,setLight]=useState(s.project.rules.lighting);
  const [projects,setProjects]=useState<ProjectSummary[]>([]),[error,setError]=useState('');
  const [history,setHistory]=useState<{id:string;date:string}[]>([]);
  const [format,setFormat]=useState('png'),[columns,setColumns]=useState(4),[scale,setScale]=useState(1);
  const [spacing,setSpacing]=useState(0),[padding,setPadding]=useState(0),[extrusion,setExtrusion]=useState(0);
  const [power,setPower]=useState(false),[engine,setEngine]=useState('generic'),[exporting,setExporting]=useState(false);
  const [anchorX,setAnchorX]=useState(.5),[anchorY,setAnchorY]=useState(1);
  const [theme,setTheme]=useState(localStorage.getItem('pixel-theme')??'dark');
  useEffect(()=>{
    if(dialog==='projects')api.json<ProjectSummary[]>('/api/projects').then(setProjects).catch(e=>setError(e.message));
    if(dialog==='history')api.json<{id:string;date:string}[]>('/api/projects/'+s.project.id+'/history').then(setHistory).catch(e=>setError(e.message));
  },[dialog,s.project.id]);
  const savePalette=()=>{
    const colors=[...new Set(palette.split(/[\s,]+/).filter(Boolean).map(c=>c.toLowerCase()))];
    if(!colors.length||colors.length>256||colors.some(c=>!/^#[0-9a-f]{6}$/.test(c))) {setError('Enter 1–256 hex colors, one per line.');return;}
    s.commit(p=>{p.palette=colors;p.rules.strictPalette=strict;if(remap)p.assets.forEach(a=>enforcePalette(a,colors));});close();
  };
  const exportFile=async()=>{
    if(!s.asset)return;setExporting(true);setError('');
    try {
      const res=await fetch('/api/export',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({asset:s.asset,project:s.project,options:{format,columns,scale,spacing,padding,extrusion,powerOfTwo:power,engine,anchorX,anchorY,frame:s.frameIndex}})});
      if(!res.ok)throw new Error((await res.json()).error??'Export failed.');
      const url=URL.createObjectURL(await res.blob()),a=document.createElement('a');
      a.href=url;a.download=res.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1]??'export';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);close();
    } catch(e) {setError((e as Error).message);}finally {setExporting(false);}
  };
  const openProject=async(id:string)=>{
    try {const p=await api.json<Project>('/api/projects/'+id);onProject(p);close();}catch(e){setError((e as Error).message);}
  };
  const number=(label:string,value:number,set:(n:number)=>void,min:number,max:number)=><label>{label}<input type="number" min={min} max={max} value={value} onChange={e=>set(Math.max(min,Math.min(max,+e.target.value||min)))}/></label>;
  if(dialog==='projects')return <Modal title="Projects" onClose={close}>
    <div className="dialog-body">
      <div className="project-list">{projects.length?projects.map(p=><div className={'project-list-row '+(p.id===s.project.id?'current':'')} key={p.id}>
        <button className="project-open" onClick={()=>void openProject(p.id)}><FolderOpen size={18}/><span><strong>{p.name}</strong><small>{p.assets} assets · {new Date(p.updated).toLocaleDateString()}</small></span>{p.id===s.project.id&&<Check size={16} aria-label="Current project"/>}</button>
        <button className="project-delete" title="Delete project" aria-label={'Delete '+p.name} onClick={async()=>{
          if(!confirm('Permanently delete '+p.name+' and its revision history?'))return;
          try {
            if(p.id===s.project.id) {
              const empty:Project={...structuredClone(s.project),id:uid(),name:'Untitled project',assets:[],conversations:[],updated:new Date().toISOString()};
              await api.put(empty);onProject(empty,false);
            }
            await api.json('/api/projects/'+p.id,{method:'DELETE'});setProjects(list=>list.filter(x=>x.id!==p.id));
          } catch(e){setError((e as Error).message);}
        }}><Trash2 size={15}/></button>
      </div>):<p>No saved projects yet.</p>}</div>
      <div className="dialog-actions"><button onClick={()=>open('newProject')}><FilePlus2 size={16}/> New project</button>
        <button onClick={onImport}><Upload size={16}/> Import file</button></div>
      <button className="subtle full" onClick={()=>{const p=structuredClone(s.project);p.id=uid();p.name=(p.name+' copy').slice(0,100);p.updated=new Date().toISOString();void api.put(p).then(()=>{onProject(p);close();}).catch(e=>setError(e.message));}}><Copy size={15}/> Duplicate current project</button>
      <button className="subtle full" onClick={()=>open('history')}>Current project history</button>
      {error&&<p className="error">{error}</p>}
    </div>
  </Modal>;
  if(dialog==='history')return <Modal title="Project revision history" onClose={close}><div className="dialog-body">
    {history.length?<div className="project-list">{history.map(h=><button key={h.id} onClick={async()=>{
      try {
        const p=await api.json<Project>('/api/projects/'+s.project.id+'/history/'+h.id);
        s.commit(current=>{Object.assign(current,p,{updated:new Date().toISOString()});});s.selectAsset(p.assets[0]);close();
      }catch(e){setError((e as Error).message);}
    }}>{new Date(h.date).toLocaleString()}</button>)}</div>:<p>No previous saves yet.</p>}
    {error&&<p className="error">{error}</p>}
  </div></Modal>;
  if(dialog==='newProject')return <Modal title="New project" onClose={close}><form className="dialog-body" onSubmit={e=>{
    e.preventDefault();const p:Project={version:1,id:uid(),name:name.trim(),updated:new Date().toISOString(),assets:[],palette:[...DEFAULT_PALETTE],rules:{lighting:'Upper left',strictPalette:true,style:'Classic RPG'}};
    onProject(p);close();open('newAsset');
  }}>
    <label>Project name<input autoFocus required maxLength={100} value={name} onChange={e=>setName(e.target.value)} placeholder="My game project"/></label>
    <div className="dialog-actions"><button type="submit" className="primary" disabled={!name.trim()}>Create project</button></div>
  </form></Modal>;
  if(dialog==='newAsset')return <Modal title="New asset" onClose={close}><form className="dialog-body" onSubmit={e=>{
    e.preventDefault();const asset:Asset={id:uid(),name:name.trim(),kind,width,height,frames:[makeFrame(width,height)],
      identity:{id:uid(),description:name,proportions:'',features:[],palette:[...s.project.palette],lighting:s.project.rules.lighting,approved:false},
      style:s.project.rules.style,perspective:'Side view',tags:[],revisions:[],...(kind==='tileset'?{tileSize:Math.min(width,height)}:{})};
    s.commit(p=>p.assets.push(asset));s.selectAsset(asset);close();
  }}>
    <label>Asset name<input required autoFocus value={name} maxLength={100} onChange={e=>setName(e.target.value)} placeholder="Untitled sprite"/></label>
    <label>Type<select value={kind} onChange={e=>setKind(e.target.value as AssetKind)}><option value="sprite">Sprite</option><option value="character">Character</option><option value="tileset">Tileset</option><option value="effect">Effect</option></select></label>
    <div className="field-pair">{number('Width',width,setWidth,1,256)}{number('Height',height,setHeight,1,256)}</div>
    <div className="preset-row">{[8,16,24,32,48,64,96,128,256].map(n=><button type="button" key={n} onClick={()=>{setWidth(n);setHeight(n);}}>{n}</button>)}</div>
    <button type="button" className="subtle full" onClick={onImport}><Upload size={15}/> Import existing artwork</button>
    <button className="primary full" type="submit" disabled={!name.trim()}>Create asset</button>
  </form></Modal>;
  if(dialog==='asset'&&s.asset)return <Modal title="Asset properties" onClose={close}><form className="dialog-body" onSubmit={e=>{
    e.preventDefault();s.editAsset(a=>{a.name=name.trim();a.tags=tags.split(',').map(t=>t.trim()).filter(Boolean).slice(0,50);});close();
  }}>
    <label>Name<input autoFocus required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>Tags<input value={tags} onChange={e=>setTags(e.target.value)} placeholder="character, armored"/></label>
    <label className="check-label"><input type="checkbox" checked={s.asset.identity.approved} onChange={e=>s.editAsset(a=>{a.identity.approved=e.target.checked;})}/> Approved identity</label>
    <div className="dialog-actions">
      <button type="button" onClick={()=>{const a=structuredClone(s.asset!);a.id=uid();a.identity.id=uid();a.name=(a.name+' copy').slice(0,100);a.frames.forEach(f=>{f.id=uid();f.layers.forEach(l=>{l.id=uid();});});s.commit(p=>p.assets.push(a));s.selectAsset(a);close();}}><Copy size={15}/> Duplicate</button>
      <button type="button" className="danger" onClick={()=>{if(confirm('Delete this asset? You can undo this action.')) {s.commit(p=>{p.assets=p.assets.filter(a=>a.id!==s.asset!.id);});close();}}}><Trash2 size={15}/> Delete</button>
    </div><button className="primary full" type="submit">Save changes</button>
  </form></Modal>;
  if(dialog==='palette')return <Modal title="Color palette" onClose={close}><div className="dialog-body">
    <label>Built-in palettes<select defaultValue="" onChange={e=>{if(PALETTES[e.target.value])setPalette(PALETTES[e.target.value].join('\n'));}}><option value="">Choose a palette</option>{Object.keys(PALETTES).map(n=><option key={n}>{n}</option>)}</select></label>
    <label>Hex colors<textarea rows={8} value={palette} onChange={e=>setPalette(e.target.value)}/></label>
    <div className="dialog-actions"><button onClick={()=>{if(s.asset)setPalette(summarizeColors(s.asset.frames[s.frameIndex],s.asset.width,s.asset.height).join('\n'));}}>Extract from frame</button>
      <label className="file-button"><Upload size={15}/> Import GPL<input type="file" accept=".gpl,.txt" hidden onChange={async(e:ChangeEvent<HTMLInputElement>)=>{
        const f=e.target.files?.[0];if(!f)return;const text=await f.text();const colors:string[]=[];
        for(const line of text.split(/\r?\n/)){const m=line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)/);if(m&&m.slice(1).every(n=>+n<=255))colors.push('#'+m.slice(1).map(n=>(+n).toString(16).padStart(2,'0')).join(''));}if(colors.length)setPalette(colors.join('\n'));else setError('No RGB colors found.');
      }}/></label></div>
    <label className="check-label"><input type="checkbox" checked={strict} onChange={e=>setStrict(e.target.checked)}/> Enforce palette on generated artwork</label>
    <label className="check-label"><input type="checkbox" checked={remap} onChange={e=>setRemap(e.target.checked)}/> Remap existing project artwork</label>
    {error&&<p className="error">{error}</p>}<button className="primary full" onClick={savePalette}>Save palette</button>
  </div></Modal>;
  if(dialog==='settings')return <Modal title="Project settings" onClose={close}><form className="dialog-body" onSubmit={e=>{
    e.preventDefault();s.commit(p=>{p.name=name.trim();p.rules={lighting:light,style,strictPalette:strict};});
    localStorage.setItem('pixel-theme',theme);document.documentElement.dataset.theme=theme;close();
  }}>
    <label>Project name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label>
    <label>Default style<input value={style} maxLength={80} onChange={e=>setStyle(e.target.value)}/></label>
    <label>Lighting direction<select value={light} onChange={e=>setLight(e.target.value)}>{['Upper left','Upper right','Top','Lower left','Lower right'].map(v=><option key={v}>{v}</option>)}</select></label>
    <label>Theme<select value={theme} onChange={e=>setTheme(e.target.value)}><option value="dark">Dark</option><option value="light">Light</option></select></label>
    <label className="check-label"><input type="checkbox" checked={strict} onChange={e=>setStrict(e.target.checked)}/> Strict palette</label>
    <button className="primary full">Save settings</button>
  </form></Modal>;
  if(dialog==='export')return <Modal title="Export artwork" onClose={close}><div className="dialog-body">
    <label>Format<select value={format} onChange={e=>setFormat(e.target.value)}>
      {[['png','PNG · current frame'],['indexed','Indexed PNG'],['sheet','Sprite sheet'],['frames','Individual frames · ZIP'],['gif','Animated GIF'],['webp','Animated WebP'],['apng','Animated PNG'],['metadata','Game metadata · JSON'],['palette','Palette · GPL'],['project','Native project'],['bundle','Sheet + frames + metadata · ZIP']].map(([v,l])=><option value={v} key={v}>{l}</option>)}
    </select></label>
    <div className="field-pair">{number('Scale',scale,setScale,1,8)}{number('Columns',columns,setColumns,1,128)}</div>
    <div className="field-pair">{number('Spacing',spacing,setSpacing,0,32)}{number('Padding',padding,setPadding,0,32)}</div>
    <div className="field-pair">{number('Extrusion',extrusion,setExtrusion,0,8)}
      <label>Engine<select value={engine} onChange={e=>setEngine(e.target.value)}>{['generic','Godot','Unity','GameMaker','Tiled'].map(v=><option key={v}>{v}</option>)}</select></label></div>
    <div className="field-pair">{number('Anchor X',anchorX,setAnchorX,0,1)}{number('Anchor Y',anchorY,setAnchorY,0,1)}</div>
    <label className="check-label"><input type="checkbox" checked={power} onChange={e=>setPower(e.target.checked)}/> Power-of-two sheet</label>
    {error&&<p className="error">{error}</p>}<button className="primary full" disabled={exporting||!s.asset} onClick={()=>void exportFile()}><Download size={16}/> {exporting?'Exporting…':'Download export'}</button>
  </div></Modal>;
  return null;
}
