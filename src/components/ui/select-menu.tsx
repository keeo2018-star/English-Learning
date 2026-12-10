'use client';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {Icon} from './icon';
import {useInputModality} from './use-input-modality';

type Option={value:string;label:string};
/** Select-only combobox. Focus stays on its trigger while navigating the list. */
export function SelectMenu({label,value,options,onValueChange,disabled=false}:{label:string;value:string;options:Option[];onValueChange:(value:string)=>void;disabled?:boolean}){
 const id=useId(),root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),menu=useRef<HTMLDivElement>(null);
 const selected=Math.max(0,options.findIndex(option=>option.value===value));
 const [open,setOpen]=useState(false),[present,setPresent]=useState(false),[active,setActive]=useState(selected),[above,setAbove]=useState(false);
 const modality=useInputModality(),typeahead=useRef({text:'',at:0});
 function show(){if(disabled)return;setActive(selected);setPresent(true);setOpen(true);}
 function close(){setOpen(false);}
 function choose(index:number){const option=options[index];if(!option)return;close();onValueChange(option.value);trigger.current?.focus({preventScroll:true});}
 useLayoutEffect(()=>{
  if(!present)return;
  const place=()=>{const button=trigger.current,viewport=window.visualViewport;if(!button)return;
   const rect=button.getBoundingClientRect(),bottom=(viewport?.offsetTop||0)+(viewport?.height||innerHeight),height=Math.min(options.length*44+12,240);
   setAbove(bottom-rect.bottom<height+12&&rect.top>height+12);};
  place();window.addEventListener('resize',place);window.visualViewport?.addEventListener('resize',place);
  return()=>{window.removeEventListener('resize',place);window.visualViewport?.removeEventListener('resize',place);};
 },[present,options.length]);
 useEffect(()=>{
  if(!present)return;
  const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))close();};
  const scroll=(event:Event)=>{if(!menu.current?.contains(event.target as Node))close();};
  document.addEventListener('pointerdown',outside,true);document.addEventListener('wheel',scroll,true);
  return()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('wheel',scroll,true);};
 },[present]);
 useEffect(()=>{
  if(open||!present)return;
  const el=menu.current;if(!el)return;
  const animations=el.getAnimations();let cancelled=false;
  Promise.all(animations.map(animation=>animation.finished.catch(()=>{}))).then(()=>{if(!cancelled)setPresent(false);});
  return()=>{cancelled=true;};
 },[open,present]);
 return <div ref={root} className="wb-select-menu" data-input-modality={modality} data-open={open||undefined} data-above={above||undefined}>
  <button ref={trigger} type="button" className="wb-select-menu-trigger" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={present?id:undefined} aria-activedescendant={open?id+'-'+active:undefined} disabled={disabled}
   onClick={()=>open?close():show()} onKeyDown={event=>{
    if(event.nativeEvent.isComposing)return;
    if(event.key==='Escape'){event.preventDefault();close();return;}
    if(event.key==='Tab'){close();return;}
    if(['ArrowDown','ArrowUp','Home','End'].includes(event.key)){event.preventDefault();if(!open)show();setActive(index=>event.key==='Home'?0:event.key==='End'?options.length-1:!open?selected:(index+(event.key==='ArrowDown'?1:-1)+options.length)%options.length);return;}
    if(event.key==='Enter'||event.key===' '){event.preventDefault();if(open)choose(active);else show();return;}
    if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey){const now=performance.now();typeahead.current={text:(now-typeahead.current.at<700?typeahead.current.text:'')+event.key.toLocaleLowerCase(),at:now};const index=options.findIndex(option=>option.label.toLocaleLowerCase().startsWith(typeahead.current.text));if(index>=0){if(!open)show();setActive(index);}}
   }}><span>{options[selected]?.label||value}</span><Icon name="chevronDown" size={16}/></button>
  {present&&<div ref={menu} id={id} role="listbox" aria-label={label} className="wb-select-menu-options" data-closing={!open||undefined} aria-hidden={!open} inert={!open}>{options.map((option,index)=><div id={id+'-'+index} key={option.value} role="option" aria-selected={value===option.value} data-active={index===active||undefined} className="wb-select-menu-option" onPointerDown={event=>{if(event.pointerType==='mouse')event.preventDefault();}} onPointerMove={event=>{if(event.pointerType==='mouse')setActive(index);}} onClick={()=>choose(index)}><span>{option.label}</span>{value===option.value&&<Icon name="check" size={16}/>}</div>)}</div>}
 </div>;
}
