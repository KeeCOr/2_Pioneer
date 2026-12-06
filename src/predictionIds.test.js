import test from 'node:test';
import assert from 'node:assert/strict';
import * as ids from './predictionSignals.js';
import { reviewDecision } from './decisionReview.js';

test('저장 복귀 후 생성한 예측이 기존 판단의 결과를 바꾸지 않는다', () => {
  assert.equal(typeof ids.createPredictionIdGenerator, 'function');
  const saved = JSON.parse(JSON.stringify({
    predictions: [{ id: 1, applied: true, hit: true }],
    decisionJournal: [{ linkedPredictionIds: [1] }],
  }));
  const generator = ids.createPredictionIdGenerator();
  generator.restore(saved);
  const predictions = [...saved.predictions, { id: generator.next(), applied: false }];
  assert.equal(new Set(predictions.map(p => p.id)).size, 2);
  assert.equal(reviewDecision(saved.decisionJournal[0], predictions).state, 'hit');
  assert.equal(generator.next(), 3);
});

test('목록에서 사라져 판단 기록에만 남은 예측 ID도 재사용하지 않는다', () => {
  assert.equal(typeof ids.createPredictionIdGenerator, 'function');
  const generator = ids.createPredictionIdGenerator();
  generator.restore({ predictions: [{ id: 2 }], decisionJournal: [{ linkedPredictionIds: [10] }] });
  assert.equal(generator.next(), 11);
  generator.restore({ predictions: [{ id: 1 }] });
  assert.equal(generator.next(), 12);
});

test('예측과 판단 기록이 없는 구버전 저장도 불러올 수 있다', () => {
  assert.equal(typeof ids.createPredictionIdGenerator, 'function');
  const generator = ids.createPredictionIdGenerator();
  generator.restore({});
  assert.equal(generator.next(), 1);
});
