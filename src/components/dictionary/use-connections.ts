'use client';
import {useEffect,useRef,useState} from 'react';
import {vocabularyConnections,type AiStatus} from '@/lib/ai-client';
import type {ConnectionInput,VocabularyConnections} from '@/lib/vocabulary-connections';
/** Shared by Related and Compare: one cache read / explicit job per active sense. */
export function useConnections(input:ConnectionInput|null,ready:boolean,status:AiStatus|null){
 const key=JSON.stringify(input),active=useRef<AbortController|null>(null);
 const [cached,setCached]=useState<{key:string;value:VocabularyConnections}|null>(null),[checked,setChecked]=useState(''),[error,setError]=useState<{key:string;message:string}|null>(null),[working,setWorking]=useState<{key:string;controller:AbortController}|null>(null);
 useEffect(()=>{
  if(!input||!ready)return;
  const controller=new AbortController();
  void vocabularyConnections(input,controller.signal,true).then(value=>{if(value&&!controller.signal.aborted)setCached({key,value});}).catch(()=>{/* Explicit generation can retry a failed cache read. */}).finally(()=>{if(!controller.signal.aborted)setChecked(key);});
  return()=>{controller.abort();active.current?.abort();active.current=null;};
 },[input,key,ready]);
 async function generate(){
  if(!input||!status?.available||active.current||checked!==key)return;
  const controller=new AbortController();active.current=controller;setWorking({key,controller});setError(null);
  try{const value=await vocabularyConnections(input,controller.signal);if(value&&!controller.signal.aborted)setCached({key,value});}
  catch(error){if(!controller.signal.aborted)setError({key,message:error instanceof Error?error.message:'Connections unavailable. Try again.'});}
  finally{if(active.current===controller)active.current=null;setWorking(current=>current?.controller===controller?null:current);}
 }
 const result=cached?.key===key?cached.value:null;
 return{result,candidates:result?.candidates||[],checking:!ready||checked!==key,busy:working?.key===key&&!working.controller.signal.aborted,error:error?.key===key?error.message:'',available:status?.available===true,generate};
}
export type ConnectionsState=ReturnType<typeof useConnections>;
