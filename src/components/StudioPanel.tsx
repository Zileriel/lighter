import { useState } from 'react';
import { Sparkles, ChevronDown, SlidersHorizontal, Send, WandSparkles, Square, Bot, ArrowUpRight, CircleCheck, LoaderCircle } from 'lucide-react';
import type { Studio } from '../useStudio';
import { DEFAULT_PALETTE, type AssetKind } from '../domain';
import type { GenerationRequest } from '../workflows';
const styles=['Classic RPG','Minimalist','Retro 8-bit','Retro 16-bit','Handheld','JRPG','Dark fantasy','Cozy','Cartoon','Detailed','Painterly','Limited palette','Monochrome','Dithered','Outlined','Outline-free','Custom'];
const perspectives=['Side view','Front view','Rear view','Three-quarter','Top-down','Angled top-down','Isometric','Dimetric','Oblique'];
const directions4=['South','East','North','West'];
const directions8=['South','Southeast','East','Northeast','North','Northwest','West','Southwest'];
export function StudioPanel({studio:s}:{studio:Studio}) {
  const [prompt,setPrompt]=useState(''),[operation,setOperation]=useState<GenerationRequest['operation']>('create');
  const [kind,setKind]=useState<AssetKind>('character'),[width,setWidth]=useState(32),[height,setHeight]=useState(40);
  const [style,setStyle]=useState(s.project.rules.style),[customStyle,setCustomStyle]=useState(''),[perspective,setPerspective]=useState('Side view');
  const [frames,setFrames]=useState(1),[directionCount,setDirectionCount]=useState(1),[fps,setFps]=useState(8);
  const [provider,setProvider]=useState<'local'|'openai'>('local'),[model,setModel]=useState('gpt-4.1');
  const [iterations,setIterations]=useState(1),[maxTokens,setMaxTokens]=useState(6000);
  const [critiqueModel,setCritiqueModel]=useState(''),[timeout,setTimeoutSeconds]=useState(90),[retries,setRetries]=useState(1);
  const [cost,setCost]=useState(''),[inputRate,setInputRate]=useState(''),[outputRate,setOutputRate]=useState('');
  const [settingsOpen,setSettingsOpen]=useState(true),[advanced,setAdvanced]=useState(false);
  const [lockedColors,setLockedColors]=useState('');
  const changeOperation=(op:GenerationRequest['operation'])=>{setOperation(op);setFrames(op==='animate'?6:1);};
  const submit=()=>{
    if(!prompt.trim() || s.busy)return;
    if(operation!=='create'&&!s.asset)return;
    const dimensions=prompt.match(/\b(\d{1,3})\s*[x×]\s*(\d{1,3})\b/i);
    const frameMatch=prompt.match(/\b(\d{1,2})\s*frames?\b/i);
    const dirMatch=prompt.match(/\b([48])\s*directions?\b/i);
    const dirs=dirMatch?+dirMatch[1]:directionCount;
    const req:GenerationRequest={prompt:prompt.trim(),operation,width:operation==='create'&&dimensions?Math.max(1,Math.min(256,+dimensions[1])):operation==='create'?width:s.asset!.width,
      height:operation==='create'&&dimensions?Math.max(1,Math.min(256,+dimensions[2])):operation==='create'?height:s.asset!.height,kind:operation==='create'?kind:s.asset!.kind,
      frames:operation==='edit'?1:frameMatch?Math.max(1,Math.min(16,+frameMatch[1])):frames,directions:dirs===8?directions8:dirs===4?directions4:['South'],
      palette:s.project.palette,strict:s.project.rules.strictPalette,style:style==='Custom'?(customStyle||'Custom'):style,perspective,iterations,provider,model,maxTokens,lighting:s.project.rules.lighting,
      source:operation==='create'?undefined:s.asset,region:operation==='edit'?(s.selection??undefined):undefined,
      frameIndex:operation==='edit'?s.frameIndex:undefined,
      lockedColors:lockedColors.split(/[ ,]+/).filter(c=>/^#[0-9a-f]{6}$/i.test(c)),fps,motion:prompt,
      ...(provider==='openai'?{critiqueModel:critiqueModel||undefined,timeoutSeconds:timeout,retries,
        maxCost:cost?+cost:undefined,inputRate:inputRate?+inputRate:undefined,outputRate:outputRate?+outputRate:undefined}:{})};
    setPrompt('');void s.generate(req);
  };
  const suggestion=(text:string,op:GenerationRequest['operation'])=>{setPrompt(text);changeOperation(op);};
  return <aside className="ai-panel panel">
    <div className="ai-heading">
      <div className="heading-with-icon"><span className="ai-icon"><Sparkles size={17}/></span><h2>AI Studio</h2></div>
      <span className="mode-badge"><span/> {provider==='local'?'Local':'OpenAI'}</span>
    </div>
    <div className="ai-scroll">
      <div className="director-message">
        <div className="director-label"><span className="director-avatar"><Bot size={16}/></span><strong>Art Director</strong></div>
        <p>Describe an asset or refine your selection. I’ll build it on the pixel grid and check the result.</p>
        <div className="suggestions">
          <button onClick={()=>suggestion('Create a red health potion','create')}>Health potion <ArrowUpRight size={12}/></button>
          <button onClick={()=>suggestion('Animate this character with a subtle idle motion','animate')}>Idle animation <ArrowUpRight size={12}/></button>
        </div>
      </div>
      {s.activity.length>0&&<div className="activity-feed" aria-live="polite">
        {s.activity.map((a,i)=><div className="activity-item" key={i}>
          {s.busy&&i===s.activity.length-1?<LoaderCircle size={13} className="spin"/>:<CircleCheck size={13}/>}
          <div><strong>{a.stage}</strong><p>{a.message}</p></div>
        </div>)}
      </div>}
      {!s.activity.length && Boolean(s.project.conversations?.length)&&<div className="conversation-history">
        <strong>Recent requests</strong>
        {s.project.conversations!.slice(-3).reverse().map((c,i)=><button key={c.date+i} onClick={()=>suggestion(c.prompt,c.operation)}>
          <span>{c.prompt}</span><small>{c.operation} · {new Date(c.date).toLocaleDateString()}</small>
        </button>)}
      </div>}
      <div className="settings-section">
        <button className="settings-title" onClick={()=>setSettingsOpen(!settingsOpen)}>
          <span><SlidersHorizontal size={15}/> Generation settings</span><ChevronDown size={15} className={!settingsOpen?'collapsed':''}/>
        </button>
        {settingsOpen&&<div className="settings-fields">
          <div className="segmented" aria-label="Generation operation">
            {(['create','animate','edit'] as const).map(op=><button key={op} className={operation===op?'selected':''} onClick={()=>changeOperation(op)}>{op[0].toUpperCase()+op.slice(1)}</button>)}
          </div>
          {operation!=='create'&&<div className="source-label">Source <strong>{s.asset?.name??'No asset selected'}</strong></div>}
          <label>Asset type
            <select value={operation==='create'?kind:s.asset?.kind??kind} disabled={operation!=='create'} onChange={e=>setKind(e.target.value as AssetKind)}>
              <option value="character">Character</option><option value="sprite">Static sprite</option><option value="tileset">Tileset</option><option value="effect">Visual effect</option>
            </select>
          </label>
          <div className="field-pair">
            <label>Width <div className="number-field"><input type="number" min={1} max={256} value={operation==='create'?width:s.asset?.width??width} disabled={operation!=='create'} onChange={e=>setWidth(Math.max(1,Math.min(256,+e.target.value||1)))}/><span>px</span></div></label>
            <label>Height <div className="number-field"><input type="number" min={1} max={256} value={operation==='create'?height:s.asset?.height??height} disabled={operation!=='create'} onChange={e=>setHeight(Math.max(1,Math.min(256,+e.target.value||1)))}/><span>px</span></div></label>
          </div>
          <label>Art style
            <select value={style} onChange={e=>setStyle(e.target.value)}>{styles.map(v=><option key={v}>{v}</option>)}</select>
          </label>
          {style==='Custom'&&<label>Style description <input maxLength={80} value={customStyle} onChange={e=>setCustomStyle(e.target.value)}/></label>}
          <label>Perspective
            <select value={perspective} onChange={e=>setPerspective(e.target.value)}>{perspectives.map(v=><option key={v}>{v}</option>)}</select>
          </label>
          {operation!=='edit'&&<div className="field-pair">
            <label>Frames <input type="number" min={1} max={16} value={frames} onChange={e=>setFrames(Math.max(1,Math.min(16,+e.target.value||1)))}/></label>
            <label>Directions <select value={directionCount} onChange={e=>setDirectionCount(+e.target.value)}><option value={1}>1</option><option value={4}>4</option><option value={8}>8</option></select></label>
          </div>}
          <button className="advanced-toggle" onClick={()=>setAdvanced(!advanced)}><ChevronDown size={13} className={!advanced?'collapsed':''}/> Provider & limits</button>
          {advanced&&<div className="advanced-fields">
            <label>Provider <select value={provider} onChange={e=>setProvider(e.target.value as 'local'|'openai')}>
              <option value="local">Local artist</option><option value="openai" disabled={!s.providerAvailable}>OpenAI{!s.providerAvailable?' · setup required':''}</option>
            </select></label>
            {provider==='openai'&&<>
              <label>Model <input value={model} onChange={e=>setModel(e.target.value)}/></label>
              <div className="field-pair"><label>Reviews <input type="number" min={0} max={3} value={iterations} onChange={e=>setIterations(Math.max(0,Math.min(3,+e.target.value)))}/></label>
                <label>Token limit <input type="number" min={512} max={16000} value={maxTokens} onChange={e=>setMaxTokens(Math.max(512,Math.min(16000,+e.target.value)))}/></label></div>
              <label>Critique model <input value={critiqueModel} placeholder="Use drawing model" onChange={e=>setCritiqueModel(e.target.value)}/></label>
              <div className="field-pair">
                <label>Timeout (s) <input type="number" min={5} max={300} value={timeout} onChange={e=>setTimeoutSeconds(Math.max(5,Math.min(300,+e.target.value)))}/></label>
                <label>Retries <input type="number" min={0} max={2} value={retries} onChange={e=>setRetries(Math.max(0,Math.min(2,+e.target.value)))}/></label>
              </div>
              <label>Estimated cost limit (USD) <input type="number" min=".01" max="1000" step=".01" value={cost} placeholder="No limit" onChange={e=>setCost(e.target.value)}/></label>
              <div className="field-pair">
                <label>Input $ / 1M tokens <input type="number" min="0" value={inputRate} onChange={e=>setInputRate(e.target.value)}/></label>
                <label>Output $ / 1M tokens <input type="number" min="0" value={outputRate} onChange={e=>setOutputRate(e.target.value)}/></label>
              </div>
            </>}
            <label>Playback FPS <input type="number" min={1} max={60} value={fps} onChange={e=>setFps(Math.max(1,Math.min(60,+e.target.value)))}/></label>
            <label>Locked colors <input value={lockedColors} placeholder="#211c30, #ffffff" onChange={e=>setLockedColors(e.target.value)}/></label>
            <small>Local artist supports knights, potions, crystals and terrain. Set OPENAI_API_KEY to enable OpenAI.</small>
          </div>}
        </div>}
      </div>
    </div>
    <div className="prompt-composer">
      <textarea aria-label="Describe your artwork" value={prompt} onChange={e=>setPrompt(e.target.value)}
        onKeyDown={e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();submit();}}}
        placeholder={operation==='edit'?'Describe a targeted edit…':operation==='animate'?'Describe the motion…':'Describe the artwork you want to create…'}/>
      {s.busy?<button className="primary full" onClick={s.cancel}><Square size={15}/> Stop generation</button>:
        <button className="primary full" disabled={!prompt.trim()} onClick={submit}><WandSparkles size={16}/> {operation==='edit'?'Apply edit':operation==='animate'?'Generate animation':'Generate artwork'} <Send size={14} className="send-icon"/></button>}
      <small>Ctrl + Enter to generate</small>
    </div>
  </aside>;
}
