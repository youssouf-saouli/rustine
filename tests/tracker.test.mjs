import test from 'node:test';
import assert from 'node:assert/strict';
import { Counter } from '../web/js/tracker.js';

const car = (x, y = 100) => ({ x, y, w: 100, h: 50 });
const counter = axis => new Counter({ line: { axis, at: 0.5 }, width: 800, height: 400 });
const run = (c, frames) => { frames.forEach((boxes, i) => c.update(boxes, i / 8)); return c; };

test('a vehicle going right is counted once', () => {
  const c = run(counter('x'), Array.from({ length: 12 }, (_, i) => [car(i * 60)]));
  assert.deepEqual([c.forward, c.backward], [1, 0]);
});

test('two vehicles crossing in opposite directions', () => {
  const c = run(counter('x'), Array.from({ length: 12 }, (_, i) => [car(i * 60, 50), car(700 - i * 60, 250)]));
  assert.deepEqual([c.forward, c.backward], [1, 1]);
});

test('a vehicle missed for two frames is not counted twice', () => {
  const c = run(counter('x'), Array.from({ length: 12 }, (_, i) => (i === 5 || i === 6 ? [] : [car(i * 60)])));
  assert.equal(c.total, 1);
});

test('a vehicle stopped on the line, with a shaking box, counts once at most', () => {
  const c = run(counter('x'), Array.from({ length: 30 }, (_, i) => [car(350 + (i % 2 ? 3 : -3))]));
  assert.ok(c.total <= 1);
});

test('a parked vehicle is never counted', () => {
  assert.equal(run(counter('x'), Array.from({ length: 30 }, () => [car(100)])).total, 0);
});

test('a horizontal line counts vehicles going down', () => {
  const c = run(counter('y'), Array.from({ length: 12 }, (_, i) => [car(300, i * 30)]));
  assert.deepEqual([c.forward, c.backward], [1, 0]);
});
