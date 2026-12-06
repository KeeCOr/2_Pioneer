export function getNearestPortKey(ship, ports) {
  let nearest = null, distance = 3.5;
  for (const [key, port] of Object.entries(ports)) {
    const d = Math.min(Math.hypot(ship.x - port.x, ship.y - port.y), Math.hypot(ship.x - (port.harborX ?? port.x), ship.y - (port.harborY ?? port.y)));
    if (d < distance) { distance = d; nearest = key; }
  }
  return nearest;
}

export function getNewArrivals(before, after, ports) {
  return after.flatMap(ship => {
    if (!before.find(previous => previous.id === ship.id)?.isMoving || ship.isMoving) return [];
    const portKey = getNearestPortKey(ship, ports);
    return portKey ? [{ shipId: ship.id, portKey }] : [];
  });
}

const VOYAGE_EPSILON = 1e-6;
const isFiniteNumber = value => typeof value === 'number' && Number.isFinite(value);
const hasPosition = ship => Boolean(ship) && isFiniteNumber(ship.x) && isFiniteNumber(ship.y);

function indexUniqueShips(list) {
  const byId = new Map();
  for (const ship of list) {
    if (!ship || ship.id == null || byId.has(ship.id)) return null;
    byId.set(ship.id, ship);
  }
  return byId;
}

function getArrivalTarget(ship) {
  const hasX = ship.destinationX != null, hasY = ship.destinationY != null;
  if (hasX !== hasY) return null;
  const target = hasX ? { x: ship.destinationX, y: ship.destinationY } : { x: ship.targetX, y: ship.targetY };
  return isFiniteNumber(target.x) && isFiniteNumber(target.y) ? target : null;
}

export function getVoyageSoundCues(before, after, ports) {
  if (!Array.isArray(before) || !Array.isArray(after) || !ports || typeof ports !== 'object') return [];
  const previousById = indexUniqueShips(before), nextById = indexUniqueShips(after);
  if (!previousById || !nextById) return [];
  const cues = [];
  for (const ship of after) {
    const previous = previousById.get(ship.id);
    if (!previous || !hasPosition(previous) || !hasPosition(ship)) continue;
    if (previous.isMoving === false && ship.isMoving === true) {
      const { destinationX: dx, destinationY: dy } = ship;
      if (!isFiniteNumber(dx) || !isFiniteNumber(dy)) continue;
      const originKey = getNearestPortKey(previous, ports);
      if (!originKey || Math.hypot(dx - ship.x, dy - ship.y) <= VOYAGE_EPSILON) continue;
      if (getNearestPortKey({ x: dx, y: dy }, ports) === originKey) continue;
      cues.push({ cue: 'depart', shipId: ship.id });
    } else if (previous.isMoving === true && ship.isMoving === false) {
      const target = getArrivalTarget(previous);
      if (!target) continue;
      if (Math.abs(ship.x - target.x) > VOYAGE_EPSILON || Math.abs(ship.y - target.y) > VOYAGE_EPSILON) continue;
      const targetKey = getNearestPortKey(target, ports);
      if (targetKey && targetKey === getNearestPortKey(ship, ports)) cues.push({ cue: 'arrive', shipId: ship.id });
    }
  }
  return cues;
}

export function getShipComparison(candidate, reference) {
  const speed = ship => Math.round(ship.baseSpeed / 0.014 * 100);
  return [
    { label: '기본 속도 지수', value: speed(candidate), delta: speed(candidate) - speed(reference) },
    { label: '기본 적재량', value: candidate.baseCapacity, delta: candidate.baseCapacity - reference.baseCapacity },
    { label: '최대 승무원', value: candidate.maxCrew, delta: candidate.maxCrew - reference.maxCrew },
  ];
}
