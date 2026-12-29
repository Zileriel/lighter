import { useState } from 'react';
import { Upload } from 'lucide-react';
import type { Asset, AssetKind } from '../domain';
import type { Studio } from '../useStudio';
import { Modal } from './UI';
import { enforcePalette } from '../workflows';
export function ImportImage({file,studio:s,close}:{file:File;studio:Studio;close:()=>void}) {
  const [name,setName]=useState(file.name.replace(/\.[^.]+$/,'').slice(0,100));
  const [columns,setColumns]=useState(1),[rows,setRows]=useState(1),[duration,setDuration]=useState(125);
  const [kind,setKind]=useState<AssetKind>('sprite'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const [mapPalette,setMapPalette]=useState(s.project.rules.strictPalette);
  const submit=async()=>{
    if(file.size>16000000){setError('Image exceeds the 16 MB limit.');return;}
    setBusy(true);setError('');
    try {
      const bytes=new Uint8Array(await file.arrayBuffer());let binary='';
      for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
      const res=await fetch('/api/import-image',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,data:btoa(binary),columns,rows,duration,kind})});
      const body=await res.json();if(!res.ok)throw new Error(body.error??'Import failed.');
      const asset=body as Asset;if(mapPalette)enforcePalette(asset,s.project.palette);
      s.commit(p=>p.assets.push(asset));s.selectAsset(asset);s.setNotice('Image imported.');close();
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  };
  const number=(label:string,value:number,set:(n:number)=>void,max:number)=><label>{label}<input type="number" min={1} max={max} value={value}
    onChange={e=>set(Math.max(1,Math.min(max,+e.target.value||1)))}/></label>;
  return <Modal title="Import artwork" onClose={close}><form className="dialog-body" onSubmit={e=>{e.preventDefault();void submit();}}>
    <label>Name<input required value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
    <label>Asset type<select value={kind} onChange={e=>setKind(e.target.value as AssetKind)}>{['sprite','character','tileset','effect'].map(k=><option key={k}>{k}</option>)}</select></label>
    <p className="muted">Animated GIF and WebP frames are read automatically. Set the grid for a PNG sprite sheet.</p>
    <div className="field-pair">{number('Columns',columns,setColumns,128)}{number('Rows',rows,setRows,128)}</div>
    {number('Frame duration (ms)',duration,setDuration,65535)}
    <label className="check-label"><input type="checkbox" checked={mapPalette} onChange={e=>setMapPalette(e.target.checked)}/> Map colors to project palette</label>
    {error&&<p className="error">{error}</p>}
    <button className="primary full" disabled={busy}><Upload size={15}/> {busy?'Importing…':'Import artwork'}</button>
  </form></Modal>;
}
