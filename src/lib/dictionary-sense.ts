import type { DictionaryResult } from './dictionary';
import { primaryMeaning, senseEvidence } from './learning-quality';

const grammar: Record<string, string> = {
  n: 'noun', v: 'verb', vt: 'verb', vi: 'verb', adj: 'adjective', adv: 'adverb',
  noun: 'noun', verb: 'verb', adjective: 'adjective', adverb: 'adverb',
};

export function grammaticalSense(value: string) {
  const label = value.toLowerCase().trim().match(/^(\p{L}+)(?:\.|$)/u)?.[1];
  return label ? grammar[label] : undefined;
}

export function referenceSense(result: DictionaryResult | null, word: string, meaning: string) {
  const explicit = grammaticalSense(meaning);
  if (explicit) return explicit;
  if (!result) return undefined;
  if (!meaning.trim()) {
    const labels=new Set(result.english.map(item=>grammaticalSense(item.partOfSpeech)).filter(Boolean));
    return labels.size===1?[...labels][0]:undefined;
  }
  // A complete saved gloss is stronger evidence than an overlapping fragment:
  // 统计数字 matches the noun, even though the adjective also contains 统计.
  const selected=primaryMeaning(meaning);
  const exact=new Set(result.chinese.filter(definition=>definition
    .replace(/^(?:n|v|vt|vi|adj|adv)\.\s*/iu,'').split(/[；;，,、]/u)
    .some(gloss=>gloss.trim()===selected))
    .map(grammaticalSense).filter(Boolean));
  if(exact.size===1)return [...exact][0];
  const matched = new Set([
    ...result.chinese.filter(definition => senseEvidence(meaning, definition)).map(grammaticalSense),
    ...result.english.filter(definition => senseEvidence(meaning, definition.definition, '', word))
      .map(definition => grammaticalSense(definition.partOfSpeech)),
  ].filter(Boolean));
  return matched.size === 1 ? [...matched][0] : undefined;
}

// Common stress-changing homographs. IPA is kept separate from the provider's
// spelling-only audio, which cannot safely identify these grammatical senses.
const heteronymIpa: Record<string, Record<string, [uk: string, us: string]>> = {
  console: { noun: ['/ˈkɒn.səʊl/', '/ˈkɑːn.soʊl/'], verb: ['/kənˈsəʊl/', '/kənˈsoʊl/'] },
  object: { noun: ['/ˈɒb.dʒɪkt/', '/ˈɑːb.dʒekt/'], verb: ['/əbˈdʒekt/', '/əbˈdʒekt/'] },
  present: { noun: ['/ˈprez.ənt/', '/ˈprez.ənt/'], adjective: ['/ˈprez.ənt/', '/ˈprez.ənt/'], verb: ['/prɪˈzent/', '/prɪˈzent/'] },
  record: { noun: ['/ˈrek.ɔːd/', '/ˈrek.ɚd/'], verb: ['/rɪˈkɔːd/', '/rɪˈkɔːrd/'] },
  permit: { noun: ['/ˈpɜː.mɪt/', '/ˈpɝː.mɪt/'], verb: ['/pəˈmɪt/', '/pɚˈmɪt/'] },
  lead: { noun: ['/led/', '/led/'], verb: ['/liːd/', '/liːd/'] },
};

export function pronunciationSense(word: string, partOfSpeech?: string) {
  const entry = Object.hasOwn(heteronymIpa,word.trim().toLowerCase()) ? heteronymIpa[word.trim().toLowerCase()] : undefined;
  if(!entry)return null;
  // “Lead” as a noun can refer to a metal or a position, so omit its IPA.
  return { ipa: partOfSpeech && word.toLowerCase()!=='lead' ? entry[partOfSpeech] : undefined };
}

// These are selection hints, never edits to the source reference or saved data.
const derivativeAlias = /(?:同|参见|见)\s+[a-z]|\b(?:variant of|see also|same as)\b/iu;
export function primaryDictionaryMeaning(result: Pick<DictionaryResult,'chinese'|'english'>) {
  const supported = new Set(result.english.map(item=>grammaticalSense(item.partOfSpeech)).filter(Boolean));
  const usable = result.chinese.filter(definition=>!derivativeAlias.test(definition));
  return usable.find(definition=>supported.has(grammaticalSense(definition))) || usable[0] || '';
}
export function referenceAdvisories(result: DictionaryResult | null, meaning: string): string[] {
  if(!result||!meaning.trim())return [];
  const strip=(text:string)=>text.replace(/^(?:n|v|adj|adv)\.\s*/iu,'').trim();
  const primary=primaryDictionaryMeaning(result);
  const matched=result.chinese.find(definition=>derivativeAlias.test(definition)&&
    strip(definition).startsWith(strip(meaning)));
  if(!matched||!primary)return [];
  return [`This reference links your saved meaning to another word form: ${matched}. Check the primary headword meaning: ${primary}. Your saved meaning is unchanged.`];
}
