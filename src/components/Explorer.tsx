import { useState } from 'react';
import { X } from 'lucide-react';
import { Box, ChevronDown, Copy, Eye, EyeOff, FolderOpen, Layers, Lock, LockKeyhole, MoreHorizontal, Plus, SlidersHorizontal, Trash2, Unlock, UserRound, Image, Grid2X2, Sparkles, ArrowUp, ArrowDown, Scan, Merge } from 'lucide-react';
import { PALETTES, type Asset, type AssetKind } from '../domain';
import type { Studio } from '../useStudio';
import { Thumbnail } from './PixelCanvas';
import { IconButton } from './UI';
const groups:{kind:AssetKind;label:string;icon:typeof Box}[]=[
  {kind:'character',label:'Characters',icon:UserRound},{kind:'sprite',label:'Sprites',icon:Image},
  {kind:'tileset',label:'Tilesets',icon:Grid2X2},{kind:'effect',label:'Effects',icon:Sparkles},
];
type Props={studio:Studio;color:string;setColor:(c:string)=>void;onNew:()=>void;onPalette:()=>void;onAssetMenu:(a:Asset)=>void;onMask:()=>void;maskMode:boolean;onClose:()=>void};
export function Explorer({studio:s,color,setColor,onNew,onPalette,onAssetMenu,onMask,maskMode,onClose}:Props) {
  const [tab,setTab]=useState<'assets'|'layers'>('assets'),[collapsed,setCollapsed]=useState<string[]>([]);
  const [paletteOpen,setPaletteOpen]=useState(true);
  const [renaming,setRenaming]=useState<string|null>(null),[layerName,setLayerName]=useState('');
  const toggle=(name:string)=>setCollapsed(c=>c.includes(name)?c.filter(x=>x!==name):[...c,name]);
  const layers=s.frame?.layers??[];
  const layerAction=(id:string,action:'visible'|'locked'|'duplicate'|'delete'|'up'|'down'|'merge')=>{
    s.editAsset(a=>{
      const f=a.frames[s.frameIndex],i=f.layers.findIndex(l=>l.id===id);if(i<0)return;
      const l=f.layers[i];
      if(action==='visible'||action==='locked')l[action]=!l[action];
      else if(action==='delete'&&f.layers.length>1&&!l.locked)f.layers.splice(i,1);
      else if(action==='duplicate'&&f.layers.length<16)f.layers.splice(i+1,0,{...structuredClone(l),id:crypto.randomUUID(),name:l.name+' copy'});
      else if(action==='up'&&i< f.layers.length-1)[f.layers[i],f.layers[i+1]]=[f.layers[i+1],f.layers[i]];
      else if(action==='down'&&i>0)[f.layers[i],f.layers[i-1]]=[f.layers[i-1],f.layers[i]];
      else if(action==='merge'&&i>0&&!l.locked&&!f.layers[i-1].locked) {
        const below=f.layers[i-1];
        if(l.visible)l.pixels.forEach((v,n)=>{if(v&&(!l.mask||l.mask[n]))below.pixels[n]=v;});
        f.layers.splice(i,1);
      }
    });
  };
  return <aside className="explorer panel">
    <div className="panel-heading"><div className="heading-with-icon"><FolderOpen size={17}/><h2>Project explorer</h2></div>
      <IconButton icon={Plus} label={tab==='assets'?'New asset':'Add layer'} onClick={()=>{
        if(tab==='assets')onNew();else s.editAsset(a=>{const f=a.frames[s.frameIndex];if(f.layers.length<16)f.layers.push({id:crypto.randomUUID(),name:'Layer '+(f.layers.length+1),visible:true,locked:false,pixels:Array(a.width*a.height).fill(0)});});
      }}/><IconButton className="mobile-close" icon={X} label="Close project explorer" onClick={onClose}/></div>
    <div className="explorer-tabs">
      <button className={tab==='assets'?'selected':''} onClick={()=>setTab('assets')}><Box size={14}/> Assets</button>
      <button className={tab==='layers'?'selected':''} onClick={()=>setTab('layers')}><Layers size={14}/> Layers</button>
    </div>
    <div className="explorer-scroll">
      {tab==='assets' ? groups.map(({kind,label,icon:Icon})=>{
        const assets=s.project.assets.filter(a=>a.kind===kind);if(!assets.length)return null;
        return <section className="asset-group" key={kind}>
          <button className="group-heading" onClick={()=>toggle(kind)}><ChevronDown size={14} className={collapsed.includes(kind)?'collapsed':''}/><Icon size={14}/><span>{label}</span><small>{assets.length}</small></button>
          {!collapsed.includes(kind)&&assets.map(a=><div className={'asset-row '+(s.asset?.id===a.id?'selected':'')} key={a.id}>
            <button className="asset-select" onClick={()=>s.selectAsset(a)}>
              <span className="asset-thumb checker"><Thumbnail asset={a}/></span>
              <span className="asset-name"><strong>{a.name}</strong><small>{a.width} × {a.height} px</small></span>
            </button>
            <button className="asset-more" aria-label={'Options for '+a.name} title="Asset options" onClick={()=>onAssetMenu(a)}><MoreHorizontal size={15}/></button>
          </div>)}
        </section>;
      }) : <section className="layer-list">
        {[...layers].reverse().map(l=><div key={l.id} className={'layer-row '+(s.layer?.id===l.id?'selected':'')}>
          {renaming===l.id?<input autoFocus className="layer-rename" value={layerName} maxLength={100} onChange={e=>setLayerName(e.target.value)}
            onBlur={()=>{if(layerName.trim())s.editAsset(a=>{const target=a.frames[s.frameIndex].layers.find(x=>x.id===l.id);if(target&&!target.locked)target.name=layerName.trim();});setRenaming(null);}}
            onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();if(e.key==='Escape'){setRenaming(null);}}}/>:
            <button className="layer-name" title="Double-click to rename" onClick={()=>s.setLayerId(l.id)} onDoubleClick={()=>{setRenaming(l.id);setLayerName(l.name);}}><Layers size={15}/>{l.name}</button>}
          <IconButton icon={l.visible?Eye:EyeOff} label="Toggle visibility" onClick={()=>layerAction(l.id,'visible')}/>
          <IconButton icon={l.locked?Lock:Unlock} label="Toggle layer lock" onClick={()=>layerAction(l.id,'locked')}/>
        </div>)}
        {s.layer&&<div className="layer-actions">
          <IconButton icon={ArrowUp} label="Move layer up" onClick={()=>layerAction(s.layer!.id,'up')}/>
          <IconButton icon={ArrowDown} label="Move layer down" onClick={()=>layerAction(s.layer!.id,'down')}/>
          <IconButton icon={Copy} label="Duplicate layer" onClick={()=>layerAction(s.layer!.id,'duplicate')}/>
          <IconButton icon={Merge} label="Merge layer down" onClick={()=>layerAction(s.layer!.id,'merge')}/>
          <IconButton icon={Scan} label="Edit layer mask" active={maskMode} onClick={onMask}/>
          <IconButton icon={Trash2} label="Delete layer" onClick={()=>layerAction(s.layer!.id,'delete')}/>
        </div>}
      </section>}
    </div>
    <section className="palette-panel">
      <button className="palette-heading" onClick={()=>setPaletteOpen(!paletteOpen)}><ChevronDown size={15} className={!paletteOpen?'collapsed':''}/><strong>Color palette</strong><small>{s.project.palette.length}</small></button>
      {paletteOpen&&<>
        <div className="swatch-grid">{s.project.palette.map((c,i)=><button key={c+i} title={c} aria-label={'Select color '+c} className={color===c?'chosen':''} style={{background:c}} onClick={()=>setColor(c)}/>)}</div>
        <div className="palette-footer"><span className="current-color" style={{background:color}}/><span>{color.toUpperCase()}</span>
          <IconButton icon={SlidersHorizontal} label="Edit palette" onClick={onPalette}/></div>
        <div className="palette-lock"><LockKeyhole size={13}/>{s.project.rules.strictPalette?'Strict palette enabled':'Flexible palette'}</div>
      </>}
    </section>
  </aside>;
}
export function paletteNames() {return Object.keys(PALETTES);}
