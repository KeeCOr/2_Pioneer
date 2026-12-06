import test from 'node:test';
import assert from 'node:assert/strict';
import { getVoyagePreview } from './voyagePreview.js';

test('항로 비교는 수수료 포함 수령액 차이를 계산하며 매입 순이익으로 표시하지 않는다', () => {
  const result = getVoyagePreview({ cargo: { 양털: 8 }, currentPrices: { 양털: 50 }, destinationPrices: { 양털: 80 }, feeRate: 10, route: [{ x: 0, y: 0 }, { x: 3, y: 4 }], speed: 0.01, fuel: 90, hull: 90 });
  assert.equal(result.proceeds, 576);
  assert.equal(result.localProceeds, 360);
  assert.equal(result.saleDifference, 216);
  assert.equal(result.seconds, 120);
  assert.equal(result.expectedProfit, undefined);
});

test('연료·내구 경고와 빈 화물을 구분하고 입력을 바꾸지 않는다', () => {
  const input = { cargo: {}, currentPrices: {}, destinationPrices: {}, route: [], speed: 0, fuel: 10, hull: 20 };
  const before = JSON.stringify(input);
  const result = getVoyagePreview(input);
  assert.equal(result.proceeds, 0);
  assert.equal(result.seconds, null);
  assert.equal(result.warnings.length, 2);
  assert.equal(JSON.stringify(input), before);
});
