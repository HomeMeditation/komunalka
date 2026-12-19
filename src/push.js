// Нагадування у вебверсії (iPhone, Mac/ПК у браузері): Web Push через окремий сервер komunalka-push на Cloudflare.
// Сервер знає лише «адресу» пристрою для сповіщень, обраний час і місяць останніх показників (щоб не нагадувати, коли вже внесено).
// На iPhone працює лише з ярлика на початковому екрані (iOS 16.4+). Android-застосунок має свої нагадування (reminders.js).
import * as C from './core.js';
import { DEFAULTS } from './reminders.js';

const SERVER = 'https://komunalka-push.lavrykpl.workers.dev';
const VAPID = 'BGJCTrcD_aMU4cbG4bPBTciT2VzTs2QJ_x4sOa0ww8MG2vD66pALoaFXyJSJfPi5x0WWduPzQJ4suba5oA2iZYY';
const LS = 'komunalka-push';

const mode = import.meta.env.MODE;
export const supported = () => mode !== 'android' && mode !== 'mac' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// iPhone у Safari (не з ярлика) — сповіщення недоступні, треба додати на початковий екран.
export const needsHomeScreen = () => ios() && !standalone();

export const pref = k => C.settings[k] ?? DEFAULTS[k];
const lastMonth = () => { const r = C.readings(); return r.length ? r[r.length - 1].date.slice(0, 7) : null; };
const keyBytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const post = (path, body) => fetch(SERVER + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
const state = () => ({ eve: pref('remindEvening'), morn: pref('remindMorning'), last: lastMonth() });

async function current() {
  if (!supported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}
// Останній відомий стан без очікування — щоб «Профіль» одразу малювався правильно.
export const wasOn = () => 'Notification' in window && Notification.permission === 'granted' && !!localStorage.getItem(LS);
export async function isOn() { return supported() && Notification.permission === 'granted' && !!(await current()); }

// Увімкнути: дозвіл (натискає користувач) → підписка → сервер.
export async function enable() {
  if (await Notification.requestPermission() !== 'granted') return 'denied';
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) });
  const r = await post('/subscribe', { sub: sub.toJSON(), ...state() });
  if (!r.ok) return 'server';
  localStorage.setItem(LS, JSON.stringify(state()));
  return 'ok';
}
export async function disable() {
  const sub = await current();
  if (sub) { await post('/unsubscribe', { endpoint: sub.endpoint }).catch(() => {}); await sub.unsubscribe(); }
  localStorage.removeItem(LS);
}
export async function test() { const sub = await current(); return !!sub && (await post('/test', { endpoint: sub.endpoint })).ok; }
export function setTime(key, v) { C.setPref(key, v); sync(); }

// Після змін (нові показники, інший час) — повідомити сервер, лише якщо щось змінилось.
export async function sync() {
  try {
    const sub = await current(); if (!sub) return;
    const now = state(), was = localStorage.getItem(LS);
    if (was === JSON.stringify(now)) return;
    const r = await post('/update', { endpoint: sub.endpoint, ...now });
    if (r.status === 404) await post('/subscribe', { sub: sub.toJSON(), ...now });
    localStorage.setItem(LS, JSON.stringify(now));
  } catch (e) { console.error('[push] sync', e); }
}
export function initPush() {
  if (!supported()) return;
  sync();
  let t; C.subscribe(() => { clearTimeout(t); t = setTimeout(sync, 2000); });
}
