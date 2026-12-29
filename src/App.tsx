import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronDown, Download, Settings2, FolderOpen, Check, CloudCheck, PanelsTopLeft, Film, Grid2X2, UserRound, PanelLeftClose, PanelRightClose, PanelLeftOpen, PanelRightOpen, X, Image as ImageIcon, SquareDashedMousePointer, Copy, ClipboardPaste, FlipHorizontal2, FlipVertical2, RotateCw, Scissors, ShieldCheck } from 'lucide-react';
import { useStudio, api } from './useStudio';
import { colorNumber, makeFrame, uid, type Asset, type AssetKind, type Project } from './domain';
import { Raster, transformRegion, type Region } from './engine';
import { PixelCanvas, type Tool } from './components/PixelCanvas';
import { Explorer } from './components/Explorer';
import { Toolbar, Timeline, ZoomControls, toolKeys } from './components/Workspace';
import { StudioPanel } from './components/StudioPanel';
import { Dialogs, type Dialog } from './components/Dialogs';
import { IconButton, Logo } from './components/UI';

type Workspace='Sprite editor'|'Animation'|'Tileset'|'Character';
const spaces=[{name:'Sprite editor',icon:PanelsTopLeft},{name:'Animation',icon:Film},{name:'Tileset',icon:Grid2X2},{name:'Character',icon:UserRound}] as const;
export function App() {
  const s=useStudio(),[dialog,setDialog]=useState<Dialog>(null),[workspace,setWorkspace]=useState<Workspace>('Sprite editor');
  const [tool,setTool]=useState<Tool>('pencil'),[color,setColor]=useState('#e6ac58');
  const [grid,setGrid]=useState(false),[symmetry,setSymmetry]=useState(false),[brush,setBrush]=useState(1);
  const [onion,setOnion]=useState(false),[perfect,setPerfect]=useState(false),[zoom,setZoom]=useState<number|null>(null);
  const [cursor,setCursor]=useState<{x:number;y:number}|null>(null);
  const [leftOpen,setLeftOpen]=useState(true),[rightOpen,setRightOpen]=useState(true);
  const [leftWidth,setLeftWidth]=useState(238),[rightWidth,setRightWidth]=useState(320);
  const [menu,setMenu]=useState<{x:number;y:number}|null>(null);
  const [tilePreview,setTilePreview]=useState(false);
  const file=useRef<HTMLInputElement>(null),clipboard=useRef<{pixels:number[];w:number;h:number}|null>(null);
  useEffect(()=>{document.documentElement.dataset.theme=localStorage.getItem('pixel-theme')??'dark';},[]);
  const chooseWorkspace=(space:Workspace)=>{
    setWorkspace(space);setTilePreview(space==='Tileset');setZoom(null);
    if(space==='Tileset'||space==='Character') {
      const kind=space==='Tileset'?'tileset':'character';
      if(s.asset?.kind!==kind) {const a=s.project.assets.find(a=>a.kind===kind);if(a)s.selectAsset(a);}
    }
  };
  const commitPixels=(pixels:number[])=>{
    if(!s.asset||!s.frame||!s.layer||s.frame.locked||s.layer.locked)return;
    const layerId=s.layer.id;
    s.editAsset(a=>{const f=a.frames[s.frameIndex],l=f.layers.find(l=>l.id===layerId);if(l)l.pixels=pixels;});
  };
  const regionAction=(action:'copy'|'cut'|'paste'|'flipX'|'flipY'|'rotate')=>{
    if(!s.asset||!s.layer||s.layer.locked||s.frame?.locked)return;
    const {width:w,height:h}=s.asset, pixels=[...s.layer.pixels],r=new Raster(w,h,pixels);
    const region=s.selection??{x:0,y:0,w,h};
    if(action==='copy'||action==='cut') {
      const data:number[]=[];for(let y=0;y<region.h;y++)for(let x=0;x<region.w;x++)data.push(r.get(region.x+x,region.y+y));
      clipboard.current={pixels:data,w:region.w,h:region.h};
      if(action==='cut'){r.rect(region.x,region.y,region.w,region.h,0);commitPixels(pixels);}
    } else if(action==='paste') {
      const clip=clipboard.current;if(!clip){s.setNotice('The pixel clipboard is empty.');return;}
      const x=s.selection?.x??0,y=s.selection?.y??0;
      clip.pixels.forEach((v,i)=>r.set(x+i%clip.w,y+Math.floor(i/clip.w),v));commitPixels(pixels);
      s.setSelection({x,y,w:Math.min(clip.w,w-x),h:Math.min(clip.h,h-y)});
    } else {transformRegion(r,region,0,0,action);commitPixels(pixels);}
    setMenu(null);
  };
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{
      if(e.key==='Escape'){setMenu(null);s.setSelection(null);return;}
      if(dialog||['INPUT','TEXTAREA','SELECT'].includes((e.target as HTMLElement)?.tagName))return;
      const key=e.key.toLowerCase();
      if(e.ctrlKey||e.metaKey) {
        if(key==='z'||key==='y'){e.preventDefault();s.history(key==='y'||e.shiftKey?'redo':'undo');}
        else if(['c','x','v'].includes(key)){e.preventDefault();regionAction(key==='c'?'copy':key==='x'?'cut':'paste');}
        else if(key==='s'){e.preventDefault();void api.put(s.ref.current).then(()=>s.setNotice('Project saved locally.')).catch(()=>s.setNotice('Could not save project.'));}
        return;
      }
      if(toolKeys[key])setTool(toolKeys[key]);
      if(key==='g')setGrid(v=>!v);
      if(key==='delete'&&s.selection&&s.layer) {
        const p=[...s.layer.pixels],r=new Raster(s.asset!.width,s.asset!.height,p),q=s.selection;r.rect(q.x,q.y,q.w,q.h,0);commitPixels(p);
      }
    };
    window.addEventListener('keydown',handler);return ()=>window.removeEventListener('keydown',handler);
  });
  const resize=(side:'left'|'right',e:ReactPointerEvent<HTMLDivElement>)=>{
    e.preventDefault();const start=e.clientX,initial=side==='left'?leftWidth:rightWidth;
    const move=(ev:PointerEvent)=>{const n=initial+(ev.clientX-start)*(side==='left'?1:-1);if(side==='left')setLeftWidth(Math.max(190,Math.min(360,n)));else setRightWidth(Math.max(260,Math.min(440,n)));};
    const up=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);
  };
  const importFile=async(e:ChangeEvent<HTMLInputElement>)=>{
    const f=e.target.files?.[0];e.target.value='';if(!f)return;
    try {
      if(f.name.toLowerCase().endsWith('.json')) {
        const p=JSON.parse(await f.text()) as Project;
        if(!p.id)throw new Error('Invalid project file.');
        p.id=uid();p.updated=new Date().toISOString();await api.put(p);s.install(p);setDialog(null);s.setNotice('Project imported.');return;
      }
      const bitmap=await createImageBitmap(f);
      if(bitmap.width>256||bitmap.height>256)throw new Error('Images must be at most 256 × 256 pixels. Import a smaller sprite.');
      const c=document.createElement('canvas');c.width=bitmap.width;c.height=bitmap.height;
      const ctx=c.getContext('2d')!;ctx.drawImage(bitmap,0,0);const bytes=ctx.getImageData(0,0,c.width,c.height).data;
      const frame=makeFrame(c.width,c.height);
      for(let i=0;i<frame.layers[0].pixels.length;i++)frame.layers[0].pixels[i]=bytes[i*4+3]<128?0:((bytes[i*4]<<24)|(bytes[i*4+1]<<16)|(bytes[i*4+2]<<8)|255)>>>0;
      const name=f.name.replace(/\.[^.]+$/,'').slice(0,100)||'Imported sprite';
      const asset:Asset={id:uid(),name,kind:'sprite',width:c.width,height:c.height,frames:[frame],style:s.project.rules.style,perspective:'Side view',tags:[],revisions:[],
        identity:{id:uid(),description:name,palette:[...s.project.palette],proportions:'',features:[],lighting:s.project.rules.lighting,approved:false}};
      s.commit(p=>p.assets.push(asset));s.selectAsset(asset);setDialog(null);s.setNotice('Sprite imported.');bitmap.close();
    } catch(err){s.setNotice((err as Error).message);}
  };
  const onProject=(p:Project)=>{s.install(p);setWorkspace('Sprite editor');setTilePreview(false);};
  const asset=s.asset;
  return <div className="app-shell">
    <header className="topbar">
      <div className="brand"><Logo/><strong>Pixel Atelier</strong></div>
      <span className="top-divider"/>
      <button className="project-switch" onClick={()=>setDialog('projects')}><FolderOpen size={16}/><span>{s.project.name}</span><ChevronDown size={15}/></button>
      <div className="top-spacer"/>
      <div className="save-indicator"><CloudCheck size={16}/><span>{s.saveStatus}</span></div>
      <button className="export-button" disabled={!asset} onClick={()=>setDialog('export')}><Download size={16}/> Export</button>
      <IconButton icon={Settings2} label="Project settings" onClick={()=>setDialog('settings')}/>
    </header>
    <main className="studio-layout" style={{gridTemplateColumns:(leftOpen?leftWidth+'px 4px ':'')+'minmax(0, 1fr) '+(rightOpen?'4px '+rightWidth+'px':'')}}>
      {leftOpen&&<><Explorer studio={s} color={color} setColor={setColor} onNew={()=>setDialog('newAsset')} onPalette={()=>setDialog('palette')} onAssetMenu={a=>{s.selectAsset(a);setDialog('asset');}}/>
        <div className="resize-handle" onPointerDown={e=>resize('left',e)}/></>}
      <section className="workspace">
        <nav className="workspace-tabs" aria-label="Workspaces">
          {!leftOpen&&<IconButton icon={PanelLeftOpen} label="Show project explorer" onClick={()=>setLeftOpen(true)}/>}
          {spaces.map(({name,icon:Icon})=><button key={name} className={workspace===name?'selected':''} onClick={()=>chooseWorkspace(name)}><Icon size={15}/><span>{name}</span></button>)}
          <div className="tab-spacer"/>
          {rightOpen?<IconButton icon={PanelRightClose} label="Hide AI Studio" onClick={()=>setRightOpen(false)}/>:<IconButton icon={PanelRightOpen} label="Show AI Studio" onClick={()=>setRightOpen(true)}/>}
        </nav>
        {asset?<><div className="asset-titlebar">
          <div><div className="asset-title-line"><h1>{asset.name}</h1><span className="kind-pill">{asset.kind==='character'?'Character':asset.kind==='tileset'?'Tileset':asset.kind==='effect'?'Effect':'Sprite'}</span></div>
            <p>{asset.width} × {asset.height} px <span>·</span> {asset.perspective}</p></div>
          <div className="title-actions">{leftOpen&&<IconButton icon={PanelLeftClose} label="Hide project explorer" onClick={()=>setLeftOpen(false)}/>}
            <IconButton icon={Settings2} label="Asset properties" onClick={()=>setDialog('asset')}/></div>
        </div>
        <Toolbar studio={s} tool={tool} setTool={setTool} grid={grid} setGrid={setGrid} symmetry={symmetry} setSymmetry={setSymmetry} brush={brush} setBrush={setBrush}/>
        {(workspace==='Animation'||workspace==='Tileset'||workspace==='Character')&&<div className="context-bar">
          {workspace==='Animation'?<>
            <label><input type="checkbox" checked={onion} onChange={e=>setOnion(e.target.checked)}/> Onion skin</label>
            <label>Direction <select value={s.frame?.direction??'South'} onChange={e=>{const i=asset.frames.findIndex(f=>f.direction===e.target.value);if(i>=0)s.setFrameIndex(i);}}>
              {[...new Set(asset.frames.map(f=>f.direction))].map(d=><option key={d}>{d}</option>)}</select></label>
          </>:workspace==='Tileset'?<>
            <label><input type="checkbox" checked={tilePreview} onChange={e=>setTilePreview(e.target.checked)}/> Tilemap preview</label>
            <span>Tile size {asset.tileSize??asset.width} px</span>
          </>:<span><ShieldCheck size={14}/> {asset.identity.approved?'Approved identity':'Character identity'} · {asset.identity.lighting}</span>}
        </div>}
        <div className="stage-wrap" onContextMenu={e=>{e.preventDefault();setMenu({x:e.clientX,y:e.clientY});}}>
          <div className="stage-label"><span className="stage-dot"/> Canvas</div>
          <PixelCanvas asset={asset} frameIndex={s.frameIndex} layerId={s.layer?.id??''} tool={tool} color={color} grid={grid}
            zoom={zoom} symmetry={symmetry} brush={brush} pixelPerfect={perfect} onion={onion} selection={s.selection}
            onSelection={s.setSelection} onColor={setColor} onCommit={commitPixels} onCursor={setCursor} tilePreview={workspace==='Tileset'&&tilePreview}/>
          <div className="stage-zoom"><ZoomControls zoom={zoom} setZoom={setZoom}/></div>
        </div>
        <Timeline studio={s} compact={workspace==='Sprite editor'}/></>:<div className="empty-workspace"><ImageIcon size={32}/><h1>Your project is empty</h1>
          <p>Create an asset or import a sprite to start editing.</p><div><button className="primary" onClick={()=>setDialog('newAsset')}>New asset</button><button onClick={()=>file.current?.click()}>Import file</button></div></div>}
      </section>
      {rightOpen&&<><div className="resize-handle" onPointerDown={e=>resize('right',e)}/><StudioPanel studio={s}/></>}
    </main>
    <footer className="statusbar">
      <span><span className="status-dot"/> Local workspace</span><span className="status-separator"/>
      <span>{asset?asset.width+' × '+asset.height+' px':'No canvas'}</span><span className="status-separator"/>
      <span>{cursor?'X '+cursor.x+'  Y '+cursor.y:'X —  Y —'}</span>
      <div className="status-spacer"/><label><input type="checkbox" checked={perfect} onChange={e=>setPerfect(e.target.checked)}/> Pixel-perfect</label>
      <button onClick={()=>setDialog('palette')}><Check size={13}/> {s.project.rules.strictPalette?'Palette locked':'Palette flexible'}</button>
    </footer>
    <input ref={file} type="file" hidden accept=".json,.png,.gif,.webp,.jpg,.jpeg" onChange={e=>void importFile(e)}/>
    {dialog&&<Dialogs key={dialog} dialog={dialog} studio={s} close={()=>setDialog(null)} open={setDialog} onImport={()=>file.current?.click()} onProject={onProject}/>}
    {menu&&<><div className="menu-dismiss" onClick={()=>setMenu(null)}/><div className="context-menu" style={{left:Math.min(menu.x,window.innerWidth-190),top:Math.min(menu.y,window.innerHeight-225)}}>
      {([['copy','Copy',Copy],['cut','Cut',Scissors],['paste','Paste',ClipboardPaste],['flipX','Flip horizontal',FlipHorizontal2],['flipY','Flip vertical',FlipVertical2],['rotate','Rotate 90°',RotateCw]] as const).map(([id,label,Icon])=>
        <button key={id} onClick={()=>regionAction(id)}><Icon size={15}/>{label}</button>)}
      <button onClick={()=>{setTool('select');setMenu(null);}}><SquareDashedMousePointer size={15}/> Select region</button>
    </div></>}
    {s.notice&&<div className="toast" role="status">{s.notice}<IconButton icon={X} label="Dismiss notice" onClick={()=>s.setNotice('')}/></div>}
  </div>;
}
