// Сервер нагадувань Комуналки. Зберігає лише «адресу» телефона для сповіщень (Web Push), обраний час
// і місяць останніх внесених показників — щоб не нагадувати, коли показники вже є. Жодних сум і даних.
import { send, goodEndpoint } from './webpush.js';

const TZ = 'Europe/Kyiv', MAX_SUBS = 50;
const hhmm = s => /^([01]\d|2[0-3]):[0-5]\d$/.test(s || '') ? s : null;
const ym = s => /^\d{4}-(0[1-9]|1[0-2])$/.test(s || '') ? s : null;
const keyOf = async endpoint => 's:' + [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)))]
  .slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');

// Київський час: рік, місяць, день, хвилини від півночі, останній день місяця.
function kyiv(t) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(t)).map(x => [x.type, x.value]));
  const y = +p.year, m = +p.month, d = +p.day;
  return { y, m, d, min: +p.hour * 60 + +p.minute, last: new Date(Date.UTC(y, m, 0)).getUTCDate() };
}
const mins = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const monthStr = (y, m) => { const d = new Date(Date.UTC(y, m - 1, 1)); return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0'); };

const MSG = {
  eve: { title: 'Завтра 1-ше число', body: 'Не забудьте зняти показники лічильників: вода й світло.' },
  morn: { title: 'Час зняти показники', body: 'Вода (кухня, туалет/душ) і світло (день, ніч). Натисніть, щоб внести.' },
  test: { title: 'Комуналка', body: 'Сповіщення працюють. Так виглядатиме нагадування.' },
};
const push = async (env, key, s, msg) => {
  const r = await send(s.sub, { ...msg, url: env.SITE + '?new' }, env);
  if (r.status === 404 || r.status === 410) await env.KV.delete(key);   // сповіщення вимкнули або застосунок видалили
  return r.ok;
};

async function handle(path, b, env) {
  const endpoint = b?.sub?.endpoint || b?.endpoint;
  if (!goodEndpoint(endpoint)) return [400, 'bad endpoint'];
  const key = await keyOf(endpoint), was = await env.KV.get(key, 'json');
  if (path === '/unsubscribe') { await env.KV.delete(key); return [200, 'ok']; }
  if (path === '/subscribe') {
    const k = b.sub?.keys;
    if (!k || typeof k.p256dh !== 'string' || typeof k.auth !== 'string' || k.p256dh.length > 200 || k.auth.length > 50) return [400, 'bad keys'];
    if (!was && (await env.KV.list({ prefix: 's:', limit: MAX_SUBS })).keys.length >= MAX_SUBS) return [429, 'full'];
    const s = { sub: { endpoint, keys: { p256dh: k.p256dh, auth: k.auth } }, eve: hhmm(b.eve) || '20:00', morn: hhmm(b.morn) || '09:00', last: ym(b.last), sent: was?.sent || '' };
    await env.KV.put(key, JSON.stringify(s)); return [200, 'ok'];
  }
  if (!was) return [404, 'unknown'];
  if (path === '/update') {
    const s = { ...was, eve: hhmm(b.eve) || was.eve, morn: hhmm(b.morn) || was.morn, last: ym(b.last) ?? was.last };
    if (JSON.stringify(s) !== JSON.stringify(was)) await env.KV.put(key, JSON.stringify(s));
    return [200, 'ok'];
  }
  if (path === '/test') {
    if (Date.now() - (was.tested || 0) < 30000) return [429, 'wait'];
    await env.KV.put(key, JSON.stringify({ ...was, tested: Date.now() }));
    return await push(env, key, was, MSG.test) ? [200, 'sent'] : [502, 'failed'];
  }
  return [404, 'not found'];
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '', ok = env.ORIGINS.split(',').includes(origin);
    const cors = ok ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type', Vary: 'Origin' } : {};
    if (req.method === 'OPTIONS') return new Response(null, { status: ok ? 204 : 403, headers: cors });
    if (req.method !== 'POST' || !ok) return new Response('no', { status: 403 });
    const text = await req.text(); if (text.length > 4000) return new Response('too big', { status: 413, headers: cors });
    let b; try { b = JSON.parse(text); } catch { return new Response('bad json', { status: 400, headers: cors }); }
    const [status, out] = await handle(new URL(req.url).pathname, b, env);
    return new Response(out, { status, headers: cors });
  },
  // Кожні 5 хв: лише в останній день місяця (вечірнє) і 1-го числа (ранкове). Кожне нагадування — раз на день.
  async scheduled(event, env) {
    const k = kyiv(event.scheduledTime);
    if (k.d !== 1 && k.d !== k.last) return;
    let cursor;
    do {
      const l = await env.KV.list({ prefix: 's:', cursor });
      for (const { name } of l.keys) {
        const s = await env.KV.get(name, 'json'); if (!s) continue;
        const kind = k.d === k.last && k.min >= mins(s.eve) ? 'eve' : k.d === 1 && k.min >= mins(s.morn) ? 'morn' : null;
        if (!kind) continue;
        const tag = `${k.y}-${k.m}-${k.d}-${kind}`;
        if (s.sent === tag || k.min - mins(s[kind]) > 120) continue;           // уже надіслано або час давно минув
        const target = kind === 'eve' ? monthStr(k.y, k.m + 1) : monthStr(k.y, k.m); // місяць, за який чекаємо показники
        await env.KV.put(name, JSON.stringify({ ...s, sent: tag }));
        if (s.last && s.last >= target) continue;                               // показники вже внесено
        await push(env, name, s, MSG[kind]);
      }
      cursor = l.list_complete ? null : l.cursor;
    } while (cursor);
  },
};
