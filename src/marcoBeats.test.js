import test from 'node:test';
import assert from 'node:assert/strict';
import { getMarcoBeats } from './marcoBeats.js';
import { advanceBeginnerQuest } from './beginnerQuest.js';

test('대화 읽기는 퀘스트 행동을 대신하지 않고 출항 전후에 맞는 안내를 고른다', () => {
  const before = { step: 2 };
  const underway = { step: 2, departedShipId: 1 };
  assert.match(getMarcoBeats(before).join(' '), /목적지 확정/);
  assert.match(getMarcoBeats(underway).join(' '), /이동 중/);
  assert.equal(advanceBeginnerQuest(before, { type: 'dialogue-next' }), before);
  assert.deepEqual(before, { step: 2 });
});

test('투자 이유를 저장한 뒤에는 중복 기록 대신 매입 하나만 안내한다', () => {
  const state = { step: 5, reasonSaved: true };
  const lines = getMarcoBeats(state);
  assert.equal(lines.length, 1);
  assert.match(lines[0], /매입/);
  assert.doesNotMatch(lines[0], /남겨보세요/);
  assert.deepEqual(state, { step: 5, reasonSaved: true });
});
