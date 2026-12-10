'use client';
import {useLayoutEffect,useRef,type ReactNode} from 'react';

/** A single, measured selection surface; data and ARIA update immediately. */
export function Segments({label,children}:{label:string;children:ReactNode}){
 const root=useRef<HTMLDivElement>(null),ready=useRef(false);
 useLayoutEffect(()=>{
  const el=root.current;if(!el)return;
  function measure(){
   const selected=el!.querySelector<HTMLElement>('[aria-pressed="true"], [aria-current="page"], [aria-selected="true"]'),indicator=el!.querySelector<HTMLElement>('.wb-segment-indicator');
   if(!selected||!indicator){el!.removeAttribute('data-indicator-ready');return;}
   // Layout coordinates ignore temporary pressed transforms.
   if(!ready.current)indicator.style.transition='none';
   indicator.style.width=selected.offsetWidth+'px';indicator.style.height=selected.offsetHeight+'px';
   indicator.style.transform=`translate3d(${selected.offsetLeft}px,${selected.offsetTop}px,0)`;
   el!.setAttribute('data-indicator-ready','true');
   if(!ready.current){indicator.getBoundingClientRect();indicator.style.removeProperty('transition');ready.current=true;}
  }
  measure();const observer=new ResizeObserver(measure);observer.observe(el);for(const child of el.children)if(child!==el.firstElementChild)observer.observe(child);
  let active=true;void document.fonts.ready.then(()=>{if(active)measure();});
  return()=>{active=false;observer.disconnect();};
 },[children]);
 return <div ref={root} className="wb-segments" role="group" aria-label={label}><span className="wb-segment-indicator" aria-hidden="true"/>{children}</div>;
}
