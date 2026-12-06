import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as review from '../src/decisionReview.js';
import { getBuyTotal, getSellTotal } from '../src/trade.js';
import { applyPlayerTradeImpact } from '../src/marketPrices.js';

const app = fs.readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
const sellCode = app.slice(app.indexOf('  const doBuy ='), app.indexOf('  const refuel ='));
const marketProbe = app.indexOf('const elapsed = Math.floor((Date.now() - lastMarketEvent) / 1000);');
const marketCode = app.slice(app.lastIndexOf('  useEffect(() => {', marketProbe), app.indexOf('  // ── 세금', marketProbe));
const wool = '양털', wine = '와인';
const turnAt = 3_600_001;
const startingPrices = { lisbon: { [wool]: 100, [wine]: 90 }, london: { [wool]: 110, [wine]: 95 } };
const prediction = (id, overrides = {}) => ({
  id, paidCost: 300, direction: 'down', targetPort: 'lisbon', targetPortName: '리스본', resource: wool,
  applied: false, hit: null, mag: 90, accuracy: .75, turnsUntil: 1, turnsRemaining: 1, ...overrides,
});
const entry = (...ids) => ({ id: 76, text: '실제 일지의 근거', linkedPredictionIds: ids });
const noop = () => {};
const evidence = fixture => fixture.state.decisionJournal[0]?.predictionEvidence ?? [];
function setup(pending = [prediction(41)], startingJournal = [entry(...pending.map(item => item.id))]) {
  const clock = { now: turnAt };
  const stateRef = { current: {
    gold: 1000, gems: 0, ships: [{ id: 1, type: 'rowboat', port: 'lisbon', x: 0, y: 0, isMoving: false, cargo: { [wool]: 8, [wine]: 1 } }],
    crew: [], predictions: pending, decisionJournal: startingJournal, activeQuests: [], activeDeliveries: [], totalEarned: 0, taxLevel: 1,
  } };
  let prices = structuredClone(startingPrices), sampled = 0, scheduled, counter = 0;
  const telemetry = { requests: [], accepted: [], rejected: [] };
  const random = () => { sampled++; return .25; };
  const math = Object.create(Math, { random: { value: random } });
  const env = {
    ...review,
    applyPredictionMarketTick: (...args) => review.applyPredictionMarketTick(args[0], args[1], { ...args[2], random }),
    Math: math, Date: { now: () => clock.now },
    paused: false, lastMarketEvent: 0, MARKET_EVENT_INTERVAL_SECONDS: 3600,
    useEffect: callback => callback(), setInterval: callback => { scheduled = callback; }, clearInterval: noop,
    applyMajorMarketEvent: actual => ({ prices: actual, impacts: [] }), applyPlayerTradeImpact,
    gsRef: stateRef, useCallback: callback => callback,
    setGs: update => { stateRef.current = update(stateRef.current); },
    setGsRaw: update => { stateRef.current = update(stateRef.current); },
    setPrices: update => { prices = update(prices); }, setPriceHistory: noop,
    setLastMarketEvent: noop, setNextMarketEvent: noop, appendPriceHistorySnapshot: noop, generateQuests: () => [], saveGame: noop,
    portOf: ship => ship.port, addLog: noop, getBuyTotal, getSellTotal,
    calcStats: () => ({ tradePct: 0, capacity: 20 }), calcBuyPrice: price => price, calcSellPrice: price => price, getFeeRate: () => 10,
    cargoN: ship => Object.values(ship.cargo).reduce((sum, item) => sum + item, 0),
    RESOURCES: { [wool]: { icon: 'wool' }, [wine]: { icon: 'wine' } }, EARN_MILESTONES: [],
    updateBeginnerQuest: state => state, pioneerAudio: { play: noop }, setTradeDone: noop, setTimeout: noop, setBigTradePopup: noop,
    setDailyGoals: update => update([]),
    telemetryRef: { current: {
      request(...args) { const id = 'trade-' + ++counter; telemetry.requests.push({ id, args }); return id; },
      trade(...args) { telemetry.accepted.push(args); },
      reject(...args) { telemetry.rejected.push(args); },
    } },
  };
  return {
    get state() { return stateRef.current; },
    get prices() { return prices; },
    get sampled() { return sampled; },
    telemetry,
    replay() { stateRef.current = JSON.parse(JSON.stringify(stateRef.current)); counter = 0; },
    expirePrediction() { stateRef.current = { ...stateRef.current, predictions: [] }; },
    tick() { clock.now = turnAt; new Function('env', `with(env){${marketCode}}`)(env); assert.equal(typeof scheduled, 'function'); scheduled(); },
    rendered() { return { state: stateRef.current, prices }; },
    sell(port = 'lisbon', resource = wool, quantity = 2, acceptedAt = turnAt + 3000, rendered = null) {
      clock.now = acceptedAt;
      const ship = stateRef.current.ships[0];
      stateRef.current = { ...stateRef.current, ships: [{ ...ship, port }] };
      Object.assign(env, { cur: rendered?.state.ships[0] ?? stateRef.current.ships[0],
        gs: rendered?.state ?? stateRef.current, prices: rendered?.prices ?? prices, portKey: port });
      new Function('env', `with(env){${sellCode};return doSell;}`)(env)(resource, quantity);
    },
  };
}

test('real market interval captures the paid prediction and accepted 100→20 clamped market price', () => {
  const fixture = setup();
  assert.equal(review.reviewDecision(fixture.state.decisionJournal[0], fixture.state.predictions).state, 'pending');
  fixture.tick();
  assert.equal(fixture.sampled, 1);
  assert.equal(fixture.prices.lisbon[wool], 20);
  assert.equal(fixture.state.predictions[0].hit, true);
  assert.deepEqual(evidence(fixture).map(({ predictionId, paidCost, direction, portKey, resource, marketPriceBefore, marketPriceAfter, hit, appliedAt }) =>
    ({ predictionId, paidCost, direction, portKey, resource, marketPriceBefore, marketPriceAfter, hit, appliedAt })), [{
    predictionId: 41, paidCost: 300, direction: 'down', portKey: 'lisbon', resource: wool,
    marketPriceBefore: 100, marketPriceAfter: 20, hit: true, appliedAt: turnAt,
  }]);
});

test('real accepted later matching sale retains actual request, quantity, fee and net once across reload', () => {
  const fixture = setup();
  fixture.tick();
  fixture.sell();
  assert.deepEqual(fixture.telemetry.accepted.map(row => [row[0], row[4], row[5], row[6]]), [['sell', 2, 36, 'trade-1']]);
  assert.equal(fixture.state.gold, 1036);
  assert.equal(fixture.state.ships[0].cargo[wool], 6);
  const receipt = evidence(fixture)[0]?.saleReceipt;
  assert.ok(receipt?.receiptId);
  assert.deepEqual({ requestId: receipt.requestId, quantity: receipt.quantity, unitPrice: receipt.unitPrice,
    feeRate: receipt.feeRate, netProceeds: receipt.netProceeds, portKey: receipt.portKey, resource: receipt.resource },
    { requestId: 'trade-1', quantity: 2, unitPrice: 20, feeRate: 10, netProceeds: 36, portKey: 'lisbon', resource: wool });
  fixture.replay();
  fixture.sell('lisbon', wool, 1, turnAt + 4000);
  assert.deepEqual(JSON.parse(JSON.stringify(evidence(fixture)[0].saleReceipt)), receipt);
  assert.equal(fixture.state.gold, 1054);
});

test('purchase price evidence remains readable after current prediction retention expires, and never backfills a sale', () => {
  const fixture = setup();
  fixture.sell('lisbon', wool, 1, turnAt - 100);
  fixture.tick();
  assert.equal(evidence(fixture).length, 1);
  assert.equal(evidence(fixture)[0].saleReceipt ?? null, null);
  fixture.replay();
  fixture.expirePrediction();
  fixture.sell();
  assert.equal(evidence(fixture)[0].marketPriceAfter, 20);
  assert.equal(evidence(fixture)[0].saleReceipt ?? null, null);
  assert.equal(review.reviewDecision(fixture.state.decisionJournal[0], fixture.state.predictions).state, 'hit');
});

test('a sale from a pending render cannot borrow a market proof queued before its commit', () => {
  const fixture = setup([prediction(41, { mag: 20 })]);
  const pending = fixture.rendered();
  fixture.tick();
  assert.equal(evidence(fixture)[0].marketPriceAfter, 80);

  fixture.sell('lisbon', wool, 1, turnAt + 3000, pending);
  assert.equal(fixture.state.gold, 1090, 'the accepted sale uses its original rendered quote');
  assert.equal(fixture.state.ships[0].cargo[wool], 7);
  assert.equal(evidence(fixture)[0].saleReceipt ?? null, null);
  assert.equal(fixture.prices.lisbon[wool], 79, 'the same accepted sale still changes the live quote');

  fixture.sell('lisbon', wool, 1, turnAt + 4000);
  const receipt = evidence(fixture)[0].saleReceipt;
  assert.equal(receipt.requestId, 'trade-2');
  assert.equal(receipt.unitPrice, 79, 'a fresh observation can link after legitimate market impact');
  assert.equal(fixture.telemetry.accepted.length, 2);
});

test('later accepted other-port and other-resource sales leave the actual observation unlinked', () => {
  const fixture = setup();
  fixture.tick();
  fixture.sell('london', wool);
  fixture.sell('lisbon', wine, 1);
  assert.equal(fixture.telemetry.accepted.length, 2);
  assert.equal(evidence(fixture).length, 1);
  assert.equal(evidence(fixture)[0].saleReceipt ?? null, null);
});

test('same-pair overlaps keep real price mutations without arbitrarily assigning the later sale', () => {
  for (const direction of ['up', 'down']) {
    const fixture = setup([prediction(41, { mag: 16 }), prediction(42, { direction, mag: 9 })]);
    fixture.tick();
    assert.equal(fixture.sampled, 2);
    const expected = direction === 'up' ? 93 : 75;
    assert.equal(fixture.prices.lisbon[wool], expected);
    fixture.sell();
    assert.equal(fixture.telemetry.accepted.length, 1);
    assert.deepEqual(evidence(fixture).map(row => [row.predictionId, row.marketPriceBefore, row.marketPriceAfter, row.ambiguous, row.saleReceipt ?? null]),
      [[41, 100, 84, true, null], [42, 84, expected, true, null]]);
  }
});

test('free, unknown-cost and legacy applied entries cannot acquire a nearest unrelated sale', () => {
  const fixture = setup([prediction(41, { paidCost: 0 }), prediction(42, { paidCost: undefined }),
    prediction(43, { applied: true, hit: true })]);
  fixture.tick();
  fixture.sell();
  assert.equal(fixture.telemetry.accepted.length, 1);
  assert.deepEqual(evidence(fixture), []);
  assert.equal(review.reviewDecision(fixture.state.decisionJournal[0], fixture.state.predictions).hits, 3);
});

test('a malformed future evidence field does not interrupt the real tick or invent missing prediction IDs', () => {
  const malformed = { ...entry(41), predictionEvidence: { futureVersion: 2 } };
  const journal = [malformed, entry(42), entry(undefined, 0, '')];
  const fixture = setup([
    prediction(41), prediction(42, { targetPort: 'london' }),
    prediction(undefined, { resource: wine }), prediction(0, { resource: wine }), prediction('', { resource: wine }),
  ], journal);
  fixture.tick();
  assert.equal(fixture.sampled, 5, 'market resolution still visits every due prediction');
  assert.equal(fixture.state.decisionJournal[0], malformed);
  assert.equal(fixture.state.decisionJournal[1].predictionEvidence[0].predictionId, 42);
  assert.equal(fixture.state.decisionJournal[2].predictionEvidence, undefined);
  assert.deepEqual(review.describePredictionEvidence(malformed, fixture.state.predictions), { rows: [], unknown: 1 });
});
