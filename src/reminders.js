// Нагадування про показники — лише в Android-застосунку (Capacitor).
// Як у старому Android-застосунку: ввечері останнього дня місяця («завтра 1-ше») і зранку 1-го числа.
// Нагадування не приходить, якщо показники за цей місяць уже внесено.
// Сповіщення плануються наперед на рік і переплановуються після кожної зміни даних чи налаштувань.
import { Capacitor } from '@capacitor/core';
import * as C from './core.js';

export const nativeReminders = () => Capacitor.getPlatform() === 'android';
export const DEFAULTS = { remind: true, remindEvening: '20:00', remindMorning: '09:00' };
export const pref = k => C.settings[k] ?? DEFAULTS[k];

// Плагін Capacitor не можна повертати з async-функції напряму: await прийме його за проміс і викличе .then().
let box;
const ln = async () => box || (box = { L: (await import('@capacitor/local-notifications')).LocalNotifications });

const CHANNEL = 'reminders';
const at = (y, m, d, hhmm) => { const [h, mi] = hhmm.split(':').map(Number); return new Date(y, m, d, h, mi, 0, 0); };
const monthKey = (y, m) => { const d = new Date(y, m, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };

// Список нагадувань на найближчі 12 місяців.
export function plan(now = new Date()) {
  const taken = new Set(C.readings().map(r => r.date.slice(0, 7))); // місяці, за які вже зняті показники
  const out = [];
  for (let i = 0; i < 13; i++) {
    const y = now.getFullYear(), m = now.getMonth() + i;
    const first = new Date(y, m, 1), Y = first.getFullYear(), M = first.getMonth();
    const id = (Y % 100) * 100 + M + 1; // напр. 2612
    const lastDay = new Date(Y, M + 1, 0).getDate();
    const eve = at(Y, M, lastDay, pref('remindEvening'));
    if (eve > now && !taken.has(monthKey(Y, M + 1)))
      out.push({ id: 100000 + id, at: eve, title: 'Завтра 1-ше число', body: 'Не забудьте зняти показники лічильників: вода й світло.' });
    const morn = at(Y, M, 1, pref('remindMorning'));
    if (morn > now && !taken.has(monthKey(Y, M)))
      out.push({ id: 200000 + id, at: morn, title: 'Час зняти показники', body: 'Вода (кухня, туалет/душ) і світло (день, ніч). Натисніть, щоб внести.' });
  }
  return out;
}

const toNative = n => ({
  id: n.id, title: n.title, body: n.body, largeBody: n.body, channelId: CHANNEL,
  smallIcon: 'ic_stat_komunalka', iconColor: '#FF8A2B', extra: { open: 'reading' },
  schedule: { at: n.at, allowWhileIdle: true },
});

let busy = Promise.resolve();
export function reschedule() {
  if (!nativeReminders()) return busy;
  busy = busy.then(async () => {
    const { L } = await ln();
    const { notifications } = await L.getPending();
    if (notifications.length) await L.cancel({ notifications: notifications.map(n => ({ id: n.id })) });
    if (!pref('remind')) return;
    if ((await L.checkPermissions()).display !== 'granted') return;
    await L.createChannel({ id: CHANNEL, name: 'Нагадування про показники', importance: 4, visibility: 1 });
    const list = plan();
    if (list.length) await L.schedule({ notifications: list.map(toNative) });
  }).catch(e => console.error('[reminders] reschedule', e));
  return busy;
}

// Чи дозволені сповіщення: 'granted' | 'denied' | 'prompt'.
export async function permission() {
  if (!nativeReminders()) return 'denied';
  try { const p = (await (await ln()).L.checkPermissions()).display; return p; }
  catch (e) { console.error('[reminders] permission', e); return 'denied'; }
}

export async function setEnabled(on) {
  if (on) {
    const { L } = await ln();
    let p = (await L.checkPermissions()).display;
    if (p !== 'granted') p = (await L.requestPermissions()).display;
    if (p !== 'granted') { C.setPref('remind', false); return false; }
  }
  C.setPref('remind', on);
  await reschedule();
  return true;
}

export function setTime(key, v) { C.setPref(key, v); reschedule(); }

// Приклад сповіщення через 3 секунди.
export async function test() {
  const { L } = await ln();
  if ((await L.checkPermissions()).display !== 'granted' && (await L.requestPermissions()).display !== 'granted') return false;
  await L.createChannel({ id: CHANNEL, name: 'Нагадування про показники', importance: 4, visibility: 1 });
  await L.schedule({ notifications: [toNative({ id: 99, at: new Date(Date.now() + 3000), title: 'Час зняти показники', body: 'Так виглядатиме нагадування. Натисніть, щоб внести показники.' })] });
  return true;
}

// Запуск: торкання сповіщення відкриває форму показників; після змін даних — переплановуємо.
export async function initReminders(openReading) {
  if (!nativeReminders()) return;
  const { L } = await ln();
  L.addListener('localNotificationActionPerformed', a => { if (a.notification?.extra?.open === 'reading') openReading(); });
  if (pref('remind') && (await L.checkPermissions()).display === 'prompt') await setEnabled(true);
  else reschedule();
  let t;
  C.subscribe(() => { clearTimeout(t); t = setTimeout(reschedule, 1500); });
}
