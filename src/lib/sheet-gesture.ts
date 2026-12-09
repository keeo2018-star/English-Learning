/** Mutable, DOM-free gesture state. Rendering stays outside React's update loop. */
export const sheetSwipe={distance:100,flickDistance:40,velocity:.65,slop:8,velocityWindow:100,selectionDelay:300,animation:180} as const;
export type SheetGesture={source:'header'|'body';phase:'pending'|'dragging'|'cancelled';x:number;y:number;started:number;offset:number;distance:number;samples:{time:number;distance:number}[]};
export function beginSheetGesture(source:SheetGesture['source'],x:number,y:number,time:number,offset=0):SheetGesture{
 return{source,phase:'pending',x,y,started:time,offset,distance:offset,samples:[{time,distance:offset}]};
}
export function moveSheetGesture(gesture:SheetGesture,x:number,y:number,time:number){
 if(gesture.phase==='cancelled')return gesture.phase;
 const dy=y-gesture.y,dx=Math.abs(x-gesture.x);
 if(gesture.phase==='pending'){
  if(gesture.source==='body'&&time-gesture.started>sheetSwipe.selectionDelay||dy< -4||dx>Math.max(sheetSwipe.slop,Math.abs(dy)*1.2)){gesture.phase='cancelled';return gesture.phase;}
  if(dy<sheetSwipe.slop||dy<dx*1.2)return gesture.phase;
  gesture.phase='dragging';
 }
 gesture.distance=Math.max(0,gesture.offset+dy);
 gesture.samples.push({time,distance:gesture.distance});
 gesture.samples=gesture.samples.filter(sample=>sample.time>=time-sheetSwipe.velocityWindow);
 return gesture.phase;
}
export function releaseSheetGesture(gesture:SheetGesture,time:number){
 if(gesture.phase!=='dragging')return false;
 const recent=gesture.samples.filter(sample=>sample.time>=time-sheetSwipe.velocityWindow),first=recent[0];
 const velocity=first&&time>first.time?(gesture.distance-first.distance)/(time-first.time):0;
 return gesture.distance>=sheetSwipe.distance||gesture.distance>=sheetSwipe.flickDistance&&velocity>=sheetSwipe.velocity;
}
