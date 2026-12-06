const eligibleHumanEvent = (event) => event
  && event.actor_type === 'human'
  && event.event_name === 'trade_committed'
  && event.params?.direction === 'sell'
  && Number.isFinite(event.params.gold_delta);

/**
 * Calculates the planned sale_net_receipts metric from locally exported events.
 * gold_delta is emitted only after a sale is committed, so quest rewards and
 * rejected requests are deliberately excluded.
 */
export function summarizeSaleNetReceipts(events) {
  const uniqueIds = new Set();
  let numerator = 0;
  let denominator = 0;

  for (const event of events || []) {
    if (!eligibleHumanEvent(event) || uniqueIds.has(event.event_id)) continue;
    uniqueIds.add(event.event_id);
    numerator += event.params.gold_delta;
    denominator += 1;
  }

  return {
    numerator,
    denominator,
    sample_count: denominator,
    value: denominator === 0 ? null : numerator / denominator,
    unit: 'gold/transaction',
  };
}
