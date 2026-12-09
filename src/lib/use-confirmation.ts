'use client';
import {useCallback,useLayoutEffect,useRef,useState} from 'react';
/** Confirm only an actual write from the current mounted route lifetime. */
export function useConfirmation(scope:string){
 const lifetime=useRef<object|null>(null),serial=useRef(0);
 const [notice,setNotice]=useState<{scope:string;id:number;text:string}|null>(null);
 useLayoutEffect(()=>{
  const token={};lifetime.current=token;
  queueMicrotask(()=>{if(lifetime.current===token)setNotice(null);});
  return()=>{lifetime.current=null;};
 },[scope]);
 const begin=()=>{
  const token=lifetime.current,origin=window.location.pathname+window.location.search;
  return (text:string)=>{if(token&&lifetime.current===token&&origin===window.location.pathname+window.location.search)setNotice({scope,id:++serial.current,text});};
 };
 const dismiss=useCallback(()=>setNotice(null),[]);
 return {notice:notice?.scope===scope?notice:null,begin,dismiss};
}
