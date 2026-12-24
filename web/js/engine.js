// The page's side of the model worker: one question, one promise.
import { fit, PAD } from './boxes.js';

const ENGINE_BYTES = 14848852;
const MB = 1e6;
export const MODELS = {
  litter: { url: 'models/litter.onnx', bytes: 5.2 * MB, inputW: 640, inputH: 640, floor: 0.1 },
  road: { url: 'models/road.onnx', bytes: 5.2 * MB, inputW: 640, inputH: 640, floor: 0.1 },
  traffic: { url: 'models/traffic.onnx', bytes: 5.2 * MB, inputW: 448, inputH: 256, floor: 0.2 },
};

let worker = null, next = 1;
const waiting = new Map();
let onProgress = () => {};
export const loaded = new Set();
export const setProgress = f => { onProgress = f; };
export const megabytes = name => Math.round((MODELS[name].bytes + (loaded.size ? 0 : ENGINE_BYTES)) / MB);

function start() {
  worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
  const fail = message => { for (const w of waiting.values()) w.reject(new Error(message)); waiting.clear(); };
  worker.onerror = e => { fail(e.message || 'worker'); worker.terminate(); worker = null; loaded.clear(); };
  worker.onmessage = ({ data }) => {
    if (data.type === 'progress' || data.type === 'preparing') { onProgress(data); return; }
    const w = waiting.get(data.id); waiting.delete(data.id);
    if (data.type === 'error') w?.reject(new Error(data.message)); else w?.resolve(data);
  };
}

function ask(name, message, transfer = []) {
  if (!worker) start();
  const m = MODELS[name], id = next++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker.postMessage({ ...message, id, model: { name, url: new URL(m.url, document.baseURI).href, bytes: m.bytes, engineBytes: ENGINE_BYTES } }, transfer);
  }).then(answer => { loaded.add(name); return answer; });
}

const board = document.createElement('canvas');
const pen = board.getContext('2d', { willReadFrequently: true });

export const prepare = name => ask(name, { type: 'load' });

/** source: a canvas or video of width x height. Boxes come back in its own pixels. */
export function detect(name, source, width, height) {
  const { inputW, inputH, floor } = MODELS[name];
  const f = fit(width, height, inputW, inputH);
  board.width = inputW; board.height = inputH;
  pen.fillStyle = `rgb(${PAD} ${PAD} ${PAD})`; pen.fillRect(0, 0, inputW, inputH);
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, 0, 0, f.w, f.h);
  const { buffer } = pen.getImageData(0, 0, inputW, inputH).data;
  return ask(name, { type: 'detect', pixels: buffer, inputW, inputH, k: f.k, width, height, floor }, [buffer]);
}
