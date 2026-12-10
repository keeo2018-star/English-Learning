'use client';
import {useEffect,useLayoutEffect,useRef} from 'react';
/** FLIP only the persistent front. The answer/footer never participate in its layout. */
export function useReviewReveal(identity:string,revealed:boolean){
 const study=useRef<HTMLDivElement>(null),front=useRef<HTMLDivElement>(null),answer=useRef<HTMLDivElement>(null);
 const snapshot=useRef<DOMRect|null>(null),motions=useRef<Animation[]>([]);
 function settle(){for(const animation of motions.current){try{animation.finish();}catch{animation.cancel();}}motions.current=[];}
 function prepare(){if(!revealed&&front.current&&!snapshot.current)snapshot.current=front.current.getBoundingClientRect();}
 useLayoutEffect(()=>{
  settle();
  if(!revealed){snapshot.current=null;if(study.current)study.current.scrollTop=0;return;}
  const previous=snapshot.current;snapshot.current=null;
  if(!previous||!front.current||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const current=front.current.getBoundingClientRect(),easing='cubic-bezier(.22,1,.36,1)';
  const animate=(el:Element,frames:Keyframe[],duration:number,delay=0)=>{const animation=el.animate(frames,{duration,delay,easing,fill:delay?'backwards':'none'});motions.current.push(animation);void animation.finished.catch(()=>{});};
  animate(front.current,[{transform:`translate(${previous.x-current.x}px,${previous.y-current.y}px)`},{transform:'none'}],300);
  for(const child of answer.current?.children||[]){const example=child.tagName==='FIGURE'||child.querySelector('[data-context-example]');animate(child,[{opacity:0},{opacity:1}],220,example?150:90);}
 },[identity,revealed]);
 useEffect(()=>{const el=study.current;if(!el)return;const interrupt=()=>settle();const key=(event:KeyboardEvent)=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))settle();};
  el.addEventListener('pointerdown',interrupt,{passive:true});el.addEventListener('wheel',interrupt,{passive:true});el.addEventListener('keydown',key);
  return()=>{settle();el.removeEventListener('pointerdown',interrupt);el.removeEventListener('wheel',interrupt);el.removeEventListener('keydown',key);};
 },[identity]);
 return {study,front,answer,prepare};
}
