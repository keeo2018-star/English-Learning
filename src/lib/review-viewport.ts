type Box={top:number;bottom:number;height:number};
export function reviewScrollSpace(contentEnd:number,viewportHeight:number,desired:number){
 return desired>1?Math.max(0,Math.ceil(desired+viewportHeight-contentEnd)+1):0;
}
export function reviewScrollPlan({card,answer,ratings,top,bottom,scrollTop,next=false}:{card:Box;answer?:Box;ratings?:Box;top:number;bottom:number;scrollTop:number;next?:boolean}){
 const height=Math.max(0,bottom-top);
 if(height<44)return {scrollTop,spaceBefore:0};
 let delta:number;
 if(next)delta=card.top-top;
 else if(card.height<=height)delta=card.top-(top+(height-card.height)/2);
 else if(answer&&ratings&&ratings.bottom-answer.top<=height){
  const segment=ratings.bottom-answer.top;
  delta=answer.top-(top+(height-segment)/2);
 }else delta=(ratings?.bottom??card.bottom)-bottom;
 const desired=scrollTop+delta;
 return {scrollTop:Math.max(0,desired),spaceBefore:Math.max(0,-desired)};
}
