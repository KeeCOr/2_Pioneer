import test from 'node:test';
import assert from 'node:assert/strict';
import { readLobbySave } from './lobbySave.js';

const save={saveVersion:'1.2',savedAt:'2026-11-06T15:00:00Z',gs:{gold:123,gems:3,ships:[{id:1,type:'rowboat',name:'내 배',x:46,y:40}],crew:[]}};
const storage=raw=>({getItem:()=>raw});
test('기록 없는 로비는 이어하기를 제공하지 않고 저장을 쓰지 않는다',()=>{
 assert.equal(readLobbySave(storage(null),['rowboat']).kind,'missing');
});
test('로비 조회는 항해·자원·저장시각을 변경하지 않고 기존 저장을 보존한다',()=>{
 const raw=JSON.stringify(save),result=readLobbySave(storage(raw),['rowboat']);
 assert.equal(result.kind,'valid');assert.equal(result.shipCount,1);
 assert.equal(result.savedAt,save.savedAt);assert.deepEqual(result.data,save);
 assert.equal(JSON.stringify(result.data),raw);
});
test('구버전1.1은 유지하고 손상·미지원 버전·알 수 없는 선종은 로비에서 막는다',()=>{
 assert.equal(readLobbySave(storage(JSON.stringify({...save,saveVersion:'1.1'})),['rowboat']).kind,'valid');
 for(const raw of ['{bad','null',JSON.stringify({...save,saveVersion:'99'}),JSON.stringify({...save,gs:{...save.gs,ships:[]}})])assert.equal(readLobbySave(storage(raw),['rowboat']).kind,'invalid');
 assert.equal(readLobbySave(storage(JSON.stringify(save)),['unknown']).kind,'invalid');
 for(const gs of [{...save.gs,crew:[null]},{...save.gs,activeQuests:null},{...save.gs,predictions:[null]},{...save.gs,purchasedInfo:null}])assert.equal(readLobbySave(storage(JSON.stringify({...save,gs})),['rowboat']).kind,'invalid');
});
test('저장소 접근 실패는 로비에서 처리하며 기존 기록 삭제를 시도하지 않는다',()=>{
 assert.equal(readLobbySave({getItem:()=>{throw Error('blocked');}},['rowboat']).kind,'unavailable');
});
