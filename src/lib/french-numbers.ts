// Metropolitan French cardinal spelling (traditional orthography). Deterministic
// coverage, not generated vocabulary or a claim about regional alternatives.
const fr=['zéro','un','deux','trois','quatre','cinq','six','sept','huit','neuf','dix','onze','douze','treize','quatorze','quinze','seize'];
const en=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
export function frenchNumber(n:number):string{
 if(!Number.isInteger(n)||n<1||n>100)throw Error('French reference range is 1–100.');
 if(n===100)return 'cent';if(n<17)return fr[n];if(n<20)return 'dix-'+fr[n-10];
 if(n>=80)return n===80?'quatre-vingts':'quatre-vingt-'+frenchNumber(n-80);
 if(n>=70)return n===71?'soixante et onze':'soixante-'+frenchNumber(n-60);
 const tens=['','','vingt','trente','quarante','cinquante','soixante'][Math.floor(n/10)],unit=n%10;
 return tens+(unit===0?'':unit===1?' et un':'-'+fr[unit]);
}
export function numberMeaning(n:number,language:'en'|'zh-CN'){
 if(language==='zh-CN'){const digits='零一二三四五六七八九';return n===100?'一百':n<10?digits[n]:(n<20?'':digits[Math.floor(n/10)])+'十'+(n%10?digits[n%10]:'');}
 if(n===100)return 'one hundred';if(n<20)return en[n];return ['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'][Math.floor(n/10)]+(n%10?'-'+en[n%10]:'');
}
