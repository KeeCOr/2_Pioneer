export const FOLLOW_ZOOM = 2.2;
export function interpolateVessel(from, to, elapsed, duration = 300) {
 const t = Math.max(0, Math.min(1, elapsed / duration));
 return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
}
export function easeCamera(from, to, elapsed) {
 const t = 1 - Math.exp(-Math.max(0, Math.min(100, elapsed)) / 210);
 return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, zoom: from.zoom + (to.zoom - from.zoom) * t };
}
