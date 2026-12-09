import test from 'node:test';import assert from 'node:assert/strict';
import {beginSheetGesture,moveSheetGesture,releaseSheetGesture,sheetSwipe} from '../../src/lib/sheet-gesture.ts';
test('sheet distance threshold dismisses a deliberate slow drag but not a short drag',()=>{
 for(const distance of [35,70,99,100,130]){const g=beginSheetGesture('header',0,0,0);moveSheetGesture(g,0,distance,500);assert.equal(releaseSheetGesture(g,550),distance>=100);}
 assert.equal(sheetSwipe.distance,100);
});
test('a short fast flick needs sufficient distance and recent release velocity',()=>{
 for(const [distance,time,expected]of [[39,40,false],[50,60,true],[50,200,false],[75,90,true]]){const g=beginSheetGesture('header',0,0,0);moveSheetGesture(g,0,distance,time-10);assert.equal(releaseSheetGesture(g,time),expected);}
 const held=beginSheetGesture('header',0,0,0);moveSheetGesture(held,0,60,30);assert.equal(releaseSheetGesture(held,500),false);
});
test('horizontal or upward reading gestures can never transfer into dismissal later',()=>{
 for(const [x,y]of [[40,12],[0,-10]]){const g=beginSheetGesture('body',0,0,0);assert.equal(moveSheetGesture(g,x,y,20),'cancelled');assert.equal(moveSheetGesture(g,0,150,80),'cancelled');assert.equal(releaseSheetGesture(g,90),false);}
});
test('long-press body selection is protected while a held header can still drag',()=>{
 const content=beginSheetGesture('body',0,0,0);assert.equal(moveSheetGesture(content,0,10,400),'cancelled');
 const header=beginSheetGesture('header',0,0,0);assert.equal(moveSheetGesture(header,0,110,600),'dragging');assert.equal(releaseSheetGesture(header,650),true);
});
test('dragging back never translates above rest and an uncommitted tap never dismisses',()=>{
 const g=beginSheetGesture('header',0,0,0);moveSheetGesture(g,0,60,100);moveSheetGesture(g,0,-40,200);assert.equal(g.distance,0);assert.equal(releaseSheetGesture(g,210),false);
 const tap=beginSheetGesture('header',0,0,0);moveSheetGesture(tap,0,4,20);assert.equal(releaseSheetGesture(tap,25),false);
});
test('re-grabbing a returning sheet preserves offset without inventing velocity',()=>{
 const g=beginSheetGesture('header',10,20,0,30);moveSheetGesture(g,10,40,100);assert.equal(g.distance,50);assert.equal(releaseSheetGesture(g,250),false);
});
