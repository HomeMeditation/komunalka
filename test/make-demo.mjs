// Для перегляду на localhost: перетворює data.xml з ПК у .dev/demo.json (не публікується).
import fs from 'node:fs';
const xml = fs.readFileSync(process.env.DATA_XML || '/Users/ihor/Claude/Комуналка — дані ПК/data.xml', 'utf8');
const blocks = tag => [...xml.matchAll(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g'))].map(m => m[1]);
const get = (b, t) => { const m = b.match(new RegExp(`<${t}>([^<]*)</${t}>`)); return m ? m[1] : null; };
const out = [];
for (const b of blocks('Reading')) out.push({ type: 'reading', id: get(b, 'Id'), updatedAt: +get(b, 'UpdatedAt'), deleted: get(b, 'Deleted') === 'true',
  data: { date: get(b, 'Date').slice(0, 10), wk: +get(b, 'WaterKitchen'), wb: +get(b, 'WaterBath'), day: +get(b, 'Day'), night: +get(b, 'Night'), exclude: get(b, 'Exclude') === 'true', note: get(b, 'Note') } });
for (const b of blocks('Tariff')) out.push({ type: 'tariff', id: get(b, 'Id'), updatedAt: +get(b, 'UpdatedAt'), deleted: get(b, 'Deleted') === 'true',
  data: { from: get(b, 'From').slice(0, 10), water: +get(b, 'Water'), day: +get(b, 'Day'), nightCoef: +get(b, 'NightCoef'), osbb: +get(b, 'Osbb'), heating: +get(b, 'Heating'), rent: +get(b, 'Rent') } });
const share = [...(blocks('HeatingShare')[0] || '').matchAll(/<double>([^<]*)<\/double>/g)].map(m => +m[1]);
if (share.length === 12) out.push({ type: 'settings', id: 'heating', updatedAt: 1, data: { share } });
fs.mkdirSync('.dev', { recursive: true });
fs.writeFileSync('.dev/demo.json', JSON.stringify(out));
console.log('.dev/demo.json:', out.length, 'записів');
