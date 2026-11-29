import type { DictionaryResult } from './dictionary';
import { senseEvidence } from './learning-quality';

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
  if (!result || !meaning.trim()) return undefined;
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
