'use client';
import {useEffect} from 'react';
/** Synchronous modality for shared controls, without changing text-editor focus. */
export function ControlModality(){
 useEffect(()=>{const root=document.documentElement;
  const pointer=()=>{root.dataset.wbInputMode='pointer';};
  const keyboard=(event:KeyboardEvent)=>{if(!['Shift','Control','Alt','Meta'].includes(event.key))root.dataset.wbInputMode='keyboard';};
  document.addEventListener('pointerdown',pointer,true);document.addEventListener('keydown',keyboard,true);
  return()=>{document.removeEventListener('pointerdown',pointer,true);document.removeEventListener('keydown',keyboard,true);delete root.dataset.wbInputMode;};
 },[]);return null;
}
