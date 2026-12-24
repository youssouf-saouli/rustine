// From model output to a clean list of boxes. Kept apart from the page so that it can be tested alone.

export const PAD = 114;

/** How a picture of w x h fits in the model's input, without distortion. */
export function fit(w, h, inputW, inputH) {
  const k = Math.min(inputW / w, inputH / h);
  return { k, w: Math.round(w * k), h: Math.round(h * k) };
}

/** RGBA pixels -> blue, green, red planes, as the YOLOX models expect. */
export function toTensor(rgba) {
  const n = rgba.length / 4, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    out[i] = rgba[i * 4 + 2];
    out[n + i] = rgba[i * 4 + 1];
    out[2 * n + i] = rgba[i * 4];
  }
  return out;
}

function iou(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / (a.w * a.h + b.w * b.h - w * h);
}

/**
 * data: rows of [centre x, centre y, width, height, object score, class scores...] in input pixels.
 * Returns boxes in picture pixels, best score first, without duplicates of the same class.
 */
export function readBoxes(data, columns, { k, width, height, floor = 0.1, maxOverlap = 0.5 }) {
  const all = [];
  for (let r = 0; r < data.length; r += columns) {
    if (data[r + 4] <= floor) continue;
    let cls = 0;
    for (let c = 1; c < columns - 5; c++) if (data[r + 5 + c] > data[r + 5 + cls]) cls = c;
    const score = data[r + 4] * data[r + 5 + cls];
    if (score <= floor) continue;
    const x0 = Math.max(0, (data[r] - data[r + 2] / 2) / k), y0 = Math.max(0, (data[r + 1] - data[r + 3] / 2) / k);
    const x1 = Math.min(width, (data[r] + data[r + 2] / 2) / k), y1 = Math.min(height, (data[r + 1] + data[r + 3] / 2) / k);
    if (x1 > x0 && y1 > y0) all.push({ cls, score, x: x0, y: y0, w: x1 - x0, h: y1 - y0 });
  }
  all.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const b of all) if (!kept.some(o => o.cls === b.cls && iou(o, b) > maxOverlap)) kept.push(b);
  return kept;
}
