import test from 'node:test';
import assert from 'node:assert/strict';
import {quickPopoverPosition} from '../../src/lib/quick-popover.ts';
const area={left:0,right:390,top:90,bottom:740},size={width:288,height:180};
test('quick translation avoids the complete sentence and navigation',()=>{
 const anchor={left:120,right:200,top:400,bottom:420},sentence={left:20,right:360,top:380,bottom:460};
 const p=quickPopoverPosition(area,anchor,sentence,size);
 assert.ok(p.top>=sentence.bottom+12);assert.ok(p.top+size.height<=area.bottom-8);assert.ok(p.left+size.width<=382);
});
test('bottom-edge selections place translation above native menu clearance',()=>{
 const rect={left:350,right:380,top:690,bottom:715},p=quickPopoverPosition(area,rect,rect,size);
 assert.ok(p.top+size.height<=rect.top-60);assert.ok(p.left>=8);assert.ok(p.left+size.width<=382);
});
test('tall paragraphs and narrow viewports use a bounded free interval',()=>{
 for(const width of [320,375,390,430]){
  const bounds={...area,right:width},anchor={left:width-40,right:width-10,top:360,bottom:380},paragraph={left:10,right:width-10,top:100,bottom:730};
  const p=quickPopoverPosition(bounds,anchor,paragraph,size);assert.ok(p.left>=8);assert.ok(p.left+size.width<=width-8);assert.ok(p.maxHeight>=0);
  assert.ok(p.top>=anchor.bottom+24||p.top+Math.min(p.maxHeight,size.height)<=anchor.top-60);
 }
});
test('manual translation remains visible in a keyboard-sized viewport',()=>{
 const bounds={...area,bottom:360},anchor={left:10,right:100,top:600,bottom:620};
 const p=quickPopoverPosition(bounds,anchor,anchor,size,true);assert.ok(p.top>=98);assert.ok(p.top+size.height<=352);
});

import {contextualSelection} from '../../src/lib/quick-translation.ts';
test('explicit AI context retains selected phrase and saved sense within the server limit',()=>{
 const text='A '.repeat(200)+'take stock of'+' our work'.repeat(40),result=contextualSelection(text,'take stock of',{word:'assess',meaning:'评估'.repeat(200)});
 assert.ok(result.length<=500);assert.ok(result.includes('take stock of'));assert.ok(result.includes('saved meaning: 评估'));
});

test('offscreen selection geometry never pushes the popup beyond viewport bounds',()=>{
 for(const y of [-200,900]){const rect={left:120,right:200,top:y,bottom:y+20},p=quickPopoverPosition(area,rect,rect,size);assert.ok(p.top>=area.top+8);assert.ok(p.top+Math.min(p.maxHeight,size.height)<=area.bottom-8);}
});
