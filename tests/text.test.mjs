import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { adviceFor } from '../web/js/advice.js';
import { toCsv } from '../web/js/csv.js';

const read = f => readFileSync(new URL(`../web/${f}`, import.meta.url), 'utf8');
const en = JSON.parse(read('i18n/en.json')), fr = JSON.parse(read('i18n/fr.json'));

test('both languages have the same keys, none empty', () => {
  assert.deepEqual(Object.keys(en).sort(), Object.keys(fr).sort());
  for (const d of [en, fr]) for (const [k, v] of Object.entries(d)) assert.ok(v.trim(), k);
});

test('every key used in the pages exists', () => {
  const keys = new Set();
  for (const f of ['index.html', 'method.html']) {
    for (const [, k] of read(f).matchAll(/data-i18n="([^"]+)"/g)) keys.add(k);
    for (const [, list] of read(f).matchAll(/data-i18n-attr="([^"]+)"/g)) for (const p of list.split(',')) keys.add(p.split(':')[1]);
  }
  for (const [, k] of read('js/app.js').matchAll(/[^a-zA-Z.]t\('([^'`$]+)'/g)) keys.add(k);
  for (const k of keys) assert.ok(en[k], k);
});

test('every suggestion has a text', () => {
  const box = cls => ({ cls });
  const all = [adviceFor('litter', { boxes: [] }), adviceFor('litter', { boxes: [box(0)] }), adviceFor('litter', { boxes: Array(6).fill(box(0)) }),
    adviceFor('road', { boxes: [] }), adviceFor('road', { boxes: [0, 1, 2, 3].map(box) }),
    adviceFor('traffic', { total: 0, seconds: 30 }), adviceFor('traffic', { total: 4, seconds: 30 }), adviceFor('traffic', { total: 4, seconds: 1200 })].flat();
  for (const k of all) assert.ok(en[`advice.${k}`], k);
  assert.ok(!adviceFor('traffic', { total: 4, seconds: 1200 }).includes('traffic.short'));
});

test('a place typed as a formula stays text in a spreadsheet', () => {
  assert.equal(toCsv([['=1+1', 'a,b', 'say "hi"', -2.5]], 'en'), '\ufeff\'=1+1,"a,b","say ""hi""",-2.5\r\n');
  assert.equal(toCsv([[1.5, 'x;y']], 'fr'), '\ufeff1,5;"x;y"\r\n');
});

test('nothing in the site reads the position stored in photos or sends anything out', () => {
  for (const f of ['app', 'engine', 'worker', 'csv', 'advice', 'tracker', 'boxes', 'method']) {
    const code = read(`js/${f}.js`);
    assert.doesNotMatch(code, /geolocation|GPSLat|sendBeacon|XMLHttpRequest|WebSocket|method: *'POST'|https?:\/\//, f);
  }
});
