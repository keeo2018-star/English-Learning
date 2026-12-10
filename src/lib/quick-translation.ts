import type {TargetLanguage} from './collections';
export type QuickInput={query:string;context:string;source:TargetLanguage;target:TargetLanguage;explanation:'en'|'zh-CN'};
export type QuickResult={word:string;meaning:string;fullMeaning:string;source:'dictionary'|'translation'|'ai'};
export function selectionQuery(value:string){
 const text=value.normalize('NFC').trim().replace(/\s+/gu,' ').replace(/^[“”"「『]+|[”"」』.!?。！？]+$/gu,'');
 return text&&Array.from(text).length<=120&&text.split(' ').length<=16&&!/[<>\x00-\x1f]|https?:\/\//iu.test(text)&&/[\p{L}\p{M}]/u.test(text)?text:'';
}
export function wordAt(text:string,offset:number,language:string){
 if(typeof Intl.Segmenter==='function'){
  for(const part of new Intl.Segmenter(language,{granularity:'word'}).segment(text))if(part.isWordLike&&offset>=part.index&&offset<part.index+part.segment.length)return part.segment;
 }
 const expression=/[\p{L}\p{M}]+(?:[’'-][\p{L}\p{M}]+)*/gu;
 for(const match of text.matchAll(expression))if(offset>=match.index&&offset<match.index+match[0].length)return match[0];
 return '';
}
export function selectionContext(text:string,query:string){
 const clean=text.replace(/\s+/gu,' ').trim(),start=Math.max(0,clean.indexOf(query)-180);
 return clean.slice(start,start+500);
}
export function selectionLanguage(lang:string|undefined,fallback:TargetLanguage):TargetLanguage{
 if(lang?.startsWith('ja'))return 'ja-JP';
 if(lang?.startsWith('zh'))return 'zh-CN';
 return lang?.startsWith('fr')?'fr':lang?.startsWith('es')?'es':lang?.startsWith('en')?'en':fallback;
}

/** Add an explicitly labelled saved sense without exceeding the existing AI limit. */
export function contextualSelection(context:string,query:string,sense?:{word:string;meaning:string}){
 const plain=(text:string)=>text.replace(/[<>\x00-\x08]/g,'').replace(/\s+/gu,' ').trim();
 const hint=sense?.meaning?'\nLearning item: '+plain(sense.word).slice(0,120)+'; saved meaning: '+plain(sense.meaning).slice(0,160):'';
 const limit=500-hint.length,text=plain(context),offset=Math.max(0,text.indexOf(query)),start=Math.max(0,offset-Math.max(0,Math.floor((limit-query.length)/2)));
 return text.slice(start,start+limit)+hint;
}
