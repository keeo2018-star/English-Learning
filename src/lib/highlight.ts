export type HighlightPart = { text: string; highlighted: boolean };
export function highlightParts(text: string, target: string, options: { exact?: boolean; language?: string; inflect?: boolean } = {}): HighlightPart[] {
  const phrase = target.trim();
  if (!phrase) return [{ text, highlighted: false }];
  const forms = new Set([phrase]);
  if(options.inflect&&!options.exact&&!/\s/.test(phrase)&&phrase===phrase.toLowerCase()){
    const lang=options.language||'en';
    if(lang==='en'){
      if(/[^aeiou]y$/.test(phrase))forms.add(phrase.slice(0,-1)+'ies');else forms.add(phrase+'s');
      if(/(?:s|x|z|ch|sh|o)$/.test(phrase))forms.add(phrase+'es');
      const irregular:Record<string,string[]>= {run:['ran','running'],take:['took','taken','taking'],go:['went','gone','going'],catch:['caught','catching'],child:['children'],person:['people'],mouse:['mice'],stop:['stopped','stopping'],sit:['sat','sitting'],get:['got','gotten','getting'],make:['made','making'],put:['putting']};
      for(const form of irregular[phrase]||[])forms.add(form);
      if(!irregular[phrase]){forms.add(phrase.endsWith('e')?phrase+'d':phrase+'ed');forms.add((phrase.endsWith('e')&&!phrase.endsWith('ee')?phrase.slice(0,-1):phrase)+'ing');}
    }else if(lang==='fr'||lang==='es'){forms.add(phrase+'s');if(lang==='es')forms.add(phrase.endsWith('z')?phrase.slice(0,-1)+'ces':phrase+'es');}
  }
  if(options.inflect&&!options.exact&&(options.language||'en')==='en'&&/\s/.test(phrase)){
    const [head,...tail]=phrase.split(/\s+/);
    const verbs:Record<string,string[]>={take:['takes','taking','took','taken'],catch:['catches','catching','caught'],send:['sends','sending','sent'],put:['puts','putting'],go:['goes','going','went','gone'],make:['makes','making','made']};
    for(const form of verbs[head]||[])forms.add([form,...tail].join(' '));
  }
  const escaped = [...forms].sort((a,b)=>b.length-a.length).map(value=>value.split(/\s+/).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+')).join('|');
  const pattern = new RegExp(options.exact?escaped:escaped.replace(/[’'‘ʼ]/g,"[’'‘ʼ]"), options.exact ? 'gu' : 'giu');
  const wordCharacter = /[\p{L}\p{M}\p{N}_]/u;
  const segments = ['zh-CN','ja-JP'].includes(options.language||'') && typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(options.language==='ja-JP'?'ja':'zh', { granularity: 'word' }).segment(text)] : null;
  const boundaries = segments && new Set([...segments.map(segment => segment.index), text.length]);
  const parts: HighlightPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(pattern)) {
    const start = match.index!, end = start + match[0].length;
    const before = Array.from(text.slice(0, start)).at(-1) || '';
    const after = Array.from(text.slice(end))[0] || '';
    if (boundaries ? !boundaries.has(start) || !boundaries.has(end) : wordCharacter.test(before) || wordCharacter.test(after)) continue;
    if (start > cursor) parts.push({ text: text.slice(cursor, start), highlighted: false });
    parts.push({ text: match[0], highlighted: true });
    cursor = end;
  }
  if (cursor < text.length || !parts.length) parts.push({ text: text.slice(cursor), highlighted: false });
  return parts;
}
