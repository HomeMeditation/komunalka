// Дані, розрахунки й синхронізація. Логіку перенесено без змін зі старої версії (app.js 1.2),
// щоб суми збігалися до копійки з ПК, Android і таблицею. Перевірка: npm test.

// ---------------- Допоміжне ----------------

export const MONTHS = ['Січень', 'Лютий', 'Березень', 'Квітень', 'Травень', 'Червень', 'Липень', 'Серпень', 'Вересень', 'Жовтень', 'Листопад', 'Грудень'];
export const MONTHS_GEN = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
export const MONTHS_SHORT = ['січ', 'лют', 'бер', 'кві', 'тра', 'чер', 'лип', 'сер', 'вер', 'жов', 'лис', 'гру'];

const fmt = d => new Intl.NumberFormat('uk-UA', { minimumFractionDigits: d, maximumFractionDigits: d });
const nf2 = fmt(2), nf1 = fmt(1), nf3 = fmt(3);
export const nf0 = fmt(0);
export const money = v => nf2.format(v) + ' ₴';
export const num = (v, d) => (d === 0 ? nf0 : d === 1 ? nf1 : d === 3 ? nf3 : nf2).format(v);
export const r2 = v => Math.round(v * 100 + (v >= 0 ? 1e-7 : -1e-7)) / 100;
const pad = n => String(n).padStart(2, '0');
export const plain = v => String(v).replace('.', ',');

// Дати зберігаються рядками «РРРР-ММ-ДД».
const iso = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
export const ymd = s => s.split('-').map(Number);
export const addMonths = (s, n) => { let [y, m] = ymd(s); m += n; y += Math.floor((m - 1) / 12); m = (((m - 1) % 12) + 12) % 12 + 1; return iso(y, m, 1); };
export const periodOf = s => addMonths(s, -1);
export const monthName = s => { const [y, m] = ymd(s); return MONTHS[m - 1] + ' ' + y; };
export const monthIdx = s => ymd(s)[1] - 1;
export const dmy = s => { const [y, m, d] = ymd(s); return `${pad(d)}.${pad(m)}.${y}`; };
export const monthText = s => { const [y, m] = ymd(s); return pad(m) + '.' + y; };
export const today = () => { const d = new Date(); return iso(d.getFullYear(), d.getMonth() + 1, d.getDate()); };
export function parseDMY(t) {
  const p = String(t).trim().split(/[./-]/);
  if (p.length !== 3) return null;
  let [d, m, y] = p.map(Number);
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (!y || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return iso(y, m, d);
}
export function parseMonth(t) {
  const p = String(t).trim().split(/[./-]/);
  if (p.length === 2) { const m = +p[0], y = +p[1]; return m >= 1 && m <= 12 && y > 1900 ? iso(y, m, 1) : null; }
  if (p.length === 3) { const v = parseDMY(t); return v ? v.slice(0, 8) + '01' : null; }
  return null;
}
export function parseNum(t) {
  const v = String(t).replace(/[\s ]/g, '').replace(',', '.');
  return v === '' || isNaN(+v) ? null : +v;
}
export const periodText = s => {
  const [fy, fm] = ymd(s.from), [ty, tm] = ymd(s.to);
  if (s.from === s.to) return monthName(s.from);
  if (fy === ty) return MONTHS[fm - 1] + ' – ' + MONTHS[tm - 1].toLowerCase() + ' ' + ty;
  return monthName(s.from) + ' – ' + monthName(s.to).toLowerCase();
};

// ---------------- Дані ----------------

export const DEFAULT_SHARE = [1, 1, 1, 0.5, 0, 0, 0, 0, 0, 0.5, 1, 1];
export const DEFAULT_TARIFF = { id: 't-2024-06-01', updatedAt: 0, deleted: false, from: '2024-06-01', water: 30.384, day: 4.32, nightCoef: 0.5, osbb: 1272.03, heating: 1600, rent: 18000 };
const KEY = 'komunalka.records', SKEY = 'komunalka.settings';
const hasLS = typeof localStorage !== 'undefined';

export let db = { readings: {}, tariffs: {}, settlements: {}, heating: { share: DEFAULT_SHARE.slice(), updatedAt: 0 } };
// showSettlements — показувати вкладку «Розрахунки» (налаштування лише цього пристрою).
export const settings = { url: '', token: '', lastSync: 0, showSettlements: true, theme: 'glass', readingsSum: 'wl' };

export function resetDb() { db = { readings: {}, tariffs: {}, settlements: {}, heating: { share: DEFAULT_SHARE.slice(), updatedAt: 0 } }; }

if (hasLS) {
  try { merge(JSON.parse(localStorage.getItem(KEY) || '[]')); } catch (e) { /* порожньо */ }
  try { Object.assign(settings, JSON.parse(localStorage.getItem(SKEY) || '{}')); } catch (e) { /* порожньо */ }
}

export function save() { if (hasLS) localStorage.setItem(KEY, JSON.stringify(toRecords())); }
export function saveSettings() { if (hasLS) localStorage.setItem(SKEY, JSON.stringify(settings)); }

// Формат записів спільний з ПК, Android і Google-скриптом: { type, id, updatedAt, deleted, data }.
export function toRecords() {
  const out = [];
  const rec = (type, o, data) => out.push({ type, id: o.id, updatedAt: o.updatedAt, deleted: !!o.deleted, data });
  Object.values(db.readings).forEach(r => rec('reading', r, { date: r.date, wk: r.wk, wb: r.wb, day: r.day, night: r.night, exclude: !!r.exclude, note: r.note || null }));
  Object.values(db.tariffs).forEach(t => rec('tariff', t, { from: t.from, water: t.water, day: t.day, nightCoef: t.nightCoef, osbb: t.osbb, heating: t.heating, rent: t.rent }));
  Object.values(db.settlements).forEach(s => rec('settlement', s, { said: s.said || null, from: s.from, to: s.to, amount: s.amount, paid: s.paid == null ? null : s.paid, note: s.note || null }));
  out.push({ type: 'settings', id: 'heating', updatedAt: db.heating.updatedAt, deleted: false, data: { share: db.heating.share } });
  return out;
}

// Злиття: для кожного ідентифікатора перемагає новіша зміна.
export function merge(records) {
  for (const o of records || []) {
    if (!o || !o.type || !o.id) continue;
    const upd = +o.updatedAt || 0, del = !!o.deleted, d = o.data || {};
    const newer = map => !map[o.id] || map[o.id].updatedAt < upd;
    try {
      if (o.type === 'reading' && newer(db.readings)) {
        db.readings[o.id] = { id: o.id, updatedAt: upd, deleted: del, date: d.date, wk: +d.wk || 0, wb: +d.wb || 0, day: +d.day || 0, night: +d.night || 0, exclude: !!d.exclude, note: d.note || null };
      } else if (o.type === 'tariff' && newer(db.tariffs)) {
        db.tariffs[o.id] = { id: o.id, updatedAt: upd, deleted: del, from: d.from, water: +d.water || 0, day: +d.day || 0, nightCoef: d.nightCoef == null ? 0.5 : +d.nightCoef, osbb: +d.osbb || 0, heating: +d.heating || 0, rent: +d.rent || 0 };
      } else if (o.type === 'settlement' && newer(db.settlements)) {
        db.settlements[o.id] = { id: o.id, updatedAt: upd, deleted: del, said: d.said || null, from: d.from, to: d.to, amount: +d.amount || 0, paid: d.paid == null ? null : +d.paid, note: d.note || null };
      } else if (o.type === 'settings' && o.id === 'heating' && upd > db.heating.updatedAt && Array.isArray(d.share) && d.share.length === 12) {
        db.heating = { share: d.share.map(Number), updatedAt: upd };
      }
    } catch (e) { /* пошкоджений запис пропускаємо */ }
  }
}

const live = map => Object.values(map).filter(x => !x.deleted);
export const readings = () => live(db.readings).sort((a, b) => a.date < b.date ? -1 : 1);
export const tariffs = () => live(db.tariffs).sort((a, b) => a.from < b.from ? -1 : 1);
export const settlements = () => live(db.settlements).sort((a, b) => a.from < b.from ? -1 : 1);

// ---------------- Розрахунки ----------------

export function tariffFor(period) {
  const list = tariffs();
  if (!list.length) return DEFAULT_TARIFF;
  let t = list[0];
  for (const x of list) if (x.from <= period) t = x;
  return t;
}

export function fill(m) {
  const t = tariffFor(m.period);
  m.kwh = m.kwhDay + m.kwhNight;
  m.waterCost = r2(m.waterM3 * t.water);
  m.lightCost = r2((m.kwhDay + m.kwhNight * t.nightCoef) * t.day);
  m.osbb = t.osbb;
  m.heating = r2(t.heating * db.heating.share[monthIdx(m.period)]);
  m.utilities = r2(m.waterCost + m.lightCost + m.osbb + m.heating);
  m.rent = t.rent;
  m.withRent = r2(m.utilities + m.rent);
  return m;
}

export function compute(prev, cur) {
  return fill({ r: cur, period: periodOf(cur.date), exclude: !!cur.exclude,
    waterM3: (cur.wk - prev.wk) + (cur.wb - prev.wb), kwhDay: cur.day - prev.day, kwhNight: cur.night - prev.night });
}

export function rows() {
  const rs = readings();
  const out = [];
  for (let i = 1; i < rs.length; i++) out.push(compute(rs[i - 1], rs[i]));
  const inc = out.filter(m => !m.exclude);
  if (inc.length) {
    const avg = f => inc.reduce((s, m) => s + f(m), 0) / inc.length;
    const aw = avg(m => m.waterM3), ak = avg(m => m.kwh), mx = Math.max(...inc.map(m => m.utilities));
    out.forEach(m => { m.waterHigh = m.waterM3 > 1.3 * aw; m.lightHigh = m.kwh > 1.3 * ak; m.isMax = !m.exclude && m.utilities === mx; });
  }
  return out;
}

export const forecastFor = (from, to, rs) => r2(rs.filter(m => m.period >= from && m.period <= to).reduce((s, m) => s + m.utilities, 0));

export function stats(rs) {
  if (!rs.length) return null;
  const inc = rs.filter(m => !m.exclude);
  const since = addMonths(rs[rs.length - 1].period, -12);
  const l12 = inc.filter(m => m.period > since);
  const avg = (a, f) => a.length ? a.reduce((s, m) => s + f(m), 0) / a.length : 0;
  const years = {};
  inc.forEach(m => { const y = m.period.slice(0, 4); (years[y] = years[y] || []).push(m); });
  let said = 0, fc = 0;
  settlements().forEach(s => { said += s.amount; fc += forecastFor(s.from, s.to, rs); });
  // Прогноз на поточний місяць: той самий місяць рік тому або середнє останніх 3.
  const nextP = addMonths(rs[rs.length - 1].period, 1);
  const ly = rs.find(m => m.period === addMonths(nextP, -12));
  let next;
  if (ly) next = fill({ period: nextP, waterM3: ly.waterM3, kwhDay: ly.kwhDay, kwhNight: ly.kwhNight, basis: 'за споживанням: ' + monthName(ly.period).toLowerCase() });
  else {
    const l3 = (inc.length ? inc : rs).slice(-3);
    next = fill({ period: nextP, waterM3: Math.round(avg(l3, m => m.waterM3)), kwhDay: Math.round(avg(l3, m => m.kwhDay)), kwhNight: Math.round(avg(l3, m => m.kwhNight)), basis: 'за середнім останніх 3 міс.' });
  }
  return {
    last: rs[rs.length - 1], prev: rs[rs.length - 2], next,
    max: inc.reduce((a, m) => !a || m.utilities > a.utilities ? m : a, null),
    min: inc.reduce((a, m) => !a || m.utilities < a.utilities ? m : a, null),
    avg12: avg(l12, m => m.utilities), avgKwh12: avg(l12, m => m.kwh), avgWater12: avg(l12, m => m.waterM3),
    years: Object.keys(years).sort().map(y => ({ year: y, count: years[y].length, water: years[y].reduce((s, m) => s + m.waterM3, 0),
      kwh: years[y].reduce((s, m) => s + m.kwh, 0), utilities: years[y].reduce((s, m) => s + m.utilities, 0) })),
    said, forecast: fc,
  };
}

// ---------------- Сховище для React ----------------
// Компоненти підписуються на зміни; version росте після кожної зміни даних чи стану синхронізації.

let version = 0;
const listeners = new Set();
export const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn); };
export const getVersion = () => version;
const emit = () => { version++; listeners.forEach(fn => fn()); };

export function change(fn) {
  fn(Date.now());
  save();
  emit();
  sync();
}

export function setHeating(m, v) {
  const share = db.heating.share.slice();
  share[m] = v;
  db.heating = { share, updatedAt: Date.now() };
  save();
  emit();
  sync();
}

export const newId = () => crypto.randomUUID ? crypto.randomUUID().replace(/-/g, '') : Date.now().toString(36) + Math.random().toString(36).slice(2);

// ---------------- Синхронізація ----------------

export let syncState = { s: 'idle' };
let syncPending = false;
export const syncConfigured = () => !!(settings.url && settings.token);

export async function sync() {
  if (!syncConfigured()) return;
  if (syncState.s === 'run') { syncPending = true; return; }
  syncState = { s: 'run' };
  emit();
  try {
    // text/plain — «простий» запит без попередньої перевірки CORS; перенаправлення Apps Script браузер проходить сам.
    const res = await fetch(settings.url, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: settings.token, records: toRecords() }) });
    const text = await res.text();
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('Таблиця відповіла не так, як очікувалося. Перевірте адресу (має закінчуватися на /exec).'); }
    if (!j.ok) throw new Error(j.error || 'Невідома помилка синхронізації');
    merge(j.records);
    save();
    settings.lastSync = Date.now();
    saveSettings();
    syncState = { s: 'ok', at: settings.lastSync };
  } catch (e) {
    syncState = { s: 'err', msg: e instanceof TypeError ? 'Немає зв\'язку з таблицею — дані збережено на телефоні' : e.message };
  }
  emit();
  if (syncPending) { syncPending = false; sync(); }
}

export function syncText() {
  if (!syncConfigured()) return null;
  const t = ms => new Date(ms).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
  if (syncState.s === 'run') return 'Синхронізація…';
  if (syncState.s === 'ok') return 'Синхронізовано о ' + t(syncState.at);
  if (syncState.s === 'err') return syncState.msg;
  return settings.lastSync ? 'Остання синхронізація: ' + new Date(settings.lastSync).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : null;
}

export function saveSync(url, token) {
  settings.url = url.trim(); settings.token = token.trim();
  saveSettings();
  emit();
  if (syncConfigured()) sync();
  return syncConfigured();
}

export function setPref(key, value) {
  settings[key] = value;
  saveSettings();
  emit();
}

// Підсумки по роках у тому самому вигляді, що й місяць (для діаграми «По роках»).
// Лише складає вже пораховані суми місяців; місяці «не враховувати» не входять, як і в stats().years.
export function yearRows(rs) {
  const by = {};
  rs.filter(m => !m.exclude).forEach(m => {
    const y = m.period.slice(0, 4);
    const t = by[y] || (by[y] = { year: y, count: 0, waterM3: 0, kwhDay: 0, kwhNight: 0, kwh: 0, waterCost: 0, lightCost: 0, osbb: 0, heating: 0, utilities: 0, rent: 0, withRent: 0 });
    t.count++;
    for (const k of ['waterM3', 'kwhDay', 'kwhNight', 'kwh', 'waterCost', 'lightCost', 'osbb', 'heating', 'utilities', 'rent', 'withRent']) t[k] += m[k];
  });
  return Object.keys(by).sort().map(y => { const t = by[y]; for (const k of ['waterCost', 'lightCost', 'osbb', 'heating', 'utilities', 'rent', 'withRent']) t[k] = r2(t[k]); return t; });
}
