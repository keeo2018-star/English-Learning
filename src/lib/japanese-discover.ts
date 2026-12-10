import bank from '@/data/japanese-discover.json';
import type {JapaneseReading} from './japanese';
export type JapaneseDiscoverItem={id:string;word:string;reading:JapaneseReading;level:string;meaning:{en:string;'zh-CN':string};example:string;exampleTranslation:{en:string;'zh-CN':string};partOfSpeech:string;item_type:string};
export const japaneseDiscoverBank=bank as JapaneseDiscoverItem[];
export type JapaneseDiscoverState={version:1;level:string;batch:string[];responses:Record<string,{action:'save'|'know';library_id:string|null;at:string}>};
export function japaneseDiscoverState(value:unknown):JapaneseDiscoverState|null{
 if(!value||typeof value!=='object')return null;const data=value as JapaneseDiscoverState;
 return data.version===1&&['N5','N4','N3','N2','N1'].includes(data.level)&&Array.isArray(data.batch)&&data.batch.length<=10&&data.batch.every(id=>japaneseDiscoverBank.some(item=>item.id===id))&&!!data.responses&&typeof data.responses==='object'&&!Array.isArray(data.responses)?data:null;
}
