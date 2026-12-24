import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';

const at = f => new URL(`../web/${f}`, import.meta.url);
const json = f => JSON.parse(readFileSync(at(f), 'utf8'));

test('every example has its file, its thumbnail, a text and a credit', () => {
  const list = json('data/examples.json'), en = json('i18n/en.json');
  for (const mode of ['litter', 'road', 'traffic']) {
    assert.ok(list[mode].length);
    for (const e of list[mode]) {
      assert.ok(existsSync(at(e.file)) && existsSync(at(e.thumb)), e.id);
      assert.ok(en[`example.${e.id}`] && /CC BY/.test(e.credit), e.id);
    }
  }
});

test('the three models are there and stay small', () => {
  for (const m of ['litter', 'road', 'traffic']) assert.ok(statSync(at(`models/${m}.onnx`)).size < 6e6, m);
});

test('the slider starts at the threshold used for the published numbers', () => {
  const { thresholds } = json('data/examples.json'), m = json('data/metrics.json');
  assert.equal(thresholds.road, Math.round(m.road.model.test.threshold * 100));
  assert.equal(thresholds.litter, Math.round(m.litter.model.taco.threshold * 100));
});

test('example photos carry no hidden information such as a position', () => {
  for (const mode of ['litter', 'road']) for (const e of json('data/examples.json')[mode]) assert.ok(!readFileSync(at(e.file)).subarray(0, 4096).includes('Exif'), e.id);
});
