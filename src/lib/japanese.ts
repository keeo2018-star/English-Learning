/** Readings are displayed only when supplied by an exact lexical match or curated entry. */
export type JapaneseReading={text:string;kana:string;source:'jisho'|'jotoba'|'noted-curated'};
export function parseJapaneseReading(value:unknown,term:string):JapaneseReading|undefined{
 if(!value||typeof value!=='object')return;const row=value as Record<string,unknown>;
 if(row.text!==term||!['jisho','jotoba','noted-curated'].includes(String(row.source))||typeof row.kana!=='string'||!/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(row.kana)||row.kana.length>160||!/^[-\p{Script=Hiragana}\p{Script=Katakana}ー・\s]+$/u.test(row.kana)||!row.kana.trim())return;
 return {text:term,kana:row.kana,source:row.source as JapaneseReading['source']};
}
export function kanaRomaji(kana:string){
 const vowels=['a','i','u','e','o'],rows:{[key:string]:string}={};
 for(const [chars,consonant] of [['あいうえお',''],['かきくけこ','k'],['さしすせそ','s'],['たちつてと','t'],['なにぬねの','n'],['はひふへほ','h'],['まみむめも','m'],['らりるれろ','r'],['がぎぐげご','g'],['ざじずぜぞ','z'],['だぢづでど','d'],['ばびぶべぼ','b'],['ぱぴぷぺぽ','p']])Array.from(chars).forEach((char,i)=>rows[char]=consonant+vowels[i]);
 Object.assign(rows,{'し':'shi','ち':'chi','つ':'tsu','ふ':'fu','じ':'ji','ぢ':'ji','づ':'zu','や':'ya','ゆ':'yu','よ':'yo','わ':'wa','を':'o','ん':'n','ぁ':'a','ぃ':'i','ぅ':'u','ぇ':'e','ぉ':'o','ゔ':'vu'});
 const plain=Array.from(kana).map(c=>{const cp=c.codePointAt(0)!;return cp>=0x30a1&&cp<=0x30f6?String.fromCodePoint(cp-0x60):c;}).join('');let result='';
 for(let i=0;i<plain.length;i++){
  const char=plain[i],next=plain[i+1];let roman=rows[char];
  if(char==='っ'){const upcoming=rows[next];if(!upcoming)return '';result+=upcoming.startsWith('ch')?'t':upcoming[0];continue;}
  if(char==='ー'){result+=result.match(/[aeiou](?!.*[aeiou])/u)?.[0]||'';continue;}
  if(char===' '||char==='・'){result+=' ';continue;}
  if(!roman)return '';
  if('ゃゅょ'.includes(next||' ')&&roman.endsWith('i')){const y={'ゃ':'a','ゅ':'u','ょ':'o'}[next];roman=(['shi','chi','ji'].includes(roman)?roman.slice(0,-1):roman.slice(0,-1)+'y')+y;i++;}
  else if('ぁぃぇぉ'.includes(next||' ')&&['f','v'].includes(roman[0])){roman=roman[0]+rows[next];i++;}
  if(char==='ん'&&/^[aiueoy]/.test(rows[next]||''))roman="n'";
  result+=roman;
 }return result;
}
