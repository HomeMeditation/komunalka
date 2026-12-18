import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as C from './core.js';
import * as R from './reminders.js';
import * as P from './push.js';
import { r2, money, num, nf0, monthName, monthIdx, dmy, plain, MONTHS, MONTHS_GEN, MONTHS_SHORT } from './core.js';
import { Icon } from './icons.jsx';
import { AnimatedNumber, Item, TapCard, Button, IconBtn, Head, Toggle, Breakdown, Line, Note, spring, soft, toast } from './ui.jsx';
import { Chart } from './Chart.jsx';

// Після вдалої синхронізації іконка на мить стає галочкою.
export function SyncButton({ goSettings }) {
  const s = C.syncState.s, at = C.syncState.at;
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (s !== 'ok' || !at || Date.now() - at > 3000) return;
    setDone(true);
    const t = setTimeout(() => setDone(false), 1600);
    return () => clearTimeout(t);
  }, [at]);
  if (!C.syncConfigured()) return <IconBtn n="cloudOff" onClick={goSettings} label="Налаштувати синхронізацію" />;
  return <IconBtn n={done ? 'check' : 'sync'} onClick={() => C.sync()} label="Синхронізувати" spinning={s === 'run'} className={done ? 'ok' : s === 'err' ? 'err' : ''} />;
}

const subColor = () => C.syncState.s === 'err' ? 'var(--bad)' : undefined;

const KV = ({ l, v, c }) => <div className="row" style={{ padding: '4px 0' }}><span className="grow muted">{l}</span><span className="b" style={{ color: c || 'var(--text)' }}>{v}</span></div>;
const Section = ({ children }) => <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} className="section-title">{children}</motion.div>;

// ---------------- Місячний ----------------

const Empty = ({ go }) => (
  <Item>
    <div className="empty-ic"><Icon n="bolt" /></div>
    <h3 style={{ marginTop: 12 }}>Даних ще немає</h3>
    <p className="muted">Підключіть синхронізацію з Google Таблицею — і сюди підтягнуться всі показники. Або внесіть перші показники на вкладці «Показники».</p>
    <Button kind="secondary" onClick={() => go('settings')}>Підключити синхронізацію</Button>
  </Item>
);

const Kpi = ({ label, value, sub, color, format, as: Box = Item }) => (
  <Box className="card">
    <div className="muted small">{label}</div>
    <div className="kpi-val" style={{ color }}><AnimatedNumber value={value} format={format} /></div>
    <div className="kpi-sub faint">{sub}</div>
  </Box>
);

// «Барабан» лічильника: показник у клітинках, як на справжньому лічильнику. Усі цифри однакові —
// виділена остання цифра збивала з толку («що це?»), 18.12.
function Meter({ label, value, used }) {
  const d = String(Math.max(0, Math.floor(Number(value) || 0))).padStart(5, '0');
  return <div className="meter"><span className="lbl">{label}</span>{used && <span className="used">{used}</span>}
    <span className="drum" aria-label={`${label}: ${d}`}>{[...d].map((c, i) => <b key={i}>{c}</b>)}</span></div>;
}

export function Overview({ go }) {
  const rs = C.rows(), st = C.stats(rs);
  const sub = C.syncText() || (st ? 'Показники від ' + dmy(st.last.r.date) : '');
  // Заголовок екрана — сам місяць («Жовтень 2026»); «Місячний» лишається лише як назва вкладки (18.12).
  const head = <Head title={st ? monthName(st.last.period) : 'Місячний'} sub={sub} subColor={subColor()}>{!C.syncConfigured() && <SyncButton goSettings={() => go('settings')} />}</Head>;
  if (!st) return <>{head}<Empty go={go} /></>;
  const m = st.last, pr = st.prev?.r;
  const delta = st.prev && st.prev.utilities > 0 ? (m.utilities - st.prev.utilities) / st.prev.utilities * 100 : null;
  return <>
    {head}
    <Item className="card hero">
      <div className="row">
        <span className="label grow">Орієнтовно до сплати</span>
        {m.exclude && <span className="tag warn">не враховується</span>}
      </div>
      <div className="big"><AnimatedNumber value={m.utilities} duration={1.2} /></div>
      {/* Сума місяця показана один раз — великою цифрою; оренда — тихим рядком поруч зі зміною до минулого місяця. */}
      <div className="hero-meta">
        {m.rent > 0 && <span className="with-rent">з орендою {money(m.withRent)}</span>}
        {delta != null && <span className={'delta ' + (delta > 0 ? 'up' : 'down')}>
          {delta >= 0 ? '▲' : '▼'} {nf0.format(Math.abs(delta))}% від {MONTHS_GEN[monthIdx(st.prev.period)]}
        </span>}
      </div>
    </Item>
    {/* Структура «квитанції» (варіант А, 18.12): точні суми за лічильниками окремо від прогнозу,
        у кожної групи своя картка й назва; «Вода + світло» — підсумок першої групи. */}
    <Item className="card group-card">
      <div className="group-title">За лічильниками</div>
      <Line color="var(--water)" label={`Вода · ${num(m.waterM3, 0)} м³`} value={money(m.waterCost)} />
      <Line color="var(--light)" label={`Світло · ${num(m.kwhDay, 0)} + ${num(m.kwhNight, 0)} кВт·год`} value={money(m.lightCost)} />
      {/* Підсумок групи — тихим підписом, як «з орендою» в головній плитці (18.12) */}
      <div className="group-note"><span>вода + світло</span><span>{money(r2(m.waterCost + m.lightCost))}</span></div>
    </Item>
    <Item className="card group-card">
      <div className="group-title row"><span className="grow">Показники лічильників</span><span className="faint">{dmy(m.r.date)}</span></div>
      <Meter label="День" value={m.r.day} used={`+${num(m.kwhDay, 0)}`} />
      <Meter label="Ніч" value={m.r.night} used={`+${num(m.kwhNight, 0)}`} />
      <Meter label="Кухня" value={m.r.wk} used={pr && `+${num(m.r.wk - pr.wk, 0)}`} />
      <Meter label="Душ" value={m.r.wb} used={pr && `+${num(m.r.wb - pr.wb, 0)}`} />
    </Item>
    <Item className="card group-card">
      <div className="group-title">Прогноз</div>
      <Line color="var(--osbb)" label="ОСББ" value={money(m.osbb)} />
      <Line color="var(--heat)" label="Опалення" value={money(m.heating)} />
    </Item>
    {/* Середнє — такою ж карткою-групою, як решта «квитанції» (окрема плитка виглядала неохайно, 18.12) */}
    <Item className="card group-card">
      <div className="group-title">Середнє за 12 місяців</div>
      {/* Крапка «Комуналки» — нейтральна світла: середнє це довідка, не сигнал «дорожче/дешевше», і це сума всіх категорій */}
      <Line color="var(--text)" label="Комуналка" value={money(st.avg12)} />
      <Line color="var(--water)" label="Вода" value={`${num(st.avgWater12, 1)} м³`} />
      <Line color="var(--light)" label="Світло" value={`${num(st.avgKwh12, 0)} кВт·год`} />
    </Item>
  </>;
}

// ---------------- Річний ----------------

export function Yearly({ go }) {
  const rs = C.rows(), st = C.stats(rs);
  const [range, setRange] = useState(12);
  const head = <Head title="Річний" sub="Динаміка по місяцях і роках" />;
  if (!st) return <>{head}<Empty go={go} /></>;
  const chartRows = range ? rs.slice(-range) : rs;
  return <>
    {head}
    <Item>
      <div className="row"><h3 className="grow">По місяцях</h3>
        <div className="seg">{[[12, '12'], [24, '24'], [0, 'Усі']].map(([v, l]) =>
          <button key={v} className={range === v ? 'on' : ''} onClick={() => setRange(v)}>
            {range === v && <motion.span layoutId="segpill" className="seg-pill" transition={spring} />}{l}
          </button>)}</div></div>
      <div className="hint">Торкніться або проведіть пальцем по стовпчиках</div>
      <Chart key={range} rows={chartRows} />
    </Item>
    {/* Рекорди — карткою-групою, як на «Місячному»: дорожче — корал, дешевше — зелений (ті ж кольори, що й плашка змін) */}
    <Item className="card group-card">
      <div className="group-title">Найдорожчий і найдешевший місяць</div>
      {st.max && <Line color="var(--accent)" label={`▲ ${monthName(st.max.period)}`} value={money(st.max.utilities)} />}
      {st.min && <Line color="var(--good)" label={`▼ ${monthName(st.min.period)}`} value={money(st.min.utilities)} />}
    </Item>
    {st.years.length > 0 && <Item>
      <h3>По роках</h3>
      <div className="hint">Торкніться стовпчика року, щоб побачити розбивку</div>
      <Chart rows={C.yearRows(rs)} keyOf={y => y.year} label={y => y.year} title={y => `${y.year} · ${y.count} міс`}
        extra={y => <>
          {/* Середнє на місяць — як картка «Середнє» на «Місячному»; поруч тихо — скільки за весь рік */}
          <div className="group-title next">Середнє на місяць</div>
          <Line color="var(--text)" label="Комуналка" value={money(y.utilities / y.count)} />
          <Line color="var(--water)" label="Вода" value={`${num(y.waterM3 / y.count, 1)} м³`} />
          <Line color="var(--light)" label="Світло" value={`${num(y.kwh / y.count, 0)} кВт·год`} />
        </>} />
      <div className="faint tiny" style={{ marginTop: 10 }}>Місяці з позначкою «не враховувати» сюди не входять.</div>
    </Item>}
  </>;
}

// ---------------- Показники ----------------

export function Readings({ open }) {
  const rs = C.rows().reverse(), first = C.readings()[0];
  // Сума на плитці: за замовчуванням «вода + світло» — її знаємо напевно (ОСББ і опалення лише прогноз).
  // У «Профілі» можна повернути всю комуналку. Червоним — найдорожчий місяць саме за показаною сумою.
  const wl = (C.settings.readingsSum || 'wl') === 'wl';
  const sumOf = m => wl ? r2(m.waterCost + m.lightCost) : m.utilities;
  const top = Math.max(0, ...rs.filter(m => !m.exclude).map(sumOf));
  return <>
    <Head title="Показники" sub="Торкніться місяця, щоб змінити" />
    <AnimatePresence initial={false}>
      {rs.map(m => (
        <TapCard key={m.r.id} onClick={() => open('reading', m.r)} style={{ opacity: m.exclude ? 0.55 : 1, padding: '14px 16px' }}>
          <div className="list-row">
            <div className="main">
              <div className="title">{monthName(m.period)}{m.exclude && <span className="tag">не враховується</span>}</div>
              <div className="small faint" style={{ marginTop: 2 }}>
                <span style={{ color: m.waterHigh ? 'var(--warn)' : undefined }}>{num(m.waterM3, 0)} м³</span> · <span style={{ color: m.lightHigh ? 'var(--warn)' : undefined }}>{num(m.kwh, 0)} кВт·год</span>
                {m.r.note && <> · {m.r.note}</>}</div>
            </div>
            <div className="b" style={{ fontSize: 16, color: !m.exclude && sumOf(m) === top ? 'var(--bad)' : 'var(--text)' }}>{money(sumOf(m))}</div>
          </div>
        </TapCard>
      ))}
    </AnimatePresence>
    {first ? <TapCard onClick={() => open('reading', first)} style={{ padding: '14px 16px', background: 'transparent' }}>
      <div className="muted small">Початкові показники · {dmy(first.date)}</div>
      <div className="faint small">вода {plain(first.wk)} / {plain(first.wb)} · світло {plain(first.day)} / {plain(first.night)}</div>
    </TapCard> : <Item className=""><p className="muted">Поки порожньо. Підключіть синхронізацію в налаштуваннях або внесіть перші показники.</p></Item>}
  </>;
}

// ---------------- Розрахунки ----------------

export function Settlements({ open }) {
  const rs = C.rows(), st = C.stats(rs) || { said: 0, forecast: 0 };
  const diff = st.said - st.forecast, okc = d => Math.abs(d) <= st.forecast * 0.02 ? 'var(--good)' : 'var(--warn)';
  const pct = st.forecast > 0 ? Math.abs(diff) / st.forecast * 100 : 0;
  const items = C.settlements().reverse();
  return <>
    <Head title="Розрахунки" sub="Суми від орендодавця проти прогнозу" />
    <Item>
      <KV l="Сказали сплатити" v={<AnimatedNumber value={st.said} />} />
      <KV l="Мій прогноз" v={<AnimatedNumber value={st.forecast} />} />
      <div className="sep" />
      <KV l="Різниця" v={(diff > 0 ? '+' : '') + money(diff)} c={okc(diff)} />
      {st.said > 0 && <div className="faint small" style={{ marginTop: 6 }}>{pct <= 2 ? 'Прогноз дуже точний.' :
        diff > 0 ? 'Орендодавець називає більше — можна підняти прогноз ОСББ чи опалення в тарифі.' : 'Орендодавець називає менше — прогноз ОСББ чи опалення можна знизити.'}</div>}
    </Item>
    {!items.length && <Item className=""><p className="muted">Поки порожньо. Коли орендодавець назве суму — додайте її кнопкою внизу.</p></Item>}
    <AnimatePresence initial={false}>
      {items.map(s => {
        const fc = C.forecastFor(s.from, s.to, rs), d = s.amount - fc;
        return <TapCard key={s.id} onClick={() => open('settlement', s)} style={{ padding: '14px 16px' }}>
          <div className="list-row">
            <div className="main"><div className="b" style={{ fontSize: 15 }}>{C.periodText(s)}</div><div className="faint small">прогноз {money(fc)}{s.paid != null ? ' · сплачено ' + num(s.paid, 2) : ''}</div></div>
            <div className="right"><div className="b">{money(s.amount)}</div><div className="small" style={{ color: Math.abs(d) <= fc * 0.02 ? 'var(--good)' : 'var(--warn)' }}>{d > 0 ? '+' : ''}{money(d)}</div></div>
          </div>
          {s.note && <div className="faint small" style={{ marginTop: 6 }}>{s.note}</div>}
        </TapCard>;
      })}
    </AnimatePresence>
  </>;
}

// ---------------- Налаштування ----------------

// Застосунок з головного екрана iPhone відкриває посилання у вбудованому вікні, яке не вміє
// передавати .ics у Календар. Схема x-safari-https:// (iOS 17+) відкриває файл у звичайному Safari.
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const icsUrl = () => new URL('reminders.ics', location.href).href;
const icsHref = () => standalone() && /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'x-safari-' + icsUrl() : 'reminders.ics';

function SyncCard() {
  const configured = C.syncConfigured();
  const [edit, setEdit] = useState(!configured);
  const [url, setUrl] = useState(C.settings.url), [token, setToken] = useState(C.settings.token);
  const s = C.syncState.s;
  const color = !configured ? 'var(--faint)' : s === 'err' ? 'var(--bad)' : 'var(--good)';
  return (
    <Item className="card group">
      <div className="item">
        <span className="ic" style={{ color: 'var(--accent)' }}><Icon n="sync" /></span>
        <div className="grow">
          <div>Google Таблиця</div>
          <div className="small" style={{ color: s === 'err' ? 'var(--bad)' : 'var(--muted)' }}><span className="status-dot" style={{ background: color }} />{configured ? (C.syncText() || 'Підключено') : 'Не підключено'}</div>
        </div>
        {configured && <SyncButton />}
      </div>
      {configured && !edit && <button className="item muted small" onClick={() => setEdit(true)}>Змінити адресу і ключ</button>}
      <AnimatePresence initial={false}>
        {edit && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={soft} style={{ overflow: 'hidden' }}>
          <div style={{ padding: '4px 16px 16px', borderTop: '1px solid var(--line)' }}>
            <div className="hint" style={{ margin: '10px 0 12px' }}>Адресу (…/exec) і ключ дає скрипт у вашій Google Таблиці. Ті самі значення вводяться на всіх пристроях.</div>
            <div className="field"><label>Адреса (URL)</label><input value={url} onChange={e => setUrl(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="https://script.google.com/macros/s/…/exec" /></div>
            <div className="field"><label>Ключ синхронізації</label><input value={token} onChange={e => setToken(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></div>
            <Button icon="sync" onClick={() => { if (!C.saveSync(url, token)) return toast('Вкажіть адресу і ключ'); setEdit(false); }}>Зберегти й синхронізувати</Button>
          </div>
        </motion.div>}
      </AnimatePresence>
    </Item>
  );
}

// Android: сповіщення наприкінці місяця і 1-го числа (див. reminders.js).
// Нагадування у вебверсії: сповіщення з сервера komunalka-push (як у «Мурмяу»). На iPhone — лише з ярлика на початковому екрані.
function WebReminders() {
  const [on, setOn] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => { P.isOn().then(setOn); }, []);
  if (!P.supported()) return null;
  if (P.needsHomeScreen()) return <div className="item faint small">Щоб отримувати сповіщення, додайте Комуналку на початковий екран: «Поділитися» → «На початковий екран», і відкрийте її звідти.</div>;
  const toggle = async v => {
    if (busy) return; setBusy(true);
    try {
      if (v) { const r = await P.enable(); setOn(r === 'ok'); if (r === 'denied') toast('Сповіщення заборонені — дозвольте їх у налаштуваннях'); if (r === 'server') toast('Сервер нагадувань не відповів, спробуйте пізніше'); }
      else { await P.disable(); setOn(false); }
    } catch (e) { console.error('[push]', e); toast('Не вдалося увімкнути сповіщення'); setOn(await P.isOn()); }
    setBusy(false);
  };
  const TimeRow = ({ k, title, sub }) => (
    <label className="item">
      <div className="grow"><div>{title}</div><div className="faint small">{sub}</div></div>
      <input type="time" className="time-input" value={P.pref(k)} onChange={e => e.target.value && P.setTime(k, e.target.value)} />
    </label>
  );
  return <>
    <div className="item">
      <span className="ic"><Icon n="bell" /></span>
      <div className="grow"><Toggle on={!!on} onChange={toggle} label="Сповіщення на цьому пристрої" /></div>
    </div>
    <AnimatePresence initial={false}>
      {on && <motion.div key="t" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={soft} style={{ overflow: 'hidden' }}>
        <TimeRow k="remindEvening" title="Останній день місяця" sub="«Завтра 1-ше число»" />
        <TimeRow k="remindMorning" title="1-ше число" sub="«Час зняти показники»" />
        <button className="item muted small" onClick={async () => toast(await P.test() ? 'Приклад надіслано' : 'Не вдалося надіслати приклад')}>Надіслати приклад сповіщення</button>
      </motion.div>}
    </AnimatePresence>
  </>;
}

function AndroidReminders() {
  const [perm, setPerm] = useState(null);
  useEffect(() => { R.permission().then(setPerm); }, []);
  const on = R.pref('remind') && perm === 'granted';
  const toggle = async v => { const ok = await R.setEnabled(v); setPerm(await R.permission()); if (v && !ok) toast('Сповіщення заборонені — дозвольте їх у налаштуваннях Android'); };
  const TimeRow = ({ k, title, sub }) => (
    <label className="item">
      <div className="grow"><div>{title}</div><div className="faint small">{sub}</div></div>
      <input type="time" className="time-input" value={R.pref(k)} onChange={e => e.target.value && R.setTime(k, e.target.value)} />
    </label>
  );
  return (
    <Item className="card group">
      <div className="item">
        <span className="ic" style={{ color: 'var(--accent)' }}><Icon n="bell" /></span>
        <div className="grow"><Toggle on={on} onChange={toggle} label="Нагадувати зняти показники" /></div>
      </div>
      <AnimatePresence initial={false}>
        {on && <motion.div key="t" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={soft} style={{ overflow: 'hidden' }}>
          <TimeRow k="remindEvening" title="Останній день місяця" sub="«Завтра 1-ше число»" />
          <TimeRow k="remindMorning" title="1-ше число" sub="«Час зняти показники»" />
          <button className="item muted small" onClick={async () => { if (await R.test()) toast('Приклад прийде за 3 секунди'); }}>Показати приклад сповіщення</button>
        </motion.div>}
      </AnimatePresence>
      {perm === 'denied' && <div className="item faint small">Сповіщення вимкнені для застосунку. Увімкніть їх: Налаштування Android → Застосунки → Комуналка → Сповіщення.</div>}
    </Item>
  );
}

export function Settings({ open }) {
  const ts = C.tariffs().reverse();
  const share = C.db.heating.share;
  return <>
    {/* Без заголовка «Налаштування»: назву вже видно на вкладці внизу, тож картки починаються вище (18.12).
        Порядок: дані → що показувати → нагадування → тарифи й опалення (рідко міняються). Пункт «Тема» прибрано. */}
    <Section>Синхронізація</Section>
    <SyncCard />

    <Section>Що показувати</Section>
    <Item className="card group">
      <div className="item">
        <span className="ic"><Icon n="payments" /></span>
        <div className="grow"><Toggle on={C.settings.showSettlements !== false} onChange={v => C.setPref('showSettlements', v)} label="Розрахунки з орендодавцем" /></div>
      </div>
      <div className="item">
        <span className="ic"><Icon n="speed" /></span>
        <div className="grow">Сума на плитках</div>
        <select className="time-input" value={C.settings.readingsSum || 'wl'} onChange={e => C.setPref('readingsSum', e.target.value)} aria-label="Сума в Показниках">
          <option value="wl">Вода + світло</option>
          <option value="all">Уся комуналка</option>
        </select>
      </div>
    </Item>

    <Section>Нагадування</Section>
    {R.nativeReminders() ? <AndroidReminders /> : <>
    <Item className="card group">
      <WebReminders />
      <a className="item" href={icsHref()} {...(standalone() ? {} : { target: '_blank', rel: 'noopener' })} style={{ color: 'var(--text)', textDecoration: 'none' }}>
        <span className="ic"><Icon n="calendar" /></span>
        <div className="grow"><div>Додати в Календар</div><div className="faint small">останній день о 20:00 і 1-ше число о 09:00</div></div>
        <span className="faint" style={{ width: 20, display: 'grid' }}><Icon n="chevron" /></span>
      </a>
      <button className="item muted small" onClick={() => (navigator.clipboard ? navigator.clipboard.writeText(icsUrl()) : Promise.reject()).then(() => toast('Адресу скопійовано — вставте її в Safari'), () => toast(icsUrl()))}>
        Не відкрилося? Скопіювати адресу для Safari
      </button>
    </Item>
    </>}
    <Section>Тарифи</Section>
    <Item className="card group">
      <AnimatePresence initial={false}>
        {ts.map((t, i) => <motion.button key={t.id} layout="position" className="item" onClick={() => open('tariff', t)} whileTap={{ backgroundColor: 'rgba(255,255,255,.04)' }}
          exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}>
          <div className="grow">
            <div>з {dmy(t.from)}{i === 0 && <span className="tag good">діє зараз</span>}</div>
            <div className="faint small">вода {num(t.water, 2)} · світло {num(t.day, 2)} · ОСББ {nf0.format(t.osbb)} · опалення {nf0.format(t.heating)} · оренда {nf0.format(t.rent)}</div>
          </div>
          <span className="faint" style={{ width: 20, display: 'grid' }}><Icon n="chevron" /></span>
        </motion.button>)}
      </AnimatePresence>
      <motion.button className="item" style={{ color: 'var(--accent)' }} onClick={() => open('tariff')} whileTap={{ scale: 0.98 }}>
        <Icon n="add" size={20} /> Новий тариф
      </motion.button>
    </Item>

    <Section>Опалювальний сезон</Section>
    <motion.div className="tiles" variants={{ show: { transition: { staggerChildren: 0.025 } } }}>
      {MONTHS.map((name, m) => {
        const v = share[m];
        return <motion.button key={m} className="tile" variants={{ hidden: { opacity: 0, scale: 0.85 }, show: { opacity: 1, scale: 1, transition: spring } }}
          whileTap={{ scale: 0.92 }}
          onClick={() => { const nv = v >= 1 ? 0 : v >= 0.5 ? 1 : 0.5; C.setHeating(m, nv); toast(name + ': опалення ' + Math.round(nv * 100) + '%'); }}>
          <motion.div className="fill" initial={false} animate={{ height: v * 100 + '%', opacity: v ? 0.22 + 0.25 * v : 0 }} transition={soft} />
          <span className="muted small">{name}</span>
          <span className="pct" style={{ color: v ? 'var(--text)' : 'var(--faint)' }}><AnimatedNumber value={v * 100} format={x => Math.round(x) + '%'} duration={0.4} from={v * 100} /></span>
        </motion.button>;
      })}
    </motion.div>
    <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} className="hint" style={{ margin: '8px 4px 0' }}>Торкніться місяця: 0 → 50 → 100%.</motion.div>

    <motion.p variants={{ hidden: { opacity: 0 }, show: { opacity: 1 } }} className="faint tiny" style={{ margin: '24px 4px 0' }}>Комуналка 2.4 · дані на пристрої й у вашій Google Таблиці</motion.p>
  </>;
}
