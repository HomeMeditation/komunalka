// Перевіряє, що нова версія рахує так само, як стара (app.js 1.2), на даних з ПК.
// Запуск: npm test   (шлях до старої версії і data.xml можна змінити змінними OLD_APP і DATA_XML)
import fs from 'node:fs';
import vm from 'node:vm';
import * as core from '../src/core.js';

const OLD_APP = process.env.OLD_APP || '/Users/ihor/files/Claude/Комуналка для телефону/iPhone/app.js';
const DATA_XML = process.env.DATA_XML || '/Users/ihor/files/Claude/Комуналка — дані ПК/data.xml';

// --- data.xml → записи синхронізації ---
const xml = fs.readFileSync(DATA_XML, 'utf8');
const blocks = tag => [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map(m => m[1]);
const get = (b, t) => { const m = b.match(new RegExp(`<${t}>([^<]*)</${t}>`)); return m ? m[1] : null; };
const records = [];
for (const b of blocks('Reading')) records.push({ type: 'reading', id: get(b, 'Id'), updatedAt: +get(b, 'UpdatedAt'), deleted: get(b, 'Deleted') === 'true',
  data: { date: get(b, 'Date').slice(0, 10), wk: +get(b, 'WaterKitchen'), wb: +get(b, 'WaterBath'), day: +get(b, 'Day'), night: +get(b, 'Night'), exclude: get(b, 'Exclude') === 'true', note: get(b, 'Note') } });
for (const b of blocks('Tariff')) records.push({ type: 'tariff', id: get(b, 'Id'), updatedAt: +get(b, 'UpdatedAt'), deleted: get(b, 'Deleted') === 'true',
  data: { from: get(b, 'From').slice(0, 10), water: +get(b, 'Water'), day: +get(b, 'Day'), nightCoef: +get(b, 'NightCoef'), osbb: +get(b, 'Osbb'), heating: +get(b, 'Heating'), rent: +get(b, 'Rent') } });
const share = [...(blocks('HeatingShare')[0] || '').matchAll(/<double>([^<]*)<\/double>/g)].map(m => +m[1]);
if (share.length === 12) records.push({ type: 'settings', id: 'heating', updatedAt: 5, data: { share } });
// Кілька вигаданих сум від орендодавця, щоб перевірити й розрахунки «прогноз vs орендодавець».
records.push({ type: 'settlement', id: 's1', updatedAt: 1, data: { from: '2024-10-01', to: '2024-11-01', amount: 9000, paid: 8900 } });
records.push({ type: 'settlement', id: 's2', updatedAt: 1, data: { from: '2025-06-01', to: '2025-06-01', amount: 2500 } });

// --- стара версія: розрахункова частина app.js у пісочниці ---
const src = fs.readFileSync(OLD_APP, 'utf8');
const part = src.slice(src.indexOf('const MONTHS ='), src.indexOf('// ---------------- Синхронізація'));
const store = {};
const ctx = vm.createContext({ localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, Intl, Math, JSON, Object, Date, String, Number, Array, isNaN });
const old = vm.runInContext(part + '\n;({ merge, rows, stats, forecastFor, toRecords })', ctx);
old.merge(JSON.parse(JSON.stringify(records)));

// --- нова версія ---
core.resetDb();
core.merge(JSON.parse(JSON.stringify(records)));

const strip = o => JSON.parse(JSON.stringify(o, (k, v) => k === 'r' ? (v && v.id) : v));
const a = strip(old.rows()), b = strip(core.rows());
const sa = strip(old.stats(old.rows())), sb = strip(core.stats(core.rows()));
let fails = 0;
const eq = (name, x, y) => { const ok = JSON.stringify(x) === JSON.stringify(y); if (!ok) { fails++; console.log('✗', name, '\n  стара:', JSON.stringify(x).slice(0, 400), '\n  нова: ', JSON.stringify(y).slice(0, 400)); } return ok; };

eq('кількість місяців', a.length, b.length);
a.forEach((m, i) => eq('місяць ' + m.period, m, b[i]));
eq('статистика', sa, sb);
eq('прогноз 2024-08…2025-12', old.forecastFor('2024-08-01', '2025-12-01', old.rows()), core.forecastFor('2024-08-01', '2025-12-01', core.rows()));
eq('записи для синхронізації', strip(old.toRecords()), strip(core.toRecords()));

const total = b.reduce((s, m) => s + m.utilities, 0);
console.log(`${b.length} міс. порівняно, разом комуналки ${core.money(total)}`);
console.log(fails ? `✗ розбіжностей: ${fails}` : '✓ усі суми збігаються зі старою версією до копійки');
process.exit(fails ? 1 : 0);
