import test from 'node:test';import assert from 'node:assert/strict';
import {reviewScrollPlan,reviewScrollSpace} from '../../src/lib/review-viewport.ts';
const reviewScrollTarget=input=>reviewScrollPlan(input).scrollTop;
const box=(top,height)=>({top,height,bottom:top+height});
test('short pages add their true underflow plus the missing scroll range, without permanent padding',()=>{
 assert.equal(reviewScrollSpace(640,760,40),161);assert.equal(reviewScrollSpace(1200,760,40),0);assert.equal(reviewScrollSpace(640,760,0),0);
});
test('a short expanded card centres in the space below the header and above navigation',()=>{
 assert.equal(reviewScrollTarget({card:box(260,400),top:80,bottom:740,scrollTop:0}),50);
});
test('a tall title does not prevent the answer and ratings from being centred together',()=>{
 assert.equal(reviewScrollTarget({card:box(60,1000),answer:box(600,100),ratings:box(900,60),top:80,bottom:740,scrollTop:200}),570);
});
test('a tall answer aligns the rating controls rather than clipping both ends of the card',()=>{
 assert.equal(reviewScrollTarget({card:box(200,1300),answer:box(400,800),ratings:box(1400,60),top:80,bottom:620,scrollTop:20}),860);
});
test('advance starts at the next card and never scrolls beyond the top or into a closed viewport',()=>{
 assert.equal(reviewScrollTarget({card:box(-200,300),top:80,bottom:740,scrollTop:500,next:true}),220);
 assert.equal(reviewScrollTarget({card:box(0,300),top:80,bottom:740,scrollTop:0}),0);
 assert.equal(reviewScrollPlan({card:box(0,300),top:80,bottom:740,scrollTop:0}).spaceBefore,260);
 assert.equal(reviewScrollTarget({card:box(0,300),top:80,bottom:100,scrollTop:250}),250);
});
