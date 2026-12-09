'use client';

import { useEffect, useLayoutEffect, useState } from 'react';
import { Icon } from './icon';
import { createPortal } from 'react-dom';

function toastAnchor(){
  const visibleAnchor=(selector:string)=>Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(node=>node.getClientRects().length>0).at(-1);
  return typeof document === 'undefined' ? null : visibleAnchor('dialog[open] .wb-sheet-toast-anchor') ?? visibleAnchor('[id="wb-toast-anchor"]')??null;
}
export function Toast({ message, onDismiss, duration=2800 }: { message: string; onDismiss: () => void; duration?:number }) {
  const [anchor,setAnchor]=useState(toastAnchor);
  useLayoutEffect(()=>{const update=()=>setAnchor(toastAnchor());document.addEventListener('noted-sheet-change',update);return()=>document.removeEventListener('noted-sheet-change',update);},[]);
  useEffect(() => {
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [message, onDismiss,duration]);
  return anchor ? createPortal(<div className="wb-toast">
    <Icon name="check" size={16}/>
    {message}
  </div>, anchor) : null;
}
