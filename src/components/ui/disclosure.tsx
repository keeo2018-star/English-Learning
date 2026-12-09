'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Icon} from './icon';

export function Disclosure({label,children,className='',lazy=false,unmountOnClose=false,defaultOpen=false}:{
 label:string;children:ReactNode;className?:string;lazy?:boolean;unmountOnClose?:boolean;defaultOpen?:boolean;
}){
 const [opened,setOpened]=useState(defaultOpen),[visited,setVisited]=useState(defaultOpen);
 const element=useRef<HTMLDetailsElement>(null),motion=useRef<Animation|null>(null),wanted=useRef(defaultOpen),generation=useRef(0);
 useEffect(()=>()=>{generation.current++;motion.current?.cancel();},[]);
 function toggle(){
  const el=element.current;if(!el)return;
  const opening=!wanted.current;wanted.current=opening;const turn=++generation.current;
  const start=el.getBoundingClientRect().height;
  motion.current?.cancel();motion.current=null;
  if(opening){el.open=true;setOpened(true);setVisited(true);}
  // React commits lazy content before the next layout measurement.
  requestAnimationFrame(()=>{
   if(!element.current||generation.current!==turn)return;
   const box=getComputedStyle(el);
   const edge=['paddingTop','paddingBottom','borderTopWidth','borderBottomWidth'].reduce((sum,key)=>sum+(parseFloat(box[key as keyof CSSStyleDeclaration] as string)||0),0);
   const end=opening?el.getBoundingClientRect().height:el.querySelector('summary')!.getBoundingClientRect().height+edge;
   const finish=()=>{el.style.overflow='';if(!opening){el.open=false;setOpened(false);}motion.current=null;};
   if(matchMedia('(prefers-reduced-motion: reduce)').matches){finish();return;}
   el.style.overflow='hidden';
   const timing=getComputedStyle(el),animation=el.animate([{height:start+'px'},{height:end+'px'}],{duration:parseFloat(timing.getPropertyValue('--wb-motion-expand'))||280,easing:timing.getPropertyValue('--wb-ease').trim()||'ease'});
   motion.current=animation;animation.onfinish=finish;
  });
 }
 return <details ref={element} open={opened} className={`wb-disclosure ${className}`} onToggle={event=>{if(!motion.current&&event.currentTarget.open&&!wanted.current){wanted.current=true;setOpened(true);setVisited(true);}}}>
  <summary onClick={event=>{event.preventDefault();toggle();}}>{label}<Icon name="chevronDown" size={16}/></summary>
  {(!lazy||(unmountOnClose?opened:visited))&&<div className="wb-disclosure-content">{children}</div>}
 </details>;
}
