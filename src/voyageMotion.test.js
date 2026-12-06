import test from 'node:test';
import assert from 'node:assert/strict';
import { interpolateVessel, easeCamera, FOLLOW_ZOOM } from './voyageMotion.js';

test('표시용 선박 보간은 실제 항해 상태를 수정하지 않고 구간 안에 머문다', () => {
 const a={x:10,y:20}, b={x:12,y:24};
 assert.deepEqual(interpolateVessel(a,b,150),{x:11,y:22});
 assert.deepEqual(interpolateVessel(a,b,900),b);
 assert.deepEqual(a,{x:10,y:20});
});
test('추적 카메라는 목적지를 넘지 않고 이동하며 좁은 배율을 강요하지 않는다',()=>{
 const a={x:0,y:0,zoom:1.4},b={x:-100,y:-50,zoom:FOLLOW_ZOOM};
 assert.deepEqual(easeCamera(a,b,0),a);
 const c=easeCamera(a,b,100);
 assert.ok(c.x<0&&c.x>-100&&c.zoom>1.4&&c.zoom<FOLLOW_ZOOM);
 assert.ok(FOLLOW_ZOOM<5);
});
