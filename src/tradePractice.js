import { getBuyTotal, getSellTotal, TRADE_FEE_PCT } from './trade.js';
import { applyPlayerTradeImpact } from './marketPrices.js';

const CASES = {
  demand: {
    source: '항구 상인의 주문 소식', confidence: '출처를 확인한 정보',
    report: '새 원정 선단이 양털을 주문했습니다. 다음 시장 사건에서 양털 가격이 오를 것으로 예상됩니다.',
    factor: 1.3, explanation: '원정 선단의 주문 증가가 실제 수요로 이어져 양털 가격이 올랐습니다.',
  },
  supply: {
    source: '거리에서 들은 주문 소문', confidence: '추가 확인이 필요한 정보',
    report: '양털 주문이 늘어난다는 소문입니다. 다음 시장 사건에서 양털 가격이 오를 것으로 예상되지만 공급 소식은 확인되지 않았습니다.',
    factor: 0.8, explanation: '예상하지 못한 대규모 양털 입항으로 공급이 늘었습니다. 상승 소문과 반대로 가격이 내렸습니다.',
  },
};

export function getTradePracticeReport(caseId) {
  const { source, confidence, report } = CASES[caseId] || CASES.demand;
  return { source, confidence, report };
}

export function createTradePractice(caseId = 'demand') {
  return { version: 1, caseId: CASES[caseId] ? caseId : 'demand', phase: 'decision', gold: 500, cargo: 0, price: 100, reason: '', paid: 0 };
}

export function advanceTradePractice(state, event) {
  if (!state || state.version !== 1 || !CASES[state.caseId]) return state;
  if (state.phase === 'decision' && event.type === 'decide') {
    const reason = String(event.reason || '').trim().slice(0, 120);
    if (!reason || !['buy', 'hold'].includes(event.choice)) return state;
    const buy = event.choice === 'buy';
    const paid = buy ? getBuyTotal(state.price, 1) : 0;
    if (state.gold < paid) return state;
    const prices = buy ? applyPlayerTradeImpact({ lisbon: { 양털: state.price } }, 'lisbon', '양털', 1, 'buy') : { lisbon: { 양털: state.price } };
    return { ...state, phase: 'event', reason, choice: event.choice, paid, gold: state.gold - paid, cargo: buy ? 1 : 0, price: prices.lisbon.양털 };
  }
  if (state.phase === 'event' && event.type === 'reveal') {
    const scenario = CASES[state.caseId];
    const price = Math.floor(state.price * scenario.factor);
    const next = { ...state, price, explanation: scenario.explanation, forecastHit: price > 100 };
    if (state.choice === 'hold') {
      return { ...next, phase: 'review', profit: 0, proceeds: 0, alternativeProfit: getSellTotal(price, 1, TRADE_FEE_PCT) - 100 };
    }
    return { ...next, phase: 'sell' };
  }
  if (state.phase === 'sell' && event.type === 'sell' && state.cargo === 1) {
    const proceeds = getSellTotal(state.price, state.cargo, TRADE_FEE_PCT);
    return { ...state, phase: 'review', gold: state.gold + proceeds, cargo: 0, proceeds, profit: proceeds - state.paid };
  }
  return state;
}
