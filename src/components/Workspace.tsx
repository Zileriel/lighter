import { useEffect, useState } from 'react';
import { Pencil, Eraser, PaintBucket, Pipette, Slash, Square, Circle, Scan, Move, Undo2, Redo2, Grid3X3, FlipHorizontal2, Minus, Plus, Maximize, Play, Pause, Repeat2, Copy, Trash2, Film, Lock, Unlock, ChevronLeft, ChevronRight, MoreHorizontal, type LucideIcon } from 'lucide-react';
import type { Studio } from '../useStudio';
import { cloneFrame } from '../domain';
import { IconButton } from './UI';
import { Thumbnail, type Tool } from './PixelCanvas';
const tools:{id:Tool;icon:LucideIcon;label:string;key:string}[]=[
  {id:'pencil',icon:Pencil,label:'Pencil',key:'B'},{id:'eraser',icon:Eraser,label:'Eraser',key:'E'},
  {id:'fill',icon:PaintBucket,label:'Fill',key:'F'},{id:'eyedropper',icon:Pipette,label:'Eyedropper',key:'I'},
  {id:'line',icon:Slash,label:'Line',key:'L'},{id:'rect',icon:Square,label:'Rectangle',key:'R'},
  {id:'ellipse',icon:Circle,label:'Ellipse',key:'O'},{id:'select',icon:Scan,label:'Select',key:'M'},
  {id:'move',icon:Move,label:'Move selection',key:'V'},
];
export const toolKeys=Object.fromEntries(tools.map(t=>[t.key.toLowerCase(),t.id])) as Record<string,Tool>;
export function Toolbar({studio:s,tool,setTool,grid,setGrid,symmetry,setSymmetry,brush,setBrush}:{studio:Studio;tool:Tool;setTool:(t:Tool)=>void;grid:boolean;setGrid:(b:boolean)=>void;symmetry:boolean;setSymmetry:(b:boolean)=>void;brush:number;setBrush:(n:number)=>void}) {
  return <div className="editor-toolbar" aria-label="Editing tools">
    <div className="tool-set">{tools.filter(t=>['pencil','eraser','fill','eyedropper','select'].includes(t.id)).map(t=><IconButton key={t.id} icon={t.icon} label={t.label+' ('+t.key+')'} active={tool===t.id} onClick={()=>setTool(t.id)}/>)}</div>
    <details className="tool-menu"><summary className={['line','rect','ellipse','move'].includes(tool)?'tool-active':''}
      title="More tools" aria-label="More tools"><MoreHorizontal size={17}/></summary>
      <div className="tool-popover">{tools.filter(t=>['line','rect','ellipse','move'].includes(t.id)).map(t=><button key={t.id} className={tool===t.id?'chosen-tool':''} onClick={e=>{setTool(t.id);e.currentTarget.closest('details')!.open=false;}}><t.icon size={15}/>{t.label}<kbd>{t.key}</kbd></button>)}</div>
    </details>
    <span className="divider"/>
    <IconButton icon={Undo2} label="Undo (Ctrl+Z)" disabled={!s.canUndo} onClick={()=>s.history('undo')}/>
    <IconButton icon={Redo2} label="Redo (Ctrl+Y)" disabled={!s.canRedo} onClick={()=>s.history('redo')}/>
    <span className="divider"/>
    <IconButton icon={Grid3X3} label="Toggle pixel grid" active={grid} onClick={()=>setGrid(!grid)}/>
    <IconButton icon={FlipHorizontal2} label="Toggle symmetry" active={symmetry} onClick={()=>setSymmetry(!symmetry)}/>
    <select className="brush-select" title="Brush size" aria-label="Brush size" value={brush} onChange={e=>setBrush(+e.target.value)}>
      {[1,2,3,4,8].map(n=><option key={n} value={n}>{n}px</option>)}
    </select>
  </div>;
}
export function Timeline({studio:s,compact=false}:{studio:Studio;compact?:boolean}) {
  const [playing,setPlaying]=useState(false),[loop,setLoop]=useState(true);
  const [drag,setDrag]=useState<number|null>(null);
  const asset=s.asset, count=asset?.frames.length??0;
  useEffect(()=>{
    if(!playing||!asset||!count)return;
    const timer=setTimeout(()=>{
      if(s.frameIndex===count-1&&!loop) {setPlaying(false);return;}
      s.setFrameIndex((s.frameIndex+1)%count);
    },asset.frames[s.frameIndex].duration);
    return ()=>clearTimeout(timer);
  },[playing,loop,s.frameIndex,count,asset,s.setFrameIndex]);
  useEffect(()=>{setPlaying(false);},[asset?.id]);
  const frameAction=(action:'duplicate'|'delete'|'lock'|'left'|'right')=>{
    setPlaying(false);let next=s.frameIndex;
    s.editAsset(a=>{
      const i=s.frameIndex,f=a.frames[i];if(!f)return;
      if(action==='lock')f.locked=!f.locked;
      if(action==='duplicate'&&a.frames.length<128) {a.frames.splice(i+1,0,cloneFrame(f));next=i+1;}
      if(action==='delete'&&a.frames.length>1&&!f.locked) {a.frames.splice(i,1);next=Math.min(i,a.frames.length-1);}
      if(action==='left'&&i>0) {[a.frames[i-1],a.frames[i]]=[a.frames[i],a.frames[i-1]];next=i-1;}
      if(action==='right'&&i<a.frames.length-1) {[a.frames[i+1],a.frames[i]]=[a.frames[i],a.frames[i+1]];next=i+1;}
    });s.setFrameIndex(next);
  };
  if(!asset)return null;
  return <section className="timeline">
    <div className="timeline-heading">
      <div className="heading-with-icon"><Film size={16}/><h2>Animation timeline</h2><span className="count-pill">{count} frames</span></div>
      <div className="play-controls">
        <IconButton icon={playing?Pause:Play} label={playing?'Pause animation':'Play animation'} active={playing} onClick={()=>setPlaying(!playing)}/>
        <IconButton icon={Repeat2} label="Loop playback" active={loop} onClick={()=>setLoop(!loop)}/>
        <span className="divider"/>
        <IconButton icon={Copy} label="Duplicate frame" onClick={()=>frameAction('duplicate')}/>
        <IconButton icon={Trash2} label="Delete frame" disabled={count<2||s.frame?.locked} onClick={()=>frameAction('delete')}/>
      </div>
    </div>
    <div className="frame-strip">
      {asset.frames.map((f,i)=><button key={f.id} draggable onDragStart={()=>setDrag(i)} onDragOver={e=>e.preventDefault()} onDrop={()=>{
        if(drag===null||drag===i)return;
        s.editAsset(a=>{const [m]=a.frames.splice(drag,1);a.frames.splice(i,0,m);});s.setFrameIndex(i);setDrag(null);
      }} className={'frame-card '+(s.frameIndex===i?'selected':'')} onClick={()=>{setPlaying(false);s.setFrameIndex(i);}}>
        <span className="frame-image checker"><Thumbnail asset={asset} frame={i}/></span>
        <span className="frame-label">{String(i+1).padStart(2,'0')}{f.locked&&<Lock size={10}/>}</span>
      </button>)}
      <button className="add-frame" title="Duplicate current frame" aria-label="Add frame" onClick={()=>frameAction('duplicate')}><Plus size={18}/></button>
    </div>
    {!compact&&<div className="timeline-settings">
      <label>Duration <input aria-label="Frame duration in milliseconds" type="number" min={10} max={65535} value={s.frame?.duration??125} onChange={e=>{
        const n=+e.target.value;if(n>=10&&n<=65535)s.editAsset(a=>{a.frames[s.frameIndex].duration=n;});
      }}/> ms</label>
      <div><IconButton icon={ChevronLeft} label="Move frame left" onClick={()=>frameAction('left')}/>
        <IconButton icon={ChevronRight} label="Move frame right" onClick={()=>frameAction('right')}/>
        <IconButton icon={s.frame?.locked?Lock:Unlock} label="Lock frame" onClick={()=>frameAction('lock')}/></div>
    </div>}
  </section>;
}
export function ZoomControls({zoom,setZoom}:{zoom:number|null;setZoom:(n:number|null)=>void}) {
  return <div className="zoom-controls">
    <IconButton icon={Minus} label="Zoom out" onClick={()=>setZoom(Math.max(1,(zoom??8)-1))}/>
    <button className="zoom-value" title="Fit canvas" onClick={()=>setZoom(null)}>{zoom===null?'Fit':zoom*100+'%'}</button>
    <IconButton icon={Plus} label="Zoom in" onClick={()=>setZoom(Math.min(32,(zoom??8)+1))}/>
    <span className="divider"/><IconButton icon={Maximize} label="Fit canvas" onClick={()=>setZoom(null)}/>
  </div>;
}
