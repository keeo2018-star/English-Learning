export type PopoverRect={left:number;right:number;top:number;bottom:number};
/** Keep automatic translations outside the selected sentence where practical.
 * The extra selection clearance leaves room for native touch handles / copy menu.
 * Does not mutate the browser's Selection or block its native gesture. */
export function quickPopoverPosition(bounds:PopoverRect,anchor:PopoverRect,sentence:PopoverRect,size:{width:number;height:number},manual=false){
 const inset=8,left=bounds.left+inset,right=bounds.right-inset,top=bounds.top+inset,bottom=bounds.bottom-inset;
 const width=Math.max(0,Math.min(size.width,right-left)),x=Math.max(left,Math.min(anchor.left,right-width));
 const desired=Math.min(size.height,bottom-top);
 if(manual){return{left:x,top:Math.max(top,Math.min(anchor.bottom+12,bottom-desired)),maxHeight:Math.max(0,bottom-top)};}
 const below=Math.max(top,anchor.bottom+24,sentence.bottom+12),above=Math.min(bottom,anchor.top-60,sentence.top-12);
 if(bottom-below>=desired)return{left:x,top:below,maxHeight:bottom-below};
 if(above-top>=desired)return{left:x,top:above-desired,maxHeight:above-top};
 // A tall paragraph can fill the viewport. Prefer the largest free interval
 // around the actual selection, with internal scrolling only as a last resort.
 const lower=Math.max(top,anchor.bottom+24),upper=Math.min(bottom,anchor.top-60),lowerSpace=Math.max(0,bottom-lower),upperSpace=Math.max(0,upper-top);
 return lowerSpace>=upperSpace?{left:x,top:Math.min(bottom,lower),maxHeight:lowerSpace}:{left:x,top:Math.max(top,upper-Math.min(desired,upperSpace)),maxHeight:upperSpace};
}
