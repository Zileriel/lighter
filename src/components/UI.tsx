import { useEffect, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { X, type LucideIcon } from 'lucide-react';
export function IconButton({icon:Icon,label,active=false,className='',...props}:ButtonHTMLAttributes<HTMLButtonElement>&{icon:LucideIcon;label:string;active?:boolean}) {
  return <button type="button" className={'icon-button '+(active?'active ':'')+className} title={label} aria-label={label} {...props}><Icon size={17} strokeWidth={1.8}/></button>;
}
export function Modal({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}) {
  useEffect(()=>{
    const handler=(e:KeyboardEvent)=>{if(e.key==='Escape')onClose();};
    window.addEventListener('keydown',handler);return ()=>window.removeEventListener('keydown',handler);
  },[onClose]);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <section className={'modal '+(wide?'wide':'')} role="dialog" aria-modal="true" aria-label={title}>
      <header><h2>{title}</h2><IconButton icon={X} label="Close dialog" onClick={onClose}/></header>{children}
    </section>
  </div>;
}
export function Logo() {
  return <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" width="32" height="32" fill="none">
    <path d="M3 4h12v4h5v5h5v10h-5v5H3V4Z" fill="#B7A2FF"/>
    <path d="M9 10h6v4h5v5h-5v3H9V10Z" fill="#24202F"/>
    <path d="M23 3h5v5h-5zM25 25h4v4h-4z" fill="#D9CEFF"/>
  </svg></span>;
}
