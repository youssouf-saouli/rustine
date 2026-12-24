import test from 'node:test';
import assert from 'node:assert/strict';
import { fit, readBoxes, toTensor } from '../web/js/boxes.js';

test('a wide picture keeps its proportions in a square input', () => {
  assert.deepEqual(fit(1280, 720, 640, 640), { k: 0.5, w: 640, h: 360 });
});

test('pixels become blue, green and red planes, without the alpha channel', () => {
  assert.deepEqual([...toTensor(Uint8ClampedArray.from([1, 2, 3, 255, 4, 5, 6, 255]))], [3, 6, 2, 5, 1, 4]);
});

const opts = { k: 0.5, width: 1000, height: 1000, floor: 0.1 };

test('boxes come back in picture pixels, best first, cut at the edges', () => {
  const boxes = readBoxes(Float32Array.from([
    100, 100, 40, 20, 0.5, 0.2, 0.9,
    10, 10, 40, 40, 1, 0.8, 0.1,
    300, 300, 10, 10, 0.05, 1, 1]), 7, opts);
  assert.equal(boxes.length, 2);
  assert.deepEqual([boxes[0].cls, boxes[0].x, boxes[0].y, boxes[0].w, boxes[0].h], [0, 0, 0, 60, 60]);
  assert.equal(boxes[1].cls, 1);
  assert.ok(Math.abs(boxes[1].score - 0.45) < 1e-6);
  assert.deepEqual([boxes[1].x, boxes[1].y, boxes[1].w, boxes[1].h], [160, 180, 80, 40]);
});

test('two boxes on the same object give one result, unless their classes differ', () => {
  const twice = (a, b) => readBoxes(Float32Array.from([100, 100, 40, 40, 1, ...a, 102, 100, 40, 40, 1, ...b]), 7, opts).length;
  assert.equal(twice([0.9, 0], [0.8, 0]), 1);
  assert.equal(twice([0.9, 0], [0, 0.8]), 2);
});
