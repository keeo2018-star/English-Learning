'use client';
import {useLayoutEffect,useRef} from 'react';
import {reviewScrollPlan,reviewScrollSpace} from './review-viewport';
type Intent={key:string;version:number};
type Job={kind:'reveal'|'next';key:string};

/** One measured scroll per deliberate reveal/confirmed advance, never on lookup updates. */
export function useReviewViewport(key:string,revealed:boolean,enabled:boolean){
 const card=useRef<HTMLElement>(null),current=useRef(key),version=useRef(0),job=useRef<Job|null>(null),moving=useRef<HTMLElement|null>(null);
 const room=useRef<HTMLElement|null>(null);
 const leading=useRef<HTMLElement|null>(null),alignment=useRef<{element:HTMLElement;animation:Animation}|null>(null);
 function stop(){const motion=alignment.current;if(motion){const offset=parseFloat(getComputedStyle(motion.element).translate.split(' ')[1]||'0')||0;const gap=parseFloat(motion.element.style.getPropertyValue('--wb-review-leading-space'))||0;motion.element.style.setProperty('--wb-review-leading-space',`${Math.max(0,gap+offset)}px`);motion.animation.cancel();alignment.current=null;}const frame=moving.current;moving.current=null;if(frame)frame.scrollTo({top:frame.scrollTop,behavior:'instant'});}
 function clearRoom(){room.current?.style.removeProperty('--wb-review-scroll-room');room.current=null;leading.current?.style.removeProperty('--wb-review-leading-space');leading.current=null;}
 function snapshot():Intent{return {key:current.current,version:version.current};}
 function reveal(){job.current={kind:'reveal',key:current.current};}
 function advance(intent:Intent){if(intent.key===current.current&&intent.version===version.current)job.current={kind:'next',key:current.current};}
 useLayoutEffect(()=>{
  if(!enabled)return;
  const cancel=()=>{version.current++;job.current=null;stop();};
  const keys=(event:KeyboardEvent)=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' ','Escape','Tab'].includes(event.key))cancel();};
  const hidden=()=>{if(document.visibilityState!=='visible')cancel();};
  document.addEventListener('pointerdown',cancel,true);document.addEventListener('touchstart',cancel,{capture:true,passive:true});
  document.addEventListener('wheel',cancel,{capture:true,passive:true});document.addEventListener('keydown',keys,true);document.addEventListener('visibilitychange',hidden);
  window.addEventListener('resize',cancel);window.visualViewport?.addEventListener('resize',cancel);
  return()=>{cancel();clearRoom();document.removeEventListener('pointerdown',cancel,true);document.removeEventListener('touchstart',cancel,true);document.removeEventListener('wheel',cancel,true);document.removeEventListener('keydown',keys,true);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('resize',cancel);window.visualViewport?.removeEventListener('resize',cancel);};
 },[enabled]);
 useLayoutEffect(()=>{
  const changed=current.current!==key;current.current=key;
  if(changed){version.current++;stop();clearRoom();if(job.current?.kind!=='next')job.current=null;}
  if(!enabled||(!revealed&&job.current?.kind!=='next'))return;
  const requested=job.current;if(!requested||requested.kind==='reveal'&&requested.key!==key)return;
  const target=card.current||document.querySelector<HTMLElement>('.review-completion,.review-card');
  const frame=target?.closest<HTMLElement>('.wb-app-frame');if(!target||!frame){job.current=null;return;}
  let raf=0,frames=0,stable=0,last='';
  const observer=new ResizeObserver(()=>{stable=0;});observer.observe(target);
  const measure=()=>{
   if(job.current!==requested||document.querySelector('dialog[open]')||document.visibilityState!=='visible'){job.current=null;observer.disconnect();return;}
   const box=target.getBoundingClientRect(),size=[box.top,box.height,frame.clientHeight].join(':');
   stable=size===last?stable+1:0;last=size;
   if(++frames<12&&stable<2){raf=requestAnimationFrame(measure);return;}
   observer.disconnect();job.current=null;
   const viewport=window.visualViewport,bounds=frame.getBoundingClientRect(),header=frame.querySelector('.learning-header')?.getBoundingClientRect(),nav=document.querySelector('.wb-app-navigation')?.getBoundingClientRect();
   let top=Math.max(bounds.top,viewport?.offsetTop||0,header?.bottom||0)+8;
   const bottom=Math.min(bounds.bottom,nav?.top??Infinity,(viewport?.offsetTop||0)+(viewport?.height||innerHeight))-12;
   const input={card:box,answer:target.querySelector('.wb-meaning-reveal')?.getBoundingClientRect(),ratings:target.querySelector('.review-ratings')?.getBoundingClientRect(),bottom,scrollTop:frame.scrollTop,next:requested.kind==='next'};
   let plan=reviewScrollPlan({...input,top});
   // Predict the sticky header's settling position without scrolling multiple times.
   for(let i=0;header&&i<4;i++){const shift=Math.min(Math.max(0,plan.scrollTop-frame.scrollTop),Math.max(0,header.top-bounds.top));top=Math.max(bounds.top,viewport?.offsetTop||0,header.bottom-shift)+8;plan=reviewScrollPlan({...input,top});}
   const desired=plan.scrollTop,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   if(plan.spaceBefore>0){target.style.setProperty('--wb-review-leading-space',`${plan.spaceBefore}px`);leading.current=target;if(!reduced){const animation=target.animate([{translate:`0 -${plan.spaceBefore}px`},{translate:'0 0'}],{duration:160,easing:'ease-out'});const motion={element:target,animation};alignment.current=motion;void animation.finished.then(()=>{if(alignment.current===motion)alignment.current=null;},()=>{});}}
   // Add only the scroll range missing for this alignment; reset on the next card.
   const main=target.closest<HTMLElement>('main'),lastBox=frame.lastElementChild?.getBoundingClientRect();
   // scrollHeight is clamped to clientHeight and hides short-content underflow.
   const contentEnd=lastBox?frame.scrollTop+lastBox.bottom-bounds.top:frame.scrollHeight;
   const extra=reviewScrollSpace(contentEnd,frame.clientHeight,desired);
   if(main&&extra>0){main.style.setProperty('--wb-review-scroll-room',`${extra}px`);room.current=main;}
   if(Math.abs(desired-frame.scrollTop)>1){moving.current=frame;frame.scrollTo({top:desired,behavior:reduced?'instant':'smooth'});}
  };
  raf=requestAnimationFrame(measure);
  return()=>{cancelAnimationFrame(raf);observer.disconnect();};
 },[key,revealed,enabled]);
 return {card,reveal,advance,snapshot};
}
