import test from 'node:test';
import assert from 'node:assert/strict';
import * as practice from './tradePractice.js';

test('이유를 남긴 매입만 시세 사건으로 진행하고 판매 수수료를 손익에 포함한다', () => {
  let state = practice.createTradePractice();
  assert.equal(practice.advanceTradePractice(state, { type: 'reveal' }), state);
  assert.equal(practice.advanceTradePractice(state, { type: 'decide', choice: 'buy', reason: ' ' }), state);
  state = practice.advanceTradePractice(state, { type: 'decide', choice: 'buy', reason: '주문 증가 소식을 근거로 양털을 산다' });
  assert.equal(state.gold, 400);
  assert.equal(state.cargo, 1);
  state = practice.advanceTradePractice(state, { type: 'reveal' });
  assert.equal(state.phase, 'sell');
  assert.equal(state.price, 131);
  state = practice.advanceTradePractice(state, { type: 'sell' });
  assert.equal(state.gold, 517);
  assert.equal(state.profit, 17);
  assert.equal(state.proceeds, 117);
  assert.equal(state.cargo, 0);
  assert.equal(practice.advanceTradePractice(state, { type: 'sell' }), state);
});

test('반대 사건에서는 실제 손실과 빗나간 예측을 보여준다', () => {
  let state = practice.createTradePractice('supply');
  state = practice.advanceTradePractice(state, { type: 'decide', choice: 'buy', reason: '소문을 믿고 소량 매입' });
  state = practice.advanceTradePractice(state, { type: 'reveal' });
  state = practice.advanceTradePractice(state, { type: 'sell' });
  assert.equal(state.price, 80);
  assert.equal(state.profit, -28);
  assert.equal(state.forecastHit, false);
});

test('관망은 비용이나 화물을 만들지 않고 비교 손익만 보여준다', () => {
  let state = practice.createTradePractice('supply');
  state = practice.advanceTradePractice(state, { type: 'decide', choice: 'hold', reason: '출처가 불확실해 관망' });
  state = practice.advanceTradePractice(state, { type: 'reveal' });
  assert.equal(state.phase, 'review');
  assert.equal(state.gold, 500);
  assert.equal(state.profit, 0);
  assert.equal(state.alternativeProfit, -28);
});

test('저장한 중간 연습을 불러와도 본게임 자원과 기록은 변하지 않는다', () => {
  const game = { gold: 10, predictions: [], beginnerQuest: { step: 5 }, ships: [{ cargo: { 양털: 2 } }] };
  const before = JSON.stringify(game);
  let state = practice.advanceTradePractice(practice.createTradePractice(), { type: 'decide', choice: 'buy', reason: '소량 시험' });
  const saved = JSON.parse(JSON.stringify({ ...game, tradePractice: state }));
  state = practice.advanceTradePractice(saved.tradePractice, { type: 'reveal' });
  state = practice.advanceTradePractice(state, { type: 'sell' });
  assert.equal(state.phase, 'review');
  assert.equal(JSON.stringify(game), before);
  assert.equal(saved.gold, 10);
  assert.equal(saved.beginnerQuest.step, 5);
  assert.deepEqual(saved.predictions, []);
});
