import test from 'node:test';
import assert from 'node:assert/strict';
import { traceTerrainContours, terrainDetailOpacity, terrainSpriteVisible, simplifyTerrainRing } from './terrainDetailGeometry.js';
import { FOLLOW_ZOOM } from './voyageMotion.js';

test('육지 윤곽은 외곽과 내해의 구멍을 따로 닫아 바다를 메우지 않는다',()=>{
 const mask=Uint8Array.from([1,1,1,1,0,1,1,1,1]);
 const loops=traceTerrainContours(mask,3,3);
 assert.equal(loops.length,2);
 const areas=loops.map(loop=>loop.reduce((sum,p,i)=>{const q=loop[(i+1)%loop.length];return sum+p[0]*q[1]-q[0]*p[1];},0)/2);
 assert.equal(areas.reduce((a,b)=>a+b,0),8);
 assert.ok(areas.some(a=>a<0));
});
test('서로 떨어진 섬은 연결하지 않고 원본 격자 경계 안에 유지한다',()=>{
 const loops=traceTerrainContours(Uint8Array.from([1,0,1,0,0,0]),3,2);
 assert.equal(loops.length,2);
 assert.ok(loops.flat().every(([x,y])=>x>=0&&x<=3&&y>=0&&y<=2));
 assert.equal(traceTerrainContours(new Uint8Array(6),3,2).length,0);
 assert.equal(traceTerrainContours(Uint8Array.from([1,0,0,1]),2,2).length,2);
});
test('선박 추적 배율부터 상세 지형을 섞고 최대24배에서는 상세 렌더러를 유지한다',()=>{
 assert.ok(terrainDetailOpacity(FOLLOW_ZOOM)>0&&terrainDetailOpacity(FOLLOW_ZOOM)<1);
 assert.equal(terrainDetailOpacity(4),1);
 assert.equal(terrainDetailOpacity(24),1);
});
test('보이지 않는 상세 스프라이트는 그리지 않고 가장자리 걸친 것은 유지한다',()=>{
 assert.equal(terrainSpriteVisible(500,100,20,300,200),false);
 assert.equal(terrainSpriteVisible(-5,100,20,300,200),true);
});
test('해안 단순화는 긴 직선의 계단 샘플을 줄이면서 사각형 경계를 유지한다',()=>{
 const mask=new Uint8Array(100).fill(1),ring=traceTerrainContours(mask,10,10)[0];
 const simplified=simplifyTerrainRing(ring);
 assert.ok(simplified.length<ring.length);
 assert.ok(simplified.every(([x,y])=>(x===0||x===10||y===0||y===10)));
 assert.ok(simplified.length>=4);
});
