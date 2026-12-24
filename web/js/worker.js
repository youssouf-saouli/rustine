// Runs the models away from the page, so that the page stays responsive. Pictures never leave this browser.
import * as ort from '../vendor/ort/ort.wasm.min.mjs';
import { readBoxes, toTensor } from './boxes.js';

const ENGINE = new URL('../vendor/ort/', import.meta.url).href;
let engineReady = null;
const sessions = {};

async function download(url, bytes, tell) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const reader = res.body.getReader(), parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); size += value.length;
    tell(Math.min(size, bytes));
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
}

async function load({ name, url, bytes, engineBytes }) {
  if (sessions[name]) return sessions[name];
  const total = bytes + (engineReady ? 0 : engineBytes);
  let engineDone = 0, modelDone = 0;
  const tell = () => postMessage({ type: 'progress', done: engineDone + modelDone, total });
  if (!engineReady) {
    ort.env.wasm.wasmPaths = ENGINE;
    // Several threads need two security headers; without them (GitHub Pages) one thread is used.
    ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)) : 1;
    ort.env.wasm.wasmBinary = await download(`${ENGINE}ort-wasm-simd-threaded.wasm`, engineBytes, n => { engineDone = n; tell(); });
    engineReady = true;
  }
  const model = await download(url, bytes, n => { modelDone = n; tell(); });
  postMessage({ type: 'preparing' });
  sessions[name] = await ort.InferenceSession.create(model, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  return sessions[name];
}

onmessage = async ({ data }) => {
  try {
    const session = await load(data.model);
    if (data.type === 'load') { postMessage({ type: 'ready', id: data.id }); return; }
    const { inputW, inputH, k, width, height, floor } = data;
    const input = new ort.Tensor('float32', toTensor(new Uint8ClampedArray(data.pixels)), [1, 3, inputH, inputW]);
    const start = performance.now();
    const { boxes } = await session.run({ image: input });
    const ms = performance.now() - start;
    postMessage({ type: 'boxes', id: data.id, ms, boxes: readBoxes(boxes.data, boxes.dims[2], { k, width, height, floor }) });
  } catch (error) {
    engineReady = Object.keys(sessions).length ? engineReady : null;
    postMessage({ type: 'error', id: data.id, message: String(error?.message || error) });
  }
};
