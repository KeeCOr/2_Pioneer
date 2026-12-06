import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSaleNetReceipts } from '../src/telemetry/followupMetrics.js';

const event = (event_name, params, overrides = {}) => ({
  event_name,
  actor_type: 'human',
  environment: 'playtest',
  event_id: `${event_name}-${Math.random()}`,
  params,
  ...overrides,
});

test('summarizeSaleNetReceipts reports successful human sell receipts by transaction', () => {
  const result = summarizeSaleNetReceipts([
    event('trade_committed', { direction: 'sell', gold_delta: 900, resource_id: 'wool' }),
    event('trade_committed', { direction: 'buy', gold_delta: -200, resource_id: 'wool' }),
    event('trade_committed', { direction: 'sell', gold_delta: 300, resource_id: 'silk' }),
    event('trade_committed', { direction: 'sell', gold_delta: 999, resource_id: 'wool' }, { actor_type: 'automation' }),
  ]);

  assert.deepEqual(result, {
    numerator: 1200,
    denominator: 2,
    sample_count: 2,
    value: 600,
    unit: 'gold/transaction',
  });
});

test('summarizeSaleNetReceipts returns null rather than a fabricated zero for no eligible sales', () => {
  const result = summarizeSaleNetReceipts([
    event('trade_committed', { direction: 'buy', gold_delta: -200, resource_id: 'wool' }),
  ]);

  assert.deepEqual(result, {
    numerator: 0,
    denominator: 0,
    sample_count: 0,
    value: null,
    unit: 'gold/transaction',
  });
});
