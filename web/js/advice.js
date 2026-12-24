// Turns results into suggestions. Plain rules: no model decides here, and nothing is presented as an order.

export function adviceFor(mode, result) {
  if (mode === 'traffic') {
    if (!result.total) return ['traffic.none'];
    return [result.seconds < 900 ? 'traffic.short' : null, 'traffic.repeat', 'traffic.use'].filter(Boolean);
  }
  const boxes = result.boxes;
  if (!boxes.length) return [`${mode}.none`];
  if (mode === 'litter') return [boxes.length >= 5 ? 'litter.many' : 'litter.few', 'litter.sharp', 'litter.check'];
  const seen = new Set(boxes.map(b => b.cls));
  return [seen.has(3) && 'road.pothole', seen.has(2) && 'road.alligator', (seen.has(0) || seen.has(1)) && 'road.crack', 'road.check'].filter(Boolean);
}
