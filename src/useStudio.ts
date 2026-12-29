import { useCallback, useEffect, useRef, useState } from 'react';
import { sampleProject } from './art';
import { uid, type Asset, type Project } from './domain';
import type { Activity, GenerationRequest, GenerationResult } from './workflows';
import type { Region } from './engine';
export type ProjectSummary={id:string;name:string;updated:string;assets:number};
async function json<T>(url:string,options?:RequestInit):Promise<T> {
  const res=await fetch(url,options);
  if(!res.ok) {const body=await res.json().catch(()=>({error:res.statusText}));throw new Error(body.error??'Request failed.');}
  return res.json() as Promise<T>;
}
export const api={json,put:(p:Project)=>json('/api/projects/'+p.id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(p)})};
function recovery(mode:'read'|'write',project?:Project):Promise<Project|undefined> {
  return new Promise(resolve=>{
    const request=indexedDB.open('pixel-atelier',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('recovery');
    request.onerror=()=>resolve(undefined);
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('recovery',mode==='read'?'readonly':'readwrite'),store=tx.objectStore('recovery');
      const op=mode==='read'?store.get('latest'):store.put(project,'latest');
      op.onsuccess=()=>{if(mode==='read')resolve(op.result as Project|undefined);};
      tx.oncomplete=()=>{db.close();resolve(undefined);};tx.onerror=()=>{db.close();resolve(undefined);};
    };
  });
}
export function useStudio() {
  const [project,setProject]=useState<Project>(sampleProject),ref=useRef(project);
  const [assetId,setAssetId]=useState<string|undefined>(project.assets[0]?.id),[frameIndex,setFrameIndex]=useState(0);
  const [layerId,setLayerId]=useState<string|undefined>(project.assets[0]?.frames[0].layers[0].id);
  const [loaded,setLoaded]=useState(false),[saveStatus,setSaveStatus]=useState('Loading');
  const loadedRef=useRef(false);
  const [providerAvailable,setProviderAvailable]=useState(false),[notice,setNotice]=useState('');
  const [activity,setActivity]=useState<Activity[]>([]),[busy,setBusy]=useState(false);
  const [selection,setSelection]=useState<Region|null>(null);
  const undo=useRef<Project[]>([]),redo=useRef<Project[]>([]),[historyVersion,setHistoryVersion]=useState(0);
  const controller=useRef<AbortController|null>(null);
  const install=useCallback((p:Project,savePrevious=true)=>{
    if(loadedRef.current && savePrevious && ref.current.id!==p.id)void api.put(ref.current).catch(()=>{});
    ref.current=p;setProject(p);setAssetId(p.assets[0]?.id);setFrameIndex(0);setLayerId(p.assets[0]?.frames[0].layers[0].id);
    setSelection(null);undo.current=[];redo.current=[];setHistoryVersion(v=>v+1);
  },[]);
  useEffect(()=>{
    let active=true;
    (async()=>{
      let p:Project|undefined;
      try {
        const status=await json<{provider:boolean}>('/api/status');if(active)setProviderAvailable(status.provider);
        const last=localStorage.getItem('pixel-last-project');
        if(last) p=await json<Project>('/api/projects/'+last).catch(()=>undefined);
      } catch { /* IndexedDB can recover the last local snapshot. */ }
      const backup=await recovery('read');
      if(backup && (!p || (backup.id===p.id && backup.updated>p.updated)))p=backup;
      if(active) {if(p)install(p);loadedRef.current=true;setLoaded(true);}
    })();
    return ()=>{active=false;};
  },[install]);
  useEffect(()=>{
    if(!loaded)return;
    setSaveStatus('Saving');
    void recovery('write',project);
    localStorage.setItem('pixel-last-project',project.id);
    const timer=setTimeout(async()=>{
      const current=project;
      try {await api.put(current);if(ref.current===current)setSaveStatus('Saved locally');}
      catch {if(ref.current===current)setSaveStatus('Recovery saved');}
    },500);
    return ()=>clearTimeout(timer);
  },[project,loaded]);
  useEffect(()=>{
    const warn=(e:BeforeUnloadEvent)=>{if(saveStatus==='Saving'||busy){e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',warn);return ()=>window.removeEventListener('beforeunload',warn);
  },[saveStatus,busy]);
  useEffect(()=>{if(!notice)return;const t=setTimeout(()=>setNotice(''),4500);return ()=>clearTimeout(t);},[notice]);
  const commit=useCallback((edit:(p:Project)=>void,target?:{assetId:string;frameIndex?:number})=>{
    const previous=ref.current;
    const next=target?{...previous,assets:previous.assets.map(a=>{
      if(a.id!==target.assetId)return a;
      if(target.frameIndex===undefined)return structuredClone(a);
      return {...a,frames:a.frames.map((f,i)=>i===target.frameIndex?structuredClone(f):f)};
    })}:structuredClone(previous);
    edit(next);next.updated=new Date().toISOString();
    undo.current.push(previous);if(undo.current.length>30)undo.current.shift();redo.current=[];
    ref.current=next;setProject(next);setHistoryVersion(v=>v+1);
  },[]);
  const history=useCallback((direction:'undo'|'redo')=>{
    const from=direction==='undo'?undo:redo,to=direction==='undo'?redo:undo;
    const next=from.current.pop();if(!next)return;
    to.current.push(ref.current);const updated={...next,updated:new Date().toISOString()};
    ref.current=updated;setProject(updated);setHistoryVersion(v=>v+1);setSelection(null);
  },[]);
  const asset=project.assets.find(a=>a.id===assetId)??project.assets[0];
  const safeFrame=Math.min(frameIndex,Math.max(0,(asset?.frames.length??1)-1));
  const frame=asset?.frames[safeFrame];
  const layer=frame?.layers.find(l=>l.id===layerId)??frame?.layers[frame.layers.length-1];
  const selectAsset=(a:Asset|undefined)=>{setAssetId(a?.id);setFrameIndex(0);setLayerId(a?.frames[0].layers[0].id);setSelection(null);};
  const editAsset=(edit:(a:Asset)=>void,id=asset?.id)=>commit(p=>{const a=p.assets.find(a=>a.id===id);if(a)edit(a);},id?{assetId:id}:undefined);
  const editFrame=(edit:(f:NonNullable<typeof frame>)=>void)=>{
    if(!asset||!frame)return;
    commit(p=>{const f=p.assets.find(a=>a.id===asset.id)?.frames[safeFrame];if(f)edit(f);},{assetId:asset.id,frameIndex:safeFrame});
  };
  const cancel=()=>{controller.current?.abort();controller.current=null;setBusy(false);setActivity(a=>[...a,{stage:'Cancelled',message:'Generation stopped.'}]);};
  const generate=async(req:GenerationRequest)=>{
    if(controller.current)return;
    const control=new AbortController();controller.current=control;setBusy(true);setActivity([{stage:'Request',message:req.prompt}]);
    const start=ref.current,sourceId=req.source?.id;
    try {
      const res=await fetch('/api/agent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req),signal:control.signal});
      if(!res.ok) {const b=await res.json();throw new Error(b.error??'Generation failed.');}
      const reader=res.body!.getReader(),decoder=new TextDecoder();let buffer='',result:GenerationResult|undefined;
      while(true) {
        const chunk=await reader.read();if(chunk.done)break;
        buffer+=decoder.decode(chunk.value,{stream:true});
        const lines=buffer.split('\n');buffer=lines.pop()??'';
        for(const line of lines) if(line) {
          const event=JSON.parse(line);
          if(event.type==='activity')setActivity(a=>[...a,{stage:event.stage,message:event.message}]);
          else if(event.type==='error')throw new Error(event.error);
          else if(event.type==='result')result=event.result;
        }
      }
      if(!result)throw new Error('Generation ended without a result.');
      if(ref.current!==start)throw new Error('The project changed during generation. Run the request again to apply it safely.');
      const generated=result.asset;
      generated.revisions=[...generated.revisions,{date:new Date().toISOString(),label:req.prompt.slice(0,200)}].slice(-200);
      commit(p=>{
        if(req.operation==='edit' && sourceId) {const i=p.assets.findIndex(a=>a.id===sourceId);if(i>=0)p.assets[i]=generated;}
        else {if(req.operation==='animate') {generated.id=uid();generated.name=(generated.name+' animation').slice(0,100);}p.assets.push(generated);}
        p.conversations=[...(p.conversations??[]),{date:new Date().toISOString(),prompt:req.prompt,operation:req.operation,
          assetId:generated.id,notes:result!.notes.map(n=>n.slice(0,500)).slice(0,50),...(result!.usage?{usage:result!.usage}:{})}].slice(-200);
      });
      selectAsset(generated);
      setActivity(a=>[...a,{stage:'Complete',message:(result!.notes.join(' ')||'Artwork is ready.')+
        (result!.usage?' · '+result!.usage.input+' input / '+result!.usage.output+' output tokens':'')+
        (result!.usage?.cost!==undefined?' · estimated $'+result!.usage.cost.toFixed(4):'')}]);
      setNotice('Artwork added to the project.');
    } catch(e) {if(!control.signal.aborted){const message=e instanceof Error?e.message:'Generation failed.';setActivity(a=>[...a,{stage:'Error',message}]);setNotice(message);}}
    finally {if(controller.current===control){controller.current=null;setBusy(false);}}
  };
  return {project,ref,asset,frame,layer,frameIndex:safeFrame,setFrameIndex,setLayerId,selectAsset,selection,setSelection,
    loaded,saveStatus,providerAvailable,notice,setNotice,activity,busy,generate,cancel,commit,editAsset,editFrame,history,
    canUndo:historyVersion>=0&&undo.current.length>0,canRedo:historyVersion>=0&&redo.current.length>0,install};
}
export type Studio=ReturnType<typeof useStudio>;
