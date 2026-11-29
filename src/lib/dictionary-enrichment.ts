import {senseEvidence,meaningParts,conflictingSense} from './learning-quality';
export type EnrichmentInput = {
  meaning?: string;
  word: string;
  target: string;
  explanation: 'en'|'zh-CN';
  level: string;
  partOfSpeech: string;
};
export type LearningPhrase = { expression: string; explanation: string; coreMeaning?:string; register?:string; situation?:string; example?:string };
export type LearningSense = { partOfSpeech: string; meaning: string; context: string };
export type DictionaryEnrichment = {
  word: string;
  target: string;
  explanationLanguage: string;
  aiMeaning?: string;
  senses?: LearningSense[];
  usageExample?: string;
  usageExampleTranslation?: string;
  comparisons: LearningPhrase[];
  collocations: LearningPhrase[];
  contexts: string[];
  usage: string;
};

function record(raw:unknown): Record<string,unknown> {
  return raw && typeof raw==='object' && !Array.isArray(raw)?raw as Record<string,unknown>:{};
}
function normalized(text:unknown) {
  return typeof text==='string'?text.trim().normalize('NFC').toLowerCase():'';
}
function plain(raw:unknown,max:number) {
  return typeof raw==='string' && raw.length<=max && !/[<>\x00-\x08]|https?:\/\//i.test(raw)? raw.trim():'';
}

export function parseEnrichment(raw:unknown,input:EnrichmentInput):DictionaryEnrichment {
  const data=record(raw);
  if(normalized(data.word)!==normalized(input.word)||data.target!==input.target||data.explanationLanguage!==input.explanation)
    throw Error('AI returned learning notes for a different entry or language.');
  const explains=(value:unknown)=>{
    const text=plain(value,340);
    return (input.explanation==='zh-CN'?/\p{Script=Han}/u:/\p{Script=Latin}/u).test(text)&&
      (input.explanation!=='en'||!/\p{Script=Han}/u.test(text))?text:'';
  };
  function phrases(raw:unknown,comparison:boolean){
    const seen=new Set<string>();
    if(comparison)seen.add(normalized(input.word));
    return (Array.isArray(raw)?raw.slice(0,12):[]).flatMap(value=>{
      const item=record(value),expression=plain(item.expression,130),explanation=explains(item.explanation);
      const validScript=input.target==='zh-CN'?/\p{Script=Han}/u.test(expression):/\p{Script=Latin}/u.test(expression)&&!/\p{Script=Han}/u.test(expression);
      const key=normalized(expression);
      if(!validScript||!explanation||seen.has(key))return [];
      seen.add(key);
      const meaning=input.meaning||'';
      if(comparison&&meaning&&(!senseEvidence(meaning,explanation+' '+String(item.coreMeaning||''),'',input.word)||meaningParts(meaning).some(part=>conflictingSense(meaning,part))))return [];
      const extra:Partial<LearningPhrase>=comparison?{coreMeaning:explains(item.coreMeaning),register:explains(item.register),situation:explains(item.situation),example:plain(item.example,280)}:{};
      if(extra.example&&(!extra.example.toLocaleLowerCase().includes(expression.toLocaleLowerCase())||/[<>]/.test(extra.example)))delete extra.example;
      return [{expression,explanation,...Object.fromEntries(Object.entries(extra).filter(([,value])=>!!value))}];
    }).slice(0,comparison?4:5);
  }
  const comparisons=phrases(data.comparisons,true);
  const collocations=phrases(data.collocations,false);
  const contexts=[...new Set((Array.isArray(data.contexts)?data.contexts.slice(0,8):[]).map(explains).filter(Boolean))].slice(0,3);
  const usage=explains(data.usage);
  const seenSenses=new Set<string>();
  const senses=(Array.isArray(data.senses)?data.senses.slice(0,8):[]).flatMap(raw=>{
    const value=record(raw),partOfSpeech=plain(value.partOfSpeech,40).toLowerCase(),
      meaning=explains(value.meaning),context=explains(value.context);
    const key=normalized(meaning);
    if(!/^(noun|verb|adjective|adverb|pronoun|preposition|determiner|conjunction|interjection|expression)$/.test(partOfSpeech)||
      !meaning||meaning.length>180||!context||normalized(context)===key||seenSenses.has(key))return [];
    seenSenses.add(key);
    return [{partOfSpeech,meaning,context}];
  }).slice(0,4);
  const chosen=senses.findIndex(sense=>senseEvidence(input.meaning||'',sense.meaning));
  if(chosen>0)senses.unshift(senses.splice(chosen,1)[0]);
  const example=plain(data.usageExample,280);
  const usageExample=(input.target==='zh-CN'?/\p{Script=Han}/u:/\p{Script=Latin}/u).test(example)?example:'';
  const usageExampleTranslation=usageExample&&input.target!==input.explanation?explains(data.usageExampleTranslation):'';
  // The provider attaches these fields to its original first sense. If we
  // move a different sense into that position, keep the verified meanings.
  const primaryNotes=chosen>0?{comparisons:[],collocations:[],contexts:[],usage:''}:
    {comparisons,collocations,contexts,usage,...(usageExample?{usageExample}:{}),...(usageExampleTranslation?{usageExampleTranslation}:{})};
  const definition=explains(data.aiMeaning);
  const aiMeaning=definition.length<=180&&!/[\r\n]/.test(definition)&&
    !conflictingSense(input.meaning||'',definition)?definition:'';

  if(!aiMeaning&&!senses.length&&!comparisons.length&&!collocations.length&&!contexts.length&&!usage)throw Error('AI returned no usable learning notes.');
  return {word:input.word,target:input.target,explanationLanguage:input.explanation,...(aiMeaning?{aiMeaning}:{}),...(senses.length?{senses}:{}),...primaryNotes};
}
