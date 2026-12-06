import test from 'node:test';
import assert from 'node:assert/strict';
import { getMarcoCue } from './marcoBeats.js';
import { advanceBeginnerQuest } from './beginnerQuest.js';

test('버튼 안내는 창 상태에 맞는 실제 조작 위치를 가리킨다',()=>{
 assert.match(getMarcoCue({step:0},'false:false:false',false).location,/오른쪽/);
 assert.match(getMarcoCue({step:0},'false:false:false',true).location,/아래/);
 assert.match(getMarcoCue({step:2},'false:true:false').selector,/confirm-route/);
 assert.match(getMarcoCue({step:3},'true:false:false').selector,/sell-all/);
 assert.match(getMarcoCue({step:5},'false:false:true').selector,/reason/);
});
test('위치 보기나 설명 읽기는 실제 퀘스트를 완료하지 않는다',()=>{
 const state={step:0};
 assert.equal(advanceBeginnerQuest(state,{type:'show-button'}),state);
 assert.equal(advanceBeginnerQuest(state,{type:'dialogue-next'}),state);
 assert.equal(advanceBeginnerQuest(state,{type:'select'}).step,1);
});
