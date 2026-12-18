import { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as C from './core.js';
import { money, monthName, periodOf, dmy, plain, parseDMY, parseNum, parseMonth, monthText, addMonths, today } from './core.js';
import { Icon } from './icons.jsx';
import { Button, Field, Toggle, Breakdown, Line, toast, ask } from './ui.jsx';

// Помилка під формою з'являється з легким «трусінням».
const Err = ({ text }) => (
  <AnimatePresence mode="wait">
    {text && <motion.div key={text} className="err" initial={{ opacity: 0, x: 0 }} animate={{ opacity: 1, x: [0, -8, 8, -5, 5, 0] }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }}>{text}</motion.div>}
  </AnimatePresence>
);
const Calc = ({ k, children }) => (
  <motion.div className="calc" layout transition={{ type: 'spring', stiffness: 300, damping: 30 }}>
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={k} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>{children}</motion.div>
    </AnimatePresence>
  </motion.div>
);

async function remove(map, item, what, message, done) {
  if (!await ask('Видалити ' + what + '?', 'Запис зникне і на інших пристроях після синхронізації.')) return;
  C.change(now => { map[item.id] = Object.assign({}, item, { deleted: true, updatedAt: now }); });
  done(); toast(message);
}

// ---------------- Показники ----------------

export function ReadingEditor({ old, done }) {
  const all = C.readings(), last = all[all.length - 1];
  const def = last ? addMonths(last.date, 1) : today().slice(0, 8) + '01';
  const v = x => old ? plain(x) : '';
  const [f, setF] = useState({ date: dmy(old ? old.date : def), day: v(old && old.day), night: v(old && old.night), wk: v(old && old.wk), wb: v(old && old.wb), ex: old ? old.exclude : false, note: old ? old.note || '' : '' });
  const [err, setErr] = useState('');
  const set = k => val => { setF(o => ({ ...o, [k]: val })); setErr(''); };

  const d = parseDMY(f.date);
  const others = all.filter(r => !old || r.id !== old.id);
  const prev = d ? others.filter(r => r.date < d).pop() : null;
  const next = d ? others.find(r => r.date > d) : null;
  const nums = [f.wk, f.wb, f.day, f.night].map(parseNum);
  const help = k => prev ? 'попередній: ' + plain(prev[k]) : '';

  let calc, ck;
  if (!prev) { ck = 'first'; calc = <span className="muted small">Це найперші показники — з них почнеться відлік.</span>; }
  else if (!d || nums.some(x => x == null)) { ck = 'wait'; calc = <span className="muted small">Введіть усі чотири показники — тут з'явиться розрахунок.</span>; }
  else { ck = 'ok'; const [wk, wb, day, night] = nums; calc = <Breakdown m={C.compute(prev, { date: d, wk, wb, day, night })} />; }

  const save = () => {
    if (!d) return setErr('Вкажіть дату у форматі 01.11.2026.');
    if (nums.some(x => x == null)) return setErr('Заповніть усі чотири показники числами.');
    if (others.some(r => r.date === d)) return setErr('Показники на цю дату вже є.');
    const names = ['кухня', 'туалет/душ', 'світло день', 'світло ніч'], keys = ['wk', 'wb', 'day', 'night'];
    for (let i = 0; i < 4; i++) {
      if (prev && nums[i] < prev[keys[i]]) return setErr(`Показник «${names[i]}» менший за попередній (${plain(prev[keys[i]])}).`);
      if (next && nums[i] > next[keys[i]]) return setErr(`Показник «${names[i]}» більший за наступний місяць (${plain(next[keys[i]])}).`);
    }
    const [wk, wb, day, night] = nums, id = 'r-' + d, note = f.note.trim() || null;
    C.change(now => {
      if (old && old.id !== id) C.db.readings[old.id] = Object.assign({}, old, { deleted: true, updatedAt: now });
      C.db.readings[id] = { id, updatedAt: now, deleted: false, date: d, wk, wb, day, night, exclude: f.ex, note };
    });
    done();
    toast(old ? 'Зміни збережено' : 'Показники за ' + monthName(periodOf(d)).toLowerCase() + ' додано');
  };

  return <>
    <Field id="rDate" label="Дата зняття показників" value={f.date} onChange={set('date')} hint="дд.мм.рррр" bad={!d}
      help={d ? 'Споживання за ' + monthName(periodOf(d)).toLowerCase() : 'Невірна дата'} />
    {/* Назви груп — як на «Місячному»: тихий сірий підпис із крапкою кольору категорії */}
    <div className="group-title sec"><span className="dot" style={{ background: 'var(--light)' }} />Світло</div>
    <div className="pair">
      <Field id="rDay" label="День (1.5.8.2)" value={f.day} onChange={set('day')} num help={help('day')} autoFocus={!old} />
      <Field id="rNight" label="Ніч (1.5.8.1)" value={f.night} onChange={set('night')} num help={help('night')} />
    </div>
    <div className="group-title sec"><span className="dot" style={{ background: 'var(--water)' }} />Вода</div>
    <div className="pair">
      <Field id="rWk" label="Кухня, м³" value={f.wk} onChange={set('wk')} num help={help('wk')} />
      <Field id="rWb" label="Туалет/душ, м³" value={f.wb} onChange={set('wb')} num help={help('wb')} />
    </div>
    <Calc k={ck}>{calc}</Calc>
    <Toggle on={f.ex} onChange={set('ex')} label="Не враховувати в підсумках" />
    <Field id="rNote" label="Примітка" value={f.note} onChange={set('note')} hint="наприклад: були у відпустці" />
    <Err text={err} />
    <Button icon="check" onClick={save}>Зберегти</Button>
    {old && <Button kind="danger" icon="trash" style={{ marginTop: 6 }} onClick={() => remove(C.db.readings, old, 'показники', 'Показники видалено', done)}>Видалити</Button>}
  </>;
}

// ---------------- Суми від орендодавця ----------------

export function SettlementEditor({ old, done }) {
  const rs = C.rows(), lastP = rs.length ? rs[rs.length - 1].period : today().slice(0, 8) + '01';
  const [f, setF] = useState({ said: old ? (old.said ? dmy(old.said) : '') : dmy(today()), from: monthText(old ? old.from : lastP), to: monthText(old ? old.to : lastP),
    amount: old ? plain(old.amount) : '', paid: old && old.paid != null ? plain(old.paid) : '', note: old ? old.note || '' : '' });
  const [err, setErr] = useState('');
  const set = k => val => { setF(o => ({ ...o, [k]: val })); setErr(''); };

  const fr = parseMonth(f.from), to = parseMonth(f.to), a = parseNum(f.amount);
  let calc, ck = 'p';
  if (!fr || !to || to < fr) calc = <span className="muted small">Вкажіть період, наприклад 08.2024 – 09.2024.</span>;
  else {
    ck = 'ok';
    const fc = C.forecastFor(fr, to, rs), n = rs.filter(m => m.period >= fr && m.period <= to).length;
    calc = <>
      <Line color="var(--accent)" label={`Мій прогноз · ${n} міс.`} value={money(fc)} />
      {a != null && <Line color={Math.abs(a - fc) <= fc * 0.02 ? 'var(--good)' : 'var(--warn)'} label="Різниця" value={(a - fc > 0 ? '+' : '') + money(a - fc)} />}
    </>;
  }

  const save = () => {
    if (!fr || !to) return setErr('Вкажіть період у форматі 08.2024.');
    if (to < fr) return setErr('Кінець періоду раніше за початок.');
    if (a == null) return setErr('Вкажіть суму числом.');
    const saidT = f.said.trim(), said = saidT ? parseDMY(saidT) : null;
    if (saidT && !said) return setErr('Дата має бути у форматі 01.11.2026.');
    const paidT = f.paid.trim(), paid = paidT ? parseNum(paidT) : null;
    if (paidT && paid == null) return setErr('«Фактично сплатили» має бути числом.');
    const id = old ? old.id : C.newId();
    C.change(now => { C.db.settlements[id] = { id, updatedAt: now, deleted: false, said, from: fr, to, amount: a, paid, note: f.note.trim() || null }; });
    done(); toast(old ? 'Зміни збережено' : 'Суму додано');
  };

  return <>
    <Field id="sSaid" label="Коли назвали суму" value={f.said} onChange={set('said')} hint="дд.мм.рррр (необов'язково)" />
    <div className="pair">
      <Field id="sFrom" label="Період з" value={f.from} onChange={set('from')} hint="мм.рррр" />
      <Field id="sTo" label="по" value={f.to} onChange={set('to')} hint="мм.рррр" />
    </div>
    <Field id="sAmount" label="Сума від орендодавця, ₴" value={f.amount} onChange={set('amount')} num help="Тільки комуналка, без оренди" autoFocus={!old} />
    <Field id="sPaid" label="Фактично сплатили, ₴" value={f.paid} onChange={set('paid')} num help="Якщо сплатили іншу суму — необов'язково" />
    <Calc k={ck}>{calc}</Calc>
    <Field id="sNote" label="Примітка" value={f.note} onChange={set('note')} />
    <Err text={err} />
    <Button icon="check" onClick={save}>Зберегти</Button>
    {old && <Button kind="danger" icon="trash" style={{ marginTop: 6 }} onClick={() => remove(C.db.settlements, old, 'запис', 'Запис видалено', done)}>Видалити</Button>}
  </>;
}

// ---------------- Тарифи ----------------

export function TariffEditor({ old, done }) {
  const ts = C.tariffs(), b = old || ts[ts.length - 1] || C.DEFAULT_TARIFF;
  const [f, setF] = useState({ from: dmy(old ? old.from : today().slice(0, 8) + '01'), water: plain(b.water), day: plain(b.day), coef: plain(b.nightCoef), osbb: plain(b.osbb), heat: plain(b.heating), rent: plain(b.rent) });
  const [err, setErr] = useState('');
  const set = k => val => { setF(o => ({ ...o, [k]: val })); setErr(''); };

  const save = () => {
    const fr = parseDMY(f.from);
    if (!fr) return setErr('Вкажіть дату у форматі 01.11.2026.');
    const n = [f.water, f.day, f.coef, f.osbb, f.heat, f.rent].map(parseNum);
    if (n.some(x => x == null)) return setErr('Усі поля мають бути числами.');
    if (ts.some(t => (!old || t.id !== old.id) && t.from === fr)) return setErr('Тариф із цією датою вже є.');
    const id = 't-' + fr;
    C.change(now => {
      if (old && old.id !== id) C.db.tariffs[old.id] = Object.assign({}, old, { deleted: true, updatedAt: now });
      C.db.tariffs[id] = { id, updatedAt: now, deleted: false, from: fr, water: n[0], day: n[1], nightCoef: n[2], osbb: n[3], heating: n[4], rent: n[5] };
    });
    done(); toast(old ? 'Тариф збережено' : 'Новий тариф додано');
  };

  return <>
    <Field id="tFrom" label="Діє з" value={f.from} onChange={set('from')} hint="дд.мм.рррр" bad={!parseDMY(f.from)} help="Застосовується до місяців споживання, починаючи з цієї дати" />
    <Field id="tWater" label="Вода, ₴ за м³" value={f.water} onChange={set('water')} num help="Разом із водовідведенням" />
    <div className="pair">
      <Field id="tDay" label="Світло (день), ₴" value={f.day} onChange={set('day')} num />
      <Field id="tCoef" label="Коеф. ночі" value={f.coef} onChange={set('coef')} num help="0,5 = половина" />
    </div>
    <Field id="tOsbb" label="ОСББ, ₴ / міс (прогноз)" value={f.osbb} onChange={set('osbb')} num />
    <Field id="tHeat" label="Опалення за повний місяць, ₴ (прогноз)" value={f.heat} onChange={set('heat')} num help="Множиться на частку опалення місяця" />
    <Field id="tRent" label="Оренда, ₴ / міс" value={f.rent} onChange={set('rent')} num />
    <Err text={err} />
    <Button icon="check" onClick={save}>Зберегти</Button>
    {old && ts.length > 1 && <Button kind="danger" icon="trash" style={{ marginTop: 6 }} onClick={() => remove(C.db.tariffs, old, 'тариф', 'Тариф видалено', done)}>Видалити</Button>}
  </>;
}
