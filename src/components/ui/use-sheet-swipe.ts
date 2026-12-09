'use client';
import {useEffect,useLayoutEffect,useRef,type RefObject} from 'react';
import {beginSheetGesture,moveSheetGesture,releaseSheetGesture,sheetSwipe,type SheetGesture} from '@/lib/sheet-gesture';
const controls='button,a,input,textarea,select,summary,[role=button],[role=slider],[contenteditable]:not([contenteditable=false]),audio,video,iframe,[popover]';
const editing=()=>document.activeElement instanceof HTMLElement&&document.activeElement.matches('input,textarea,select,[contenteditable]:not([contenteditable=false])');
const selected=(dialog:HTMLElement)=>{const selection=window.getSelection();return !!selection&&!selection.isCollapsed&&selection.rangeCount>0&&(dialog.contains(selection.anchorNode)||dialog.contains(selection.focusNode))&&selection.getRangeAt(0).getClientRects().length>0;};
export function useSheetSwipe(dialogRef:RefObject<HTMLDialogElement|null>,headerRef:RefObject<HTMLElement|null>,bodyRef:RefObject<HTMLDivElement|null>,enabled:boolean,onDismiss:()=>void,supported:boolean){
 const options=useRef({enabled,onDismiss}),cancel=useRef<()=>void>(()=>{});
 // Async dictionary updates may change onDismiss; never reinstall mid-gesture.
 useLayoutEffect(()=>{options.current={enabled,onDismiss};if(!enabled)cancel.current();},[enabled,onDismiss]);
 useEffect(()=>{
  const dialog=dialogRef.current,header=headerRef.current,body=bodyRef.current;if(!supported||!dialog||!header||!body)return;
  let gesture:SheetGesture|null=null,touchId:number|null=null,pointerId:number|null=null,frame=0,timer:ReturnType<typeof setTimeout>|undefined,motion:'returning'|'closing'|null=null,suppressClick=false;
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  const releaseCapture=()=>{const id=pointerId;pointerId=null;if(id!==null&&header.hasPointerCapture?.(id))header.releasePointerCapture(id);};
  const clear=()=>{
   cancelAnimationFrame(frame);frame=0;clearTimeout(timer);timer=undefined;gesture=null;touchId=null;releaseCapture();motion=null;
   delete dialog.dataset.dragging;delete dialog.dataset.swipeState;dialog.style.removeProperty('--wb-sheet-drag');dialog.style.removeProperty('--wb-sheet-backdrop-opacity');dialog.style.removeProperty('--wb-sheet-drag-height');
  };
  cancel.current=clear;
  const apply=()=>{
   frame=0;if(!gesture||gesture.phase!=='dragging')return;
   if(!dialog.style.getPropertyValue('--wb-sheet-drag-height'))dialog.style.setProperty('--wb-sheet-drag-height',`${dialog.getBoundingClientRect().height}px`);
   dialog.dataset.dragging='true';dialog.dataset.swipeState='dragging';
   dialog.style.setProperty('--wb-sheet-drag',`${gesture.distance}px`);
   dialog.style.setProperty('--wb-sheet-backdrop-opacity',`${1-Math.min(1,gesture.distance/Math.max(300,dialog.clientHeight))*.45}`);
  };
  const finish=()=>{
   const closing=motion==='closing';clear();
   // Reset first: a guarded onClose may intentionally leave the sheet open.
   if(closing&&options.current.enabled)options.current.onDismiss();
  };
  const settle=(closing=false)=>{
   if(!gesture||gesture.phase!=='dragging'&&gesture.distance===0){clear();return;}
   cancelAnimationFrame(frame);apply();const height=dialog.getBoundingClientRect().height;
   gesture=null;touchId=null;releaseCapture();delete dialog.dataset.dragging;suppressClick=true;
   motion=closing?'closing':'returning';dialog.dataset.swipeState=motion;
   dialog.style.setProperty('--wb-sheet-drag',closing?`${height+24}px`:'0px');
   dialog.style.setProperty('--wb-sheet-backdrop-opacity',closing?'0':'1');
   if(reduced())finish();else timer=setTimeout(finish,sheetSwipe.animation+60);
  };
  const protectedState=()=>!options.current.enabled||!dialog.open||editing()||selected(dialog)||!!dialog.querySelector('.wb-quick-popup')||document.hidden||[...document.querySelectorAll('dialog[open]')].at(-1)!==dialog;
  const start=(target:EventTarget|null,x:number,y:number,time:number,touch:boolean)=>{
   suppressClick=false;if(protectedState()||motion==='closing'||!(target instanceof Element)||target.closest(controls))return false;
   const source=header.contains(target)?'header':body.contains(target)?'body':null;
   if(!source||source==='body'&&(!touch||body.scrollTop>1||body.scrollTop< -1))return false;
   if(source==='body')for(let node:Element|null=target;node&&node!==body;node=node.parentElement){const style=getComputedStyle(node);if(/auto|scroll|overlay/.test(style.overflowY)&&node.scrollHeight>node.clientHeight+1)return false;}
   const offset=motion==='returning'?parseFloat(getComputedStyle(dialog).translate.split(/\s+/)[1])||0:0;
   clear();gesture=beginSheetGesture(source,x,y,time,offset);dialog.style.setProperty('--wb-sheet-drag',`${offset}px`);return true;
  };
  const move=(x:number,y:number,time:number,event:Event)=>{
   if(!gesture)return;
   if(protectedState()||gesture.source==='body'&&body.scrollTop>1||!event.cancelable){settle();return;}
   const phase=moveSheetGesture(gesture,x,y,time);
   if(phase==='cancelled'){clear();return;}
   if(phase==='dragging'){
    event.preventDefault();if(!frame)frame=requestAnimationFrame(apply);
    if(pointerId!==null&&!header.hasPointerCapture(pointerId)){try{header.setPointerCapture(pointerId);}catch{/* Document listeners still handle release if capture is unavailable. */}}
   }
  };
  const end=(time:number)=>{if(!gesture)return;const closing=options.current.enabled&&!protectedState()&&releaseSheetGesture(gesture,time);settle(closing);};
  const beginTouch=(event:TouchEvent)=>{
   if(!event.touches||event.touches.length!==1){settle();return;}
   const point=event.touches[0];if(start(event.target,point.clientX,point.clientY,event.timeStamp,true))touchId=point.identifier??0;
  };
  const moveTouch=(event:TouchEvent)=>{
   if(touchId===null)return;if(!event.touches||event.touches.length!==1){settle();return;}
   const point=event.touches[0];if((point.identifier??0)===touchId)move(point.clientX,point.clientY,event.timeStamp,event);
  };
  const endTouch=(event:TouchEvent)=>{if(touchId!==null&&event.touches?.length===0){const point=Array.from(event.changedTouches||[]).find(point=>(point.identifier??0)===touchId);if(point&&gesture?.phase==='dragging')moveSheetGesture(gesture,point.clientX,point.clientY,event.timeStamp);end(event.timeStamp);}};
  const beginPointer=(event:PointerEvent)=>{if(event.pointerType==='touch'||event.button!==0||!event.isPrimary)return;if(start(event.target,event.clientX,event.clientY,event.timeStamp,false)){pointerId=event.pointerId;event.preventDefault();}};
  const movePointer=(event:PointerEvent)=>{if(event.pointerId===pointerId)move(event.clientX,event.clientY,event.timeStamp,event);};
  const endPointer=(event:PointerEvent)=>{if(event.pointerId===pointerId){if(gesture?.phase==='dragging')moveSheetGesture(gesture,event.clientX,event.clientY,event.timeStamp);end(event.timeStamp);}};
  const lostPointer=(event:PointerEvent)=>{if(event.pointerId===pointerId)settle();};
  const interrupted=()=>{if(gesture)settle();else if(motion)clear();};
  const selection=()=>{if(selected(dialog))interrupted();};
  const focus=()=>{if(editing())interrupted();};
  const visibility=()=>{if(document.hidden)clear();};
  const scroll=()=>{if(gesture?.source==='body'&&body.scrollTop>1)interrupted();};
  const transition=(event:TransitionEvent)=>{if(event.target===dialog&&event.propertyName==='translate'&&motion)finish();};
  const click=(event:MouseEvent)=>{if(suppressClick&&event.detail>0){suppressClick=false;event.preventDefault();event.stopPropagation();}};
  dialog.addEventListener('touchstart',beginTouch,{passive:true});document.addEventListener('touchmove',moveTouch,{passive:false});document.addEventListener('touchend',endTouch);document.addEventListener('touchcancel',interrupted);
  dialog.addEventListener('pointerdown',beginPointer);document.addEventListener('pointermove',movePointer,{passive:false});document.addEventListener('pointerup',endPointer);document.addEventListener('pointercancel',lostPointer);header.addEventListener('lostpointercapture',lostPointer);
  document.addEventListener('selectionchange',selection);document.addEventListener('focusin',focus);document.addEventListener('visibilitychange',visibility);body.addEventListener('scroll',scroll,{passive:true});dialog.addEventListener('transitionend',transition);dialog.addEventListener('click',click,true);
  window.addEventListener('blur',interrupted);window.addEventListener('resize',interrupted);window.visualViewport?.addEventListener('resize',interrupted);window.visualViewport?.addEventListener('scroll',interrupted);
  return()=>{
   clear();cancel.current=()=>{};dialog.removeEventListener('touchstart',beginTouch);document.removeEventListener('touchmove',moveTouch);document.removeEventListener('touchend',endTouch);document.removeEventListener('touchcancel',interrupted);
   dialog.removeEventListener('pointerdown',beginPointer);document.removeEventListener('pointermove',movePointer);document.removeEventListener('pointerup',endPointer);document.removeEventListener('pointercancel',lostPointer);header.removeEventListener('lostpointercapture',lostPointer);
   document.removeEventListener('selectionchange',selection);document.removeEventListener('focusin',focus);document.removeEventListener('visibilitychange',visibility);body.removeEventListener('scroll',scroll);dialog.removeEventListener('transitionend',transition);dialog.removeEventListener('click',click,true);
   window.removeEventListener('blur',interrupted);window.removeEventListener('resize',interrupted);window.visualViewport?.removeEventListener('resize',interrupted);window.visualViewport?.removeEventListener('scroll',interrupted);
  };
 },[dialogRef,headerRef,bodyRef,supported]);
}
