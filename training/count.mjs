// node training/count.mjs file [threshold] [x|y] [line position 0..1]
// Counts the vehicles of a file made by traffic_eval.py, with the same code as the website.
import { readFileSync } from 'node:fs';
import { Counter } from '../web/js/tracker.js';

const { width, height, frames } = JSON.parse(readFileSync(process.argv[2]));
const threshold = Number(process.argv[3] ?? 0.25), axis = process.argv[4] ?? 'x', at = Number(process.argv[5] ?? 0.5);
const counter = new Counter({ line: { axis, at }, width, height });
for (const f of frames) {
  counter.update(f.boxes.filter(b => b[0] >= threshold).map(([score, x, y, w, h]) => ({ score, x, y, w, h })), f.time);
}
console.log(JSON.stringify({ forward: counter.forward, backward: counter.backward, total: counter.total,
  times: counter.events.map(e => `${e.time}${e.direction === 'forward' ? 'R' : 'L'}`).join(' ') }));
