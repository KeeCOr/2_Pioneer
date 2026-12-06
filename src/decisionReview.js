const finite = value => typeof value === 'number' && Number.isFinite(value);
const pairKey = (port, resource) => JSON.stringify([port, resource]);
const num = value => Number(value).toLocaleString('ko-KR');

// 대형 시장 사건에서 도래한 예측을 순차 적용한다. RNG는 새로 도래한 예측마다 정확히 1회 호출한다.
export function applyPredictionMarketTick(prices, predictions = [], { appliedAt, random = Math.random } = {}) {
  const nextPrices = Object.fromEntries(
    Object.entries(prices).map(([port, resources]) => [port, { ...resources }]),
  );
  const observations = [];
  const nextPredictions = predictions.map(pred => {
    if (pred.applied) return pred;
    const remaining = (pred.turnsRemaining ?? 1) - 1;
    if (remaining > 0) return { ...pred, turnsRemaining: remaining };
    const before = nextPrices[pred.targetPort]?.[pred.resource];
    const hit = random() < pred.accuracy;
    if (hit) {
      const dir = pred.direction === 'up' ? 1 : -1;
      nextPrices[pred.targetPort][pred.resource] = Math.max(
        20,
        (nextPrices[pred.targetPort][pred.resource] || 100) + dir * pred.mag,
      );
    }
    observations.push({
      predictionId: pred.id, paidCost: pred.paidCost, direction: pred.direction,
      portKey: pred.targetPort, resource: pred.resource,
      marketPriceBefore: before, marketPriceAfter: nextPrices[pred.targetPort]?.[pred.resource],
      hit, appliedAt,
    });
    return { ...pred, turnsRemaining: 0, applied: true, hit };
  });
  // 같은 항구·상품에 겹친 적용분 또는 아직 대기 중인 예측이 있으면 모호함으로 고정한다.
  const crowd = new Map();
  const add = key => crowd.set(key, (crowd.get(key) || 0) + 1);
  observations.forEach(item => add(pairKey(item.portKey, item.resource)));
  nextPredictions.filter(pred => !pred.applied).forEach(pred => add(pairKey(pred.targetPort, pred.resource)));
  return {
    prices: nextPrices,
    predictions: nextPredictions,
    observations: observations.map(item => ({ ...item, ambiguous: crowd.get(pairKey(item.portKey, item.resource)) > 1 })),
  };
}

function toEvidence(o) {
  const ok = o && Number.isSafeInteger(o.predictionId) && o.predictionId > 0
    && finite(o.paidCost) && o.paidCost > 0 && (o.direction === 'up' || o.direction === 'down')
    && typeof o.portKey === 'string' && o.portKey && typeof o.resource === 'string' && o.resource
    && finite(o.marketPriceBefore) && finite(o.marketPriceAfter) && typeof o.hit === 'boolean' && finite(o.appliedAt);
  if (!ok) return null;
  const { predictionId, paidCost, direction, portKey, resource, marketPriceBefore, marketPriceAfter, hit, appliedAt } = o;
  return { predictionId, paidCost, direction, portKey, resource, marketPriceBefore, marketPriceAfter, hit, appliedAt, ambiguous: o.ambiguous === true };
}

// 이미 연결된 유료 예측의 실제 관측만 일지에 기록한다. 같은 predictionId는 다시 쓰지 않는다.
export function recordPredictionObservations(journal, observations = []) {
  const proofs = new Map(observations.map(toEvidence).filter(Boolean).map(item => [item.predictionId, item]));
  if (!Array.isArray(journal) || proofs.size === 0) return journal;
  return journal.map(entry => {
    const saved = entry?.predictionEvidence;
    if (saved !== undefined && !Array.isArray(saved)) return entry;
    const prior = saved ?? [];
    const have = new Set(prior.map(item => item?.predictionId));
    const ids = Array.isArray(entry?.linkedPredictionIds) ? entry.linkedPredictionIds : [];
    const added = ids.filter(id => proofs.has(id) && !have.has(id)).map(id => proofs.get(id));
    return added.length ? { ...entry, predictionEvidence: [...prior, ...added] } : entry;
  });
}

function isValidSale(sale) {
  return Boolean(sale) && typeof sale.requestId === 'string' && sale.requestId !== ''
    && typeof sale.portKey === 'string' && typeof sale.resource === 'string'
    && [sale.quantity, sale.quote, sale.unitPrice, sale.netProceeds, sale.acceptedAt].every(finite)
    && sale.quantity > 0 && sale.quote > 0 && sale.unitPrice > 0 && sale.netProceeds > 0
    && finite(sale.feeRate) && sale.feeRate >= 0;
}

function observationsFor(journal, predictionId) {
  return (Array.isArray(journal) ? journal : []).flatMap(entry => (Array.isArray(entry?.predictionEvidence) ? entry.predictionEvidence : [])
    .filter(item => item?.predictionId === predictionId && toEvidence(item)));
}

// 시세를 보여 준 화면에도 있던 관측에만 승인된 매도를 붙인다.
export function attachSaleReceipt(state, sale, renderedJournal) {
  const journal = state?.decisionJournal;
  if (!Array.isArray(journal) || !isValidSale(sale)) return state;
  const samePair = (state.predictions || []).filter(pred => pred && pred.targetPort === sale.portKey && pred.resource === sale.resource);
  if (samePair.length !== 1 || !samePair[0].applied) return state;
  const live = samePair[0];
  const rows = observationsFor(journal, live.id);
  const rendered = observationsFor(renderedJournal, live.id).filter(item => !item.ambiguous);
  const unusable = item => item.ambiguous || item.saleReceipt || item.hit !== live.hit
    || item.portKey !== sale.portKey || item.resource !== sale.resource || !(item.appliedAt < sale.acceptedAt)
    || !rendered.some(observed => observed.appliedAt === item.appliedAt
      && observed.portKey === item.portKey && observed.resource === item.resource);
  if (rows.length === 0 || rows.some(unusable)) return state;
  const saleReceipt = {
    receiptId: `${live.id}:${sale.requestId}`, requestId: sale.requestId, predictionId: live.id, shipId: sale.shipId,
    portKey: sale.portKey, resource: sale.resource, quantity: sale.quantity, quote: sale.quote,
    unitPrice: sale.unitPrice, feeRate: sale.feeRate, netProceeds: sale.netProceeds, acceptedAt: sale.acceptedAt,
  };
  return {
    ...state,
    decisionJournal: journal.map(entry => (Array.isArray(entry?.predictionEvidence) && entry.predictionEvidence.some(item => item?.predictionId === live.id)
      ? { ...entry, predictionEvidence: entry.predictionEvidence.map(item => (item?.predictionId === live.id ? { ...item, saleReceipt } : item)) }
      : entry)),
  };
}

// 일지 카드용 문구. 수익이나 인과를 말하지 않고 관측 사실만 적는다.
export function describePredictionEvidence(entry, predictions = []) {
  const ids = Array.isArray(entry?.linkedPredictionIds) ? entry.linkedPredictionIds : [];
  const live = new Map(predictions.filter(Boolean).map(pred => [pred.id, pred]));
  const evidence = (Array.isArray(entry?.predictionEvidence) ? entry.predictionEvidence : []).filter(item => toEvidence(item));
  const seen = new Set(evidence.map(item => item.predictionId));
  const rows = evidence.map(item => {
    const name = live.get(item.predictionId)?.targetPortName || item.portKey;
    const receipt = item.saleReceipt;
    let sale = '관측 후 연결된 매도 없음';
    if (receipt) sale = `관측 후 매도 · 실제 수령 ${num(receipt.netProceeds)}금 (${num(receipt.quantity)}개 × ${num(receipt.unitPrice)}금, 수수료 ${receipt.feeRate}%)`;
    else if (item.ambiguous) sale = '같은 항구·상품 예측이 겹쳐 매도 연결 안 함';
    return {
      key: String(item.predictionId),
      market: `${name} ${item.resource} ${item.direction === 'up' ? '상승' : '하락'} 예상 · 유료 ${num(item.paidCost)}금 · 시세 ${num(item.marketPriceBefore)}→${num(item.marketPriceAfter)} (${item.hit ? '적중' : '빗나감'})`,
      sale,
    };
  });
  const unknown = ids.filter(id => !seen.has(id) && !(live.get(id) && !live.get(id).applied)).length;
  return { rows, unknown };
}

export function createDecisionEntry(text, predictions = [], now = new Date()) {
  const pending = predictions.filter(prediction => prediction && !prediction.applied);
  return {
    id: now.getTime(),
    text: String(text || '').trim(),
    createdAt: now.toLocaleString('ko-KR'),
    linkedPredictionIds: pending.map(prediction => prediction.id),
  };
}

export function reviewDecision(entry, predictions = []) {
  const ids = Array.isArray(entry?.linkedPredictionIds) ? entry.linkedPredictionIds : [];
  if (ids.length === 0) {
    return { total: 0, resolved: 0, hits: 0, misses: 0, pending: 0, state: 'unlinked', label: '연결된 예측 없음' };
  }

  const byId = new Map(predictions.filter(Boolean).map(prediction => [prediction.id, prediction]));
  const observed = new Map((Array.isArray(entry?.predictionEvidence) ? entry.predictionEvidence : [])
    .filter(item => toEvidence(item))
    .map(item => [item.predictionId, { ...item, applied: true }]));
  const linked = ids.map(id => (byId.get(id)?.applied ? byId.get(id) : observed.get(id) || byId.get(id))).filter(Boolean);
  const resolved = linked.filter(prediction => prediction.applied);
  const hits = resolved.filter(prediction => prediction.hit).length;
  const misses = resolved.filter(prediction => prediction.hit === false).length;
  const pending = ids.length - resolved.length;
  if (pending > 0) {
    return { total: ids.length, resolved: resolved.length, hits, misses, pending, state: 'pending', label: `검증 대기 ${pending}건` };
  }
  if (hits > misses) {
    return { total: ids.length, resolved: resolved.length, hits, misses, pending: 0, state: 'hit', label: `근거 적중 ${hits}/${ids.length}` };
  }
  if (misses > 0) {
    return { total: ids.length, resolved: resolved.length, hits, misses, pending: 0, state: 'miss', label: `근거 재검토 ${misses}/${ids.length}` };
  }
  return { total: ids.length, resolved: resolved.length, hits, misses, pending: 0, state: 'neutral', label: '검증 결과 없음' };
}
