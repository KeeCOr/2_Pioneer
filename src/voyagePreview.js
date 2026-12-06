import { getSellTotal } from './trade.js';

// Compare liquidation values, not profit: old saves do not retain purchase costs.
export function getVoyagePreview({ cargo = {}, currentPrices = {}, destinationPrices = {}, feeRate = 10, route = [], speed = 0, fuel = 100, hull = 100 }) {
  const valueAt = prices => Object.entries(cargo).reduce((sum, [resource, quantity]) => sum + getSellTotal(prices[resource] || 0, quantity, feeRate), 0);
  const proceeds = valueAt(destinationPrices);
  const localProceeds = valueAt(currentPrices);
  const distance = route.slice(1).reduce((sum, point, i) => sum + Math.max(0, Math.hypot(point.x - route[i].x, point.y - route[i].y) - 1), 0);
  const warnings = [];
  if (fuel < 30) warnings.push('연료 부족 · 항해 속도 저하에 주의하세요.');
  if (hull < 40) warnings.push('내구도 부족 · 출항 전 수리를 권합니다.');
  return { proceeds, localProceeds, saleDifference: proceeds - localProceeds, seconds: speed > 0 ? Math.ceil(distance / speed * 0.3) : null, warnings };
}
