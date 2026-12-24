import { startI18n, t, num, percent, lang } from './i18n.js';
import { detect, loaded, megabytes, prepare, setProgress } from './engine.js';
import { Counter } from './tracker.js';
import { adviceFor } from './advice.js';
import { save, toCsv } from './csv.js';

const $ = id => document.getElementById(id);
const COLOURS = { litter: ['#2FE0F5'], road: ['#2FE0F5', '#FFE04D', '#FF9B57', '#FFFFFF'], traffic: ['#2FE0F5'] };
const FRAMES_PER_SECOND = 8, LONGEST = 60, PHOTO_MAX = 1600, LISTED = 200;
const view = $('view'), pen = view.getContext('2d');
const photo = document.createElement('canvas'); // the picture alone, without boxes
const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });

let config = null, mode = 'litter', job = 0, busy = false, highlighted = -1;
const state = {};
const now = () => state[mode];

function fresh(threshold) {
  return { source: null, example: null, threshold, found: null, frames: null, seconds: 0, line: { axis: 'x', at: 0.5 }, error: null };
}

// ---------- what is on screen ----------

function visible() {
  return (now().found || []).filter(b => b.score * 100 >= now().threshold);
}

function recount(frames, threshold, line, width, height) {
  const counter = new Counter({ line, width, height });
  for (const f of frames) counter.update(f.boxes.filter(b => b.score * 100 >= threshold), f.time);
  return counter;
}

// Lines and labels keep the same size on screen, whatever the size of the picture.
const scale = () => view.width / Math.max(1, view.clientWidth || view.width);

function drawBoxes(boxes, tags) {
  const u = scale();
  boxes.forEach((b, i) => {
    const colour = COLOURS[mode][b.cls] ?? COLOURS[mode][0], strong = i === highlighted;
    pen.lineJoin = 'miter';
    pen.strokeStyle = '#1B1E22'; pen.lineWidth = (strong ? 11 : 6) * u; pen.strokeRect(b.x, b.y, b.w, b.h);
    pen.strokeStyle = colour; pen.lineWidth = (strong ? 6 : 3) * u; pen.strokeRect(b.x, b.y, b.w, b.h);
  });
  if (!tags) return;
  const v = u * (view.clientWidth < 600 ? 0.7 : 1); // smaller labels on a phone, or they hide the picture
  pen.font = `700 ${Math.round(17 * v)}px "Sofia Sans", sans-serif`; pen.textBaseline = 'middle';
  boxes.forEach((b, i) => {
    const text = `${i + 1}  ${percent(b.score * 100)}`, w = pen.measureText(text).width + 12 * v, h = 24 * v;
    const x = Math.max(0, Math.min(b.x, view.width - w)), y = b.y - h >= 0 ? b.y - h : Math.min(b.y, view.height - h);
    pen.fillStyle = COLOURS[mode][b.cls] ?? COLOURS[mode][0]; pen.fillRect(x, y, w, h);
    pen.fillStyle = '#1B1E22'; pen.fillText(text, x + 6 * v, y + h / 2 + v);
  });
}

function drawLine() {
  const { axis, at } = now().line, u = scale();
  pen.save(); pen.setLineDash([22 * u, 14 * u]);
  for (const [c, w] of [['#1B1E22', 9], ['#FFFFFF', 5]]) {
    pen.strokeStyle = c; pen.lineWidth = w * u; pen.beginPath();
    if (axis === 'x') { pen.moveTo(at * view.width, 0); pen.lineTo(at * view.width, view.height); }
    else { pen.moveTo(0, at * view.height); pen.lineTo(view.width, at * view.height); }
    pen.stroke();
  }
  pen.restore();
}

function draw(liveBoxes) {
  const s = now();
  if (!s.source) return;
  view.width = photo.width; view.height = photo.height;
  pen.drawImage(photo, 0, 0);
  if (mode === 'traffic') {
    const boxes = liveBoxes ?? (s.frames?.at(-1)?.boxes || []).filter(b => b.score * 100 >= s.threshold);
    drawBoxes(boxes, false); drawLine();
  } else drawBoxes(visible(), true);
  view.setAttribute('aria-label', s.found || s.frames ? `${$('big').textContent}` : t('stage.plain'));
}

const row = cells => {
  const tr = document.createElement('tr');
  for (const c of cells) {
    const td = document.createElement('td');
    if (c instanceof Node) td.append(c); else if (typeof c === 'object') { td.className = 'txt'; td.textContent = c.text; } else td.textContent = c;
    tr.append(td);
  }
  return tr;
};

function head(keys) {
  const tr = document.createElement('tr');
  keys.forEach(([key, text]) => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = t(key); if (text) th.className = 'txt'; tr.append(th); });
  $('thead').replaceChildren(tr);
}

const plural = (key, n, params = {}) => t(`${key}.${n === 0 ? 'zero' : n === 1 ? 'one' : 'many'}`, { n: num(n), ...params });
const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

function showPhotoResult(s) {
  const boxes = visible(), hiddenOnes = s.found.length - boxes.length;
  $('big').textContent = plural(`count.${mode}`, boxes.length);
  $('lead').textContent = hiddenOnes ? plural('hidden', hiddenOnes) : '';
  head([['col.what', true], ['col.sure'], ['col.share']]);
  $('tbody').replaceChildren(...boxes.map((b, i) => {
    const what = document.createElement('span'), dot = document.createElement('span');
    dot.className = 'dot'; dot.style.background = COLOURS[mode][b.cls];
    what.append(dot, `${i + 1}. ${t(`class.${mode}.${b.cls}`)}`);
    const tr = row([what, `${percent(b.score * 100)}`, `${percent(100 * b.w * b.h / (photo.width * photo.height), 1)}`]);
    tr.addEventListener('mouseenter', () => { highlighted = i; draw(); });
    tr.addEventListener('mouseleave', () => { highlighted = -1; draw(); });
    return tr;
  }));
  $('table-box').hidden = !boxes.length;
  return { boxes };
}

function showTrafficResult(s, counter, running) {
  const across = s.line.axis === 'x';
  $('big').textContent = plural('count.traffic', counter.total);
  const parts = [t(across ? 'way.right' : 'way.down', { n: num(counter.forward) }), t(across ? 'way.left' : 'way.up', { n: num(counter.backward) })];
  if (!running && s.seconds >= 10) parts.push(t('way.rate', { n: num(counter.total / s.seconds * 60), s: num(s.seconds) }));
  $('lead').textContent = parts.join(' ');
  head([['col.time'], ['col.way', true]]);
  const name = d => t(`dir.${across ? 'x' : 'y'}.${d}`);
  $('tbody').replaceChildren(...counter.events.slice(-LISTED).map(e => row([clock(e.time), { text: name(e.direction) }])));
  $('table-box').hidden = !counter.events.length;
  if (running) $('table-box').scrollTop = 1e6;
  return { total: counter.total, seconds: s.seconds };
}

function render() {
  const s = now(), video_ = mode === 'traffic';
  for (const b of document.querySelectorAll('[data-mode]')) {
    const on = b.dataset.mode === mode;
    b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
  }
  $('main').setAttribute('aria-labelledby', `tab-${mode}`);
  $('line').hidden = !video_;
  $('note').hidden = mode !== 'road';
  $('threshold').min = video_ ? 20 : 10;
  $('threshold').value = s.threshold; $('threshold-value').textContent = `${percent(s.threshold)}`;
  $('threshold-hint').textContent = t(video_ ? 'threshold.hint.video' : 'threshold.hint');
  document.querySelector(`[name=axis][value=${s.line.axis}]`).checked = true;
  $('line-at').value = Math.round(s.line.at * 100);
  $('file').accept = video_ ? 'video/*' : 'image/*';
  $('upload-text').textContent = t(video_ ? 'upload.video' : 'upload.photo');
  $('run').textContent = busy && video_ ? t('stop') : t(video_ ? 'run.video' : 'run.photo');
  $('run').disabled = !s.source || (busy && !video_);
  $('credit').textContent = s.example ? `${t(`example.${s.example.id}`)} ${s.example.credit}` : (s.source ? s.source.name : '');
  for (const b of $('examples').children) b.setAttribute('aria-pressed', String(b.dataset.id === s.example?.id));

  let result = null;
  if (s.error) { $('big').textContent = t('error.title'); $('lead').textContent = t(s.error); }
  else if (video_ && s.frames) result = showTrafficResult(s, recount(s.frames, s.threshold, s.line, photo.width, photo.height), busy);
  else if (!video_ && s.found) result = showPhotoResult(s);
  else { $('big').textContent = t(`start.${mode}`); $('lead').textContent = t(loaded.has(mode) ? 'start.ready' : 'start.size', { mb: num(megabytes(mode)) }) + (video_ ? ` ${t('start.slow')}` : ''); }
  if (!result) $('table-box').hidden = true;
  const done = result && !busy;
  $('advice-box').hidden = !done; $('export-box').hidden = !done;
  if (done) $('advice').replaceChildren(...adviceFor(mode, result).map(k => { const li = document.createElement('li'); li.textContent = t(`advice.${k}`); return li; }));
  draw();
}

function veil(text, small = '', part = null) {
  $('veil').hidden = !text;
  $('veil-text').textContent = text || ''; $('veil-small').textContent = small;
  $('bar').hidden = part === null; if (part !== null) $('bar').value = part;
}

setProgress(p => {
  if (p.type === 'preparing') veil(t('load.prepare'), '', 1);
  else veil(t('load.title'), t('load.size', { a: num(p.done / 1e6), b: num(p.total / 1e6) }), p.done / p.total);
});

// ---------- loading a picture or a clip ----------

const once = (el, ok) => new Promise((resolve, reject) => {
  const end = f => v => { el.removeEventListener(ok, good); el.removeEventListener('error', bad); f(v); };
  const good = end(resolve), bad = end(() => reject(new Error('media')));
  el.addEventListener(ok, good); el.addEventListener('error', bad);
});

async function showPhoto(blob) {
  const image = await createImageBitmap(blob); // turned the right way up by the browser
  const k = Math.min(1, PHOTO_MAX / Math.max(image.width, image.height));
  photo.width = Math.round(image.width * k); photo.height = Math.round(image.height * k);
  photo.getContext('2d').drawImage(image, 0, 0, photo.width, photo.height);
  image.close();
}

async function goTo(time) {
  if (Math.abs(video.currentTime - time) < 1e-3 && video.readyState >= 2) return;
  const there = once(video, 'seeked'); video.currentTime = time; await there;
}

const snapshot = () => photo.getContext('2d').drawImage(video, 0, 0, photo.width, photo.height);

async function showVideo(source) {
  // The whole clip is loaded first: jumping from frame to frame must not depend on the server.
  source.blob ??= await (await fetch(source.url)).blob();
  source.play ??= URL.createObjectURL(source.blob);
  const ready = once(video, 'loadeddata'); video.src = source.play; video.load(); await ready;
  const k = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
  if (!video.videoWidth) throw new Error('media');
  photo.width = Math.round(video.videoWidth * k); photo.height = Math.round(video.videoHeight * k);
  await goTo(0.001); snapshot();
}

async function open(source, example = null) {
  const mine = ++job, asked = mode, s = state[asked];
  busy = false; veil('');
  Object.assign(s, { source, example, found: null, frames: null, seconds: 0, error: null });
  try {
    if (asked === 'traffic') await showVideo(source);
    else await showPhoto(source.blob ?? await (await fetch(source.url)).blob());
  } catch { if (mine === job) { s.source = null; s.error = asked === 'traffic' ? 'error.video' : 'error.photo'; } }
  if (mine === job) render();
  return mine === job && Boolean(s.source);
}

// ---------- looking ----------

async function look() {
  const mine = ++job, asked = mode, s = now();
  busy = true; s.error = null; s.found = null; s.frames = null; render();
  veil(t('load.look'));
  try {
    if (asked !== 'traffic') {
      const answer = await detect(asked, photo, photo.width, photo.height);
      if (mine !== job) return;
      s.found = answer.boxes;
    } else {
      await prepare('traffic');
      if (mine !== job) return;
      const end = Math.min(video.duration, LONGEST);
      s.frames = [];
      for (let i = 0; i / FRAMES_PER_SECOND < end; i++) {
        const time = i / FRAMES_PER_SECOND;
        await goTo(Math.min(time + 0.001, video.duration)); snapshot();
        const { boxes } = await detect('traffic', photo, photo.width, photo.height);
        if (mine !== job) return;
        s.frames.push({ time, boxes }); s.seconds = Math.min(end, time + 1 / FRAMES_PER_SECOND);
        veil(t('load.count'), `${clock(time)} / ${clock(end)}`, time / end);
        const counter = recount(s.frames, s.threshold, s.line, photo.width, photo.height);
        showTrafficResult(s, counter, true);
        draw();
      }
    }
  } catch (error) {
    if (mine !== job) return;
    console.error(error); s.found = null; s.frames = null; s.error = 'error.model';
  }
  busy = false; veil(''); render();
}

function stop() {
  job += 1; busy = false; veil('');
  if (now().frames && !now().frames.length) now().frames = null;
  render();
}

async function choose(next, focus = false) {
  if (busy) stop();
  mode = next;
  const s = now();
  $('examples').replaceChildren(...config[mode].map(e => {
    const b = document.createElement('button'), img = new Image();
    b.type = 'button'; b.dataset.id = e.id; img.src = e.thumb; img.alt = t(`example.${e.id}`); img.width = 160; img.height = 120;
    b.append(img); b.addEventListener('click', async () => { if (await open({ url: e.file }, e)) look(); });
    return b;
  }));
  if (focus) $(`tab-${mode}`).focus();
  try { history.replaceState(null, '', `#${mode}`); } catch { /* sandboxed page */ }
  if (!s.source) { await open({ url: config[mode][0].file }, config[mode][0]); return; }
  const mine = ++job; // the picture canvas is shared: bring this lane's picture back, and keep its results
  try { if (mode === 'traffic') await showVideo(s.source); else await showPhoto(s.source.blob ?? await (await fetch(s.source.url)).blob()); } catch { s.error = 'error.photo'; }
  if (mine === job) render();
}

function take(file) {
  if (!file) return;
  if (busy) stop();
  const old = now().source;
  if (old?.play) URL.revokeObjectURL(old.play);
  open({ name: file.name, blob: file }).then(ok => ok && look());
}

function exportCsv() {
  const s = now(), place = $('place').value.trim(), name = s.example ? s.example.id : s.source.name;
  const common = [name, place, new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC', s.threshold];
  const top = ['csv.file', 'csv.place', 'csv.date', 'csv.threshold'].map(k => t(k));
  let rows;
  if (mode === 'traffic') {
    const c = recount(s.frames, s.threshold, s.line, photo.width, photo.height), a = s.line.axis;
    rows = [[...top, t('csv.seconds'), t('col.time'), t('col.way')], ...c.events.map(e => [...common, Math.round(s.seconds), e.time, t(`dir.${a}.${e.direction}`)])];
  } else {
    const p = (v, of) => Math.round(1000 * v / of) / 10;
    rows = [[...top, t('col.what'), t('col.sure') + ' (%)', t('csv.x'), t('csv.y'), t('csv.w'), t('csv.h')],
      ...visible().map(b => [...common, t(`class.${mode}.${b.cls}`), Math.round(b.score * 100), p(b.x, photo.width), p(b.y, photo.height), p(b.w, photo.width), p(b.h, photo.height)])];
  }
  save(toCsv(rows, lang), `${mode}-${new Date().toISOString().slice(0, 10)}.csv`);
}

// ---------- controls ----------

const tabs = [...document.querySelectorAll('[data-mode]')];
tabs.forEach((b, i) => {
  b.addEventListener('click', () => { if (b.dataset.mode !== mode) choose(b.dataset.mode); });
  b.addEventListener('keydown', e => {
    const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault(); choose(tabs[(to + tabs.length) % tabs.length].dataset.mode, true);
  });
});
$('run').addEventListener('click', () => (busy ? stop() : look()));
$('file').addEventListener('change', e => { take(e.target.files[0]); e.target.value = ''; });
$('csv').addEventListener('click', exportCsv);
$('threshold').addEventListener('input', e => { now().threshold = Number(e.target.value); if (busy) $('threshold-value').textContent = percent(e.target.value); else render(); });
$('line-at').addEventListener('input', e => { now().line.at = e.target.value / 100; busy ? draw() : render(); });
for (const r of document.querySelectorAll('[name=axis]')) r.addEventListener('change', () => { now().line.axis = r.value; busy ? draw() : render(); });
const stage = $('stage');
stage.addEventListener('dragover', e => { e.preventDefault(); stage.classList.add('drop'); });
stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
stage.addEventListener('drop', e => { e.preventDefault(); stage.classList.remove('drop'); take(e.dataTransfer.files[0]); });

window.addEventListener('resize', () => { if (!busy) draw(); });

const title = () => { document.title = t('title'); };
config = await (await fetch('data/examples.json')).json();
for (const m of ['litter', 'road', 'traffic']) state[m] = fresh(config.thresholds[m]);
await startI18n(() => { title(); for (const b of $('examples').children) b.firstChild.alt = t(`example.${b.dataset.id}`); render(); });
title();
choose(['litter', 'road', 'traffic'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'litter');
