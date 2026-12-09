'use client';
import {useState,type ReactNode} from 'react';

/** Keeps visited editors mounted and focus out of closed content. No timers or requests. */
export function Collapse({open,children}:{open:boolean;children:ReactNode}){
 const [visited,setVisited]=useState(open);
 if(open&&!visited)setVisited(true);
 return <div className="wb-collapse" data-open={open||undefined} aria-hidden={!open} inert={!open}><div className="wb-collapse-inner">{visited&&children}</div></div>;
}
