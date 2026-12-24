// Fills the method page from data/metrics.json, the file written by the measuring scripts.
import { startI18n, t, num, percent } from './i18n.js';

const $ = id => document.getElementById(id);
const pc = v => percent(v * 100);

function table(caption, heads, rows) {
  const box = document.createElement('div'), el = document.createElement('table');
  box.className = 'table'; box.tabIndex = 0; box.role = 'region'; box.setAttribute('aria-label', caption);
  el.createCaption().textContent = caption;
  const top = el.createTHead().insertRow();
  for (const h of heads) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = h; top.append(th); }
  const body = el.createTBody();
  for (const cells of rows) { const tr = body.insertRow(); for (const c of cells) tr.insertCell().textContent = c; }
  box.append(el);
  return box;
}

function show(m) {
  document.title = t('m.doc');
  const { litter, road, traffic } = m;
  const line = (name, r) => [t(name), pc(r.overall.recall), pc(r.overall.precision), num(r.ap50, 2)];
  const heads = [t('m.col.test'), t('m.col.recall'), t('m.col.precision'), t('m.col.ap')];
  $('short').replaceChildren(...[
    t('m.short.litter', { r: pc(litter.model.taco.overall.recall), p: pc(litter.model.taco.overall.precision) }),
    t('m.short.road', { r: pc(road.model.test.overall.recall), p: pc(road.model.test.overall.precision) }),
    t('m.short.traffic', { a: num(traffic.avenue.model.found), b: num(traffic.avenue.truth) }),
  ].map(x => { const li = document.createElement('li'); li.textContent = x; return li; }));
  $('litter').replaceChildren(table(t('m.cap.litter', { s: pc(litter.model.taco.threshold) }), heads, [
    line('m.row.taco', litter.model.taco), line('m.row.taco.base', litter.baseline.taco),
    line('m.row.plasto', litter.model.plastopol), line('m.row.plasto.base', litter.baseline.plastopol)]));
  $('road').replaceChildren(table(t('m.cap.road', { s: pc(road.model.test.threshold) }), heads, [
    line('m.row.road', road.model.test), line('m.row.road.base', road.baseline.test),
    line('m.row.czech', road.model.test_czech), line('m.row.czech.base', road.baseline.test_czech)]));
  $('road-photos').replaceChildren(table(t('m.cap.photos'), [t('m.col.test'), t('m.col.damaged'), t('m.col.clean')],
    [['m.row.road', road.model.test], ['m.row.road.base', road.baseline.test], ['m.row.czech', road.model.test_czech], ['m.row.czech.base', road.baseline.test_czech]]
      .map(([k, r]) => [t(k), pc(r.photo.flagged), pc(r.photo.false_alarm)])));
  $('road-classes').replaceChildren(table(t('m.cap.classes'), [t('col.what'), t('m.col.boxes'), t('m.col.recall'), t('m.col.precision')],
    Object.values(road.model.test.classes).map((c, i) => [t(`class.road.${i}`), num(c.truth), pc(c.recall), pc(c.precision)])));
  $('traffic').replaceChildren(table(t('m.cap.traffic'), [t('m.col.clip'), t('m.col.truth'), t('m.col.found'), t('m.col.wrong')],
    ['avenue', 'street', 'badline'].flatMap(k => ['model', 'motion'].map(w => [`${t(`m.clip.${k}`)}, ${t(`m.way.${w}`)}`, num(traffic[k].truth), num(traffic[k][w].found), num(traffic[k][w].wrong)]))));
}

const metrics = await (await fetch('data/metrics.json')).json();
await startI18n(() => show(metrics));
show(metrics);
