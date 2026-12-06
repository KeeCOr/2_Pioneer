import test from 'node:test';
import assert from 'node:assert/strict';
import {seaStyle,wakeStyle,wakeOpacity} from './seaPresentation.js';
test('rough seas change presentation; southern and northern seas have distinct tints',()=>{
 assert.ok(seaStyle('roughsea').drift > seaStyle('sunny').drift);
 assert.notEqual(seaStyle('sunny',60).tint,seaStyle('sunny',30).tint);
});
test('large fast ships leave wider longer wakes with bounded strength',()=>{
 const small=wakeStyle(25,.014),large=wakeStyle(300,.08);
 assert.ok(large.beam>small.beam);assert.ok(large.length>small.length);
 assert.ok(wakeStyle(1e9,1e9).strength<=.75);
});
test('a stopped ship trail fades with elapsed presentation time without going negative',()=>{
 assert.equal(wakeOpacity(0,8),1);assert.equal(wakeOpacity(4,8),.5);
 assert.equal(wakeOpacity(10,8),0);assert.equal(wakeOpacity(-1,8),1);
});
