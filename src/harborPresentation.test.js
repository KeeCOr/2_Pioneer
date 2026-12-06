import test from 'node:test';
import assert from 'node:assert/strict';
import * as presentation from './harborPresentation.js';

const ports = { london: { x: 47, y: 32, harborX: 46.5, harborY: 34.8 }, bristol: { x: 46, y: 34, harborX: 43.8, harborY: 35.7 } };
test('입항은 실제 이동 중→정박 전환만 감지하고 정박·출항에는 재생하지 않는다', () => {
  const before = [{ id: 1, isMoving: true }];
  const after = [{ id: 1, isMoving: false, x: 43.8, y: 35.7 }];
  assert.deepEqual(presentation.getNewArrivals(before, after, ports), [{ shipId: 1, portKey: 'bristol' }]);
  assert.deepEqual(presentation.getNewArrivals(after, after, ports), []);
  assert.deepEqual(presentation.getNewArrivals(after, before, ports), []);
  assert.deepEqual(presentation.getNewArrivals([], after, ports), []);
});

test('가까운 항구가 겹쳐도 실제 도착 부두에 가장 가까운 항구를 고른다', () => {
  assert.equal(presentation.getNearestPortKey({ x: 43.8, y: 35.7 }, ports), 'bristol');
  assert.equal(presentation.getNearestPortKey({ x: 0, y: 0 }, ports), null);
});

test('선박 비교는 동일한 기본 성능 기준으로 속도·적재·승무원 증감을 계산한다', () => {
  const base = { baseSpeed: 0.014, baseCapacity: 25, maxCrew: 2 };
  const next = { baseSpeed: 0.007, baseCapacity: 80, maxCrew: 6 };
  const rows = presentation.getShipComparison(next, base);
  assert.deepEqual(rows.map(row => [row.value, row.delta]), [[50, -50], [80, 55], [6, 4]]);
  assert.equal(base.baseCapacity, 25);
});
