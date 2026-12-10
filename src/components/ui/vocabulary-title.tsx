"use client";

import {JapaneseReadingText} from './japanese-reading';
import type {LearningCollection} from '@/lib/collections';
import { useLayoutEffect, useRef } from "react";

export function VocabularyTitle({ text, fit = false, translate=false,language,collection,reading,showFurigana }: { text: string; fit?: boolean;translate?:boolean;language?:string;collection?:LearningCollection;reading?:unknown;showFurigana?:boolean }) {
  const title = useRef<HTMLHeadingElement>(null);
  const long = Array.from(text.trim()).length >= 44 || /\S{28,}/u.test(text);

  useLayoutEffect(() => {
    const element = title.current;
    if (!fit || !element) return;

    let active = true;
    function measure() {
      if (!active || !element) return;
      element.style.fontSize = "";
      const phrase=/\s/u.test(text.trim());
      element.style.whiteSpace=phrase?'':'nowrap';
      const available=element.clientWidth;
      const base=parseFloat(getComputedStyle(element).fontSize);
      const minimum=parseFloat(getComputedStyle(document.documentElement).fontSize)*1.25;
      if(available<=0)return;
      if(phrase){
        const line=parseFloat(getComputedStyle(element).lineHeight)/base;
        for(const scale of [1,.9,.8,.7]){
          const size=Math.max(minimum,Math.floor(base*scale));
          element.style.fontSize=size+'px';
          if(element.getBoundingClientRect().height<=size*line*2+2)break;
        }
      }else{
        const range=document.createRange();range.selectNodeContents(element);
        const width=range.getBoundingClientRect().width;
        if(width>available){
          const size=Math.floor(base*available/width);
          element.style.fontSize=Math.max(minimum,size)+'px';
          if(size<minimum)element.style.whiteSpace='';
        }
      }
    }

    measure();
    const observer = new ResizeObserver(measure);
    if (element.parentElement) observer.observe(element.parentElement);
    void document.fonts.ready.then(measure);
    return () => {
      active = false;
      observer.disconnect();
      element.style.fontSize = "";
      element.style.whiteSpace = "";
    };
  }, [fit, long, text]);

  return <h2 data-quick-text={translate||undefined} lang={language} ref={title} className="wb-vocabulary-title wb-learning-content" data-phrase={/\s/u.test(text.trim())||undefined} data-long={long || undefined}><JapaneseReadingText text={text} collection={collection} reading={reading} showFurigana={showFurigana}/></h2>;
}
