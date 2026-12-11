import {frenchNumber,numberMeaning} from './french-numbers';
import type {ExploreInput,ExploreResult} from './explore';
export type ExploreReference='western-zodiac-12'|'calendar-months-12'|'week-days-7'|'french-numbers-1-100';
type Names=Record<ExploreInput['target'],string[]>;
// Curated finite membership, independent of model counts or generated traits.
const signs:Names={
 'ja-JP':['おひつじ座','おうし座','ふたご座','かに座','しし座','おとめ座','てんびん座','さそり座','いて座','やぎ座','みずがめ座','うお座'],
 en:['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'],
 fr:['Bélier','Taureau','Gémeaux','Cancer','Lion','Vierge','Balance','Scorpion','Sagittaire','Capricorne','Verseau','Poissons'],
 es:['Aries','Tauro','Géminis','Cáncer','Leo','Virgo','Libra','Escorpio','Sagitario','Capricornio','Acuario','Piscis'],
 'zh-CN':['白羊座','金牛座','双子座','巨蟹座','狮子座','处女座','天秤座','天蝎座','射手座','摩羯座','水瓶座','双鱼座'],
};
const months:Names={
 'ja-JP':['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'],
 en:['January','February','March','April','May','June','July','August','September','October','November','December'],
 fr:['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'],
 es:['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'],
 'zh-CN':['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'],
};
const days:Names={
 'ja-JP':['月曜日','火曜日','水曜日','木曜日','金曜日','土曜日','日曜日'],
 en:['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'],
 fr:['lundi','mardi','mercredi','jeudi','vendredi','samedi','dimanche'],
 es:['lunes','martes','miércoles','jueves','viernes','sábado','domingo'],
 'zh-CN':['星期一','星期二','星期三','星期四','星期五','星期六','星期日'],
};
export function completeExploreSet(input:ExploreInput):ExploreResult|undefined{
 const text=[input.topic,...input.followups].join(' ').normalize('NFKC');
 const request=(input.followups.at(-1)||input.topic).normalize('NFKC');
 // A requested finite series bypasses model truncation and quota entirely.
 if(input.target==='fr'&&/numbers?|nombres?|chiffres?|数字|數字/i.test(request)&&/(?:\b1\s*(?:to|through|[-–—~]|到|至)\s*100\b|一到一百|one to (?:one )?hundred)/i.test(request)){
  const id='french-numbers-1-100' as const,source='https://www.academie-francaise.fr/questions-de-langue';
  return {learning_language:input.target,explanation_language:input.explanation,complete_set:{id,expected:100,count:100,source},
   items:Array.from({length:100},(_,index)=>{const n=index+1,start=Math.floor(index/20)*20+1;return {term:frenchNumber(n),learning_language:input.target,content_type:frenchNumber(n).includes(' ')?'expression' as const:'word' as const,short_meaning:`${n} · ${numberMeaning(n,input.explanation)}`,part_of_speech:input.explanation==='zh-CN'?'数词':'numeral',semantic_category:`${start}–${start+19}`,reference:id};}),
   directions:input.explanation==='zh-CN'?['在日常对话中使用数字','法语价格和时间的自然表达']:['Using numbers in everyday conversation','Natural expressions for prices and times']};
 }
 const implicit=/^(?:(?:the|french|english|spanish|chinese) )?(?:days of (?:the )?week|months of (?:the )?year|jours de la semaine|meses del año|月份|星期)$/i.test(request.trim());
 const complete=implicit||/十二|七天|一周|全部|完整|所有|\b(?:12|7|twelve|seven|all|complete|douze|doce|sept|siete|todos|tous)\b/i.test(request);
 if(!complete)return;
 const subject=/星座|zodiac|zodiaque|zod[ií]aco|signes? astrologiques?|\bmonths?\b|月份|\bmois\b|\bmeses\b|days of (?:the )?week|星期|一周|jours de la semaine|d[ií]as de la semana/i.test(request)?request:text;
 let names:Names,id:ExploreReference,source:string,label:string;
 const chinese=input.explanation==='zh-CN';
 if(/星座|zodiac|zodiaque|zod[ií]aco|signes? astrologiques?/i.test(subject)){
  // Astrological signs are not astronomical constellations or Chinese zodiac animals.
  if(/生肖|chinese zodiac|constellations?|星座天文|黄道十三|thirteen|13\s*(?:sign|星座)/i.test(text))return;
  names=signs;id='western-zodiac-12';source='https://en.wikipedia.org/wiki/Astrological_sign';label=chinese?'十二星座':'The twelve zodiac signs';
 }else if(/\bmonths?\b|月份|\bmois\b|\bmeses\b/i.test(subject)){
  names=months;id='calendar-months-12';source='https://en.wikipedia.org/wiki/Month';label=chinese?'十二个月份':'The twelve months';
 }else if(/days of (?:the )?week|星期|一周|jours de la semaine|d[ií]as de la semana/i.test(subject)){
  names=days;id='week-days-7';source='https://en.wikipedia.org/wiki/Names_of_the_days_of_the_week';label=chinese?'一周七天':'Days of the week';
 }else return;
 return {learning_language:input.target,explanation_language:input.explanation,
  complete_set:{id,expected:names.en.length,count:names[input.target].length,source},
  items:names[input.target].map((term,index)=>({term,learning_language:input.target,content_type:'word',short_meaning:names[input.explanation][index],semantic_category:label,reference:id,...(id==='western-zodiac-12'?{usage_note:chinese?'星座及相关性格描述属于文化与占星传统，并非经科学证实的人格特征。':'Zodiac personality descriptions belong to cultural and astrological traditions, not scientifically established personality traits.'}:{})})),
  directions:id==='western-zodiac-12'?(chinese?['日常聊天中如何谈论星座','表达生日与个人兴趣']:['Talking about zodiac signs in conversation','Talking about birthdays and personal interests']):(chinese?['日常对话中的自然表达','如何安排时间']:['Natural expressions in everyday conversation','Making plans together'])};
}
