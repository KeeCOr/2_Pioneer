import test from 'node:test';
import assert from 'node:assert/strict';
import * as quest from './beginnerQuest.js';

test('구버전 저장의 항해 위치에 맞춰 선택형 도움말을 복원하고 완료 횟수를 만들지 않는다', () => {
  const restored = quest.restoreBeginnerQuest({ ships: [{ id: 4, isMoving: true, cargo: { 양털: 2 } }] });
  assert.equal(restored.step, 2);
  assert.equal(restored.departedShipId, 4);
  assert.equal(restored.legacy, true);
  assert.equal(restored.guidanceHidden, true);
  const existing = { step: 5, reasonSaved: true, guidanceHidden: false };
  assert.equal(quest.restoreBeginnerQuest({ beginnerQuest: existing }), existing);
});

test('초반 정보의 대상은 해금된 항구와 거래 가능한 상품으로 제한한다', () => {
  const targets = quest.getBeginnerInfoScope({ ports: { lisbon: {}, london: {}, dubai: {} }, unlocked: key => key !== 'dubai', resources: ['양털', '비단'], tradeable: res => res === '양털' });
  assert.deepEqual(targets.portKeys, ['lisbon', 'london']);
  assert.deepEqual(targets.resources, ['양털']);
});

test('현재 목표는 실제 출항과 투자 이유 기록 상태를 반영한다', () => {
  assert.match(quest.getBeginnerObjective({ step: 2 }), /출항/);
  assert.match(quest.getBeginnerObjective({ step: 2, departedShipId: 1 }), /항해 중/);
  assert.match(quest.getBeginnerObjective({ step: 5 }), /투자 이유/);
  assert.match(quest.getBeginnerObjective({ step: 5, reasonSaved: true }), /매입/);
  assert.equal(quest.getBeginnerObjective({ step: 7 }), null);
});

test('안내를 접거나 다시 펴도 행동 없이 퀘스트를 완료하지 않는다', () => {
  const state = { step: 3, departedShipId: 1, guidanceHidden: true };
  assert.equal(quest.advanceBeginnerQuest(state, { type: 'guide-open' }), state);
  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(restored.guidanceHidden, true);
  const next = quest.advanceBeginnerQuest(restored, { type: 'sell', shipId: 1, total: 90, feeRate: 10 });
  assert.equal(next.step, 4);
  assert.equal(next.guidanceHidden, true);
  assert.equal(next.receipt.total, 90);
});

test('실제 행동을 순서대로 수행해야 일곱 단계를 완료한다', () => {
  let state;
  const act = event => { state = quest.advanceBeginnerQuest(state, event); };
  act({ type: 'sell', total: 400 });
  assert.equal(state.step, 0);
  act({ type: 'select' });
  act({ type: 'inspect' });
  act({ type: 'arrive', shipId: 1 });
  assert.equal(state.step, 2);
  act({ type: 'depart', shipId: 1 });
  act({ type: 'arrive', shipId: 2 });
  assert.equal(state.step, 2);
  act({ type: 'arrive', shipId: 1 });
  act({ type: 'sell', shipId: 1, total: 400, feeRate: 5 });
  assert.equal(state.step, 4);
  assert.equal(state.receipt.total, 400);
  act({ type: 'info' });
  act({ type: 'buy', shipId: 1 });
  assert.equal(state.step, 5);
  act({ type: 'reason' });
  act({ type: 'buy', shipId: 1 });
  assert.equal(state.step, 6);
  act({ type: 'depart', shipId: 2 });
  assert.equal(state.step, 6);
  act({ type: 'depart', shipId: 1 });
  assert.equal(state.step, 7);
  const done = state;
  act({ type: 'depart', shipId: 1 });
  assert.equal(state, done);
});

test('저장 복귀 후에도 투자 이유와 판매 내역을 유지한다', () => {
  const saved = JSON.parse(JSON.stringify({ step: 5, reasonSaved: true, receipt: { total: 400, feeRate: 5 } }));
  const next = quest.advanceBeginnerQuest(saved, { type: 'buy', shipId: 3 });
  assert.equal(next.step, 6);
  assert.equal(next.purchasedShipId, 3);
  assert.deepEqual(next.receipt, saved.receipt);
});

test('구버전 저장에는 빈 입문 과정을 제공하며 실패한 행동은 진행하지 않는다', () => {
  assert.equal(quest.advanceBeginnerQuest(undefined, { type: 'buy' }).step, 0);
  assert.equal(quest.advanceBeginnerQuest({ step: 3, departedShipId: 1 }, { type: 'sell', shipId: 1, total: 0 }).step, 3);
});

test('실제 출항과 도착은 추적하지만 저장 불러오기를 도착으로 처리하지 않는다', () => {
  const previous = { beginnerQuest: { step: 2 }, ships: [{ id: 1, isMoving: false }] };
  const sailing = quest.trackBeginnerVoyage(previous, { ...previous, ships: [{ id: 1, isMoving: true }] });
  assert.equal(sailing.beginnerQuest.departedShipId, 1);
  const arrived = quest.trackBeginnerVoyage(sailing, { ...sailing, ships: [{ id: 1, isMoving: false }] });
  assert.equal(arrived.beginnerQuest.step, 3);
  const loaded = JSON.parse(JSON.stringify(sailing));
  loaded.ships[0].isMoving = false;
  assert.equal(quest.trackBeginnerVoyage(sailing, loaded).beginnerQuest.step, 2);
});
