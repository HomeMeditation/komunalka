import { useState } from 'react';
import { motion, AnimatePresence, LayoutGroup } from 'motion/react';
import * as C from './core.js';
import { money, num, nf0, monthName, monthIdx, dmy, plain, MONTHS, MONTHS_GEN, MONTHS_SHORT } from './core.js';
import { Icon } from './icons.jsx';
import { AnimatedNumber, Item, TapCard, Button, IconBtn, Head, Line, Stack, PARTS, spring, soft, toast } from './ui.jsx';
import { Chart } from './Chart.jsx';

export function SyncButton({ goSettings }) {
  if (!C.syncConfigured()) return <IconBtn n="cloudOff" onClick={goSettings} label="Налаштувати синхронізацію" />;
  const s = C.syncState.s;
  return <IconBtn n="sync" onClick={() => C.sync()} label="Синхронізувати" spinning={s === 'run'} className={s === 'ok' ? 'ok' : s === 'err' ? 'err' : ''} />;
}
const subColor = () => C.syncState.s === 'err' ? 'var(--bad)' : undefined;

const KV = ({ l, v, c }) => <div className="row" style={{ padding: '4px 0' }}><span className="grow muted">{l}</span><span className="b" style={{ color: c || 'var(--text)' }}>{v}</span></div>;

// ---------------- Огляд ----------------

export function Overview({ open, go }) {
  const rs = C.rows(), st = C.stats(rs);
  const [range, setRange] = useState(12);
  const sub = C.syncText() || (st ? 'Останні показники від ' + dmy(st.last.r.date) : '');
  const head = <Head title="Огляд" sub={sub} subColor={subColor()}><SyncButton goSettings={() => go(3)} /></Head>;
  if (!st) return <>
    {head}
    <Item>
      <div className="empty-ic"><Icon n="bolt" /></div>
      <h3 style={{ marginTop: 12 }}>Даних ще немає</h3>
      <p className="muted">Підключіть синхронізацію з Google Таблицею — і сюди підтягнуться всі показники. Або внесіть перші показники вручну.</p>
      <Button kind="secondary" onClick={() => go(3)}>Підключити синхронізацію</Button>
    </Item>
    <Item className=""><Button icon="add" shine onClick={() => open('reading')}>Внести показники</Button></Item>
  </>;

  const delta = st.prev && st.prev.utilities > 0 ? (st.last.utilities - st.prev.utilities) / st.prev.utilities * 100 : null;
  const chartRows = range ? rs.slice(-range) : rs;
  const diff = st.said - st.forecast, pct = st.forecast > 0 ? Math.abs(diff) / st.forecast * 100 : 0;
  const kpi = (icon, color, label, value, sub, subCol) => (
    <Item>
      <div className="kpi-top"><span className="kpi-ic" style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }}><Icon n={icon} color={color} /></span><span className="ellipsis">{label}</span></div>
      <div className="kpi-val"><AnimatedNumber value={value} /></div>
      {sub && <div className="kpi-sub" style={{ color: subCol || 'var(--muted)' }}>{sub}</div>}
    </Item>
  );

  return <>
    {head}
    <Item className="card hero">
      <motion.div className="glow" animate={{ scale: [1, 1.15, 1], opacity: [0.8, 1, 0.8] }} transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }} />
      <div className="label">Комуналка · {monthName(st.last.period).toLowerCase()}</div>
      <div className="big"><AnimatedNumber value={st.last.utilities} duration={1.2} /></div>
      {delta != null && <motion.span className="delta" style={{ color: delta > 0 ? 'var(--bad)' : 'var(--good)' }}
        initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: 0.5 }}>
        {delta >= 0 ? '▲' : '▼'} {nf0.format(Math.abs(delta))}% від {MONTHS_GEN[monthIdx(st.prev.period)]}
      </motion.span>}
      <Stack m={st.last} delay={0.3} />
      <div className="legend">{PARTS.map(([k, c, l]) => <span key={k}><span className="dot" style={{ background: c }} />{l} {nf0.format(st.last[k])}</span>)}</div>
    </Item>
    <Item className="mb" style={{}}><Button icon="add" shine onClick={() => open('reading')}>Внести показники</Button></Item>
    <motion.div className="kpis" variants={{ show: { transition: { staggerChildren: 0.06 } } }}>
      {kpi('chart', 'var(--water)', 'Середнє за 12 міс.', st.avg12, `≈ ${num(st.avgKwh12, 0)} кВт·год, ${num(st.avgWater12, 1)} м³`)}
      {kpi('trend', 'var(--osbb)', 'Прогноз · ' + MONTHS_SHORT[monthIdx(st.next.period)], st.next.utilities, st.next.basis)}
      {kpi('warning', 'var(--heat)', 'Найдорожчий', st.max ? st.max.utilities : 0, st.max ? monthName(st.max.period) : '')}
      {kpi('check', 'var(--good)', 'Найдешевший', st.min ? st.min.utilities : 0, st.min ? monthName(st.min.period) : '')}
    </motion.div>
    <Item>
      <div className="row"><h3 className="grow">Комуналка по місяцях</h3>
        <div className="seg">{[[12, '12'], [24, '24'], [0, 'Усі']].map(([v, l]) =>
          <button key={v} className={range === v ? 'on' : ''} onClick={() => setRange(v)}>
            {range === v && <motion.span layoutId="segpill" className="seg-pill" transition={spring} />}{l}
          </button>)}</div></div>
      <div className="hint">Торкніться або проведіть пальцем по стовпчиках</div>
      <Chart key={range} rows={chartRows} />
    </Item>
    <Item>
      <h3>Мій прогноз vs орендодавець</h3><div className="hint" style={{ marginBottom: 10 }}>Наскільки точно програма вгадує суму, яку називає орендодавець</div>
      <KV l="Сказали сплатити" v={<AnimatedNumber value={st.said} />} />
      <KV l="Мій прогноз" v={<AnimatedNumber value={st.forecast} />} />
      <div className="sep" />
      <KV l="Різниця" v={(diff > 0 ? '+' : '') + money(diff)} c={pct <= 2 ? 'var(--good)' : 'var(--warn)'} />
      <div className="muted small" style={{ marginTop: 8 }}>{st.said === 0 ? 'Додайте суму від орендодавця на вкладці «Розрахунки».' : pct <= 2 ? 'Прогноз дуже точний.' :
        diff > 0 ? 'Орендодавець називає більше — підніміть прогноз ОСББ чи опалення в налаштуваннях.' : 'Орендодавець називає менше — прогноз ОСББ чи опалення можна знизити.'}</div>
    </Item>
    {st.years.length > 0 && <Item>
      <h3 style={{ marginBottom: 6 }}>По роках</h3>
      {st.years.map(y => {
        const maxY = Math.max(...st.years.map(z => z.utilities / z.count));
        return <div key={y.year}><div className="sep" />
          <div className="list-row"><div className="main"><div className="b" style={{ fontSize: 16 }}>{y.year}</div><div className="faint small">{y.count} міс · {num(y.water, 0)} м³ · {num(y.kwh, 0)} кВт·год</div></div>
            <div className="right"><div className="b">{money(y.utilities)}</div><div className="muted small">{money(y.utilities / y.count)} / міс</div></div></div>
          <div className="minibars" style={{ background: 'rgba(255,255,255,.05)' }}>
            <motion.div style={{ background: 'linear-gradient(90deg, var(--accent), var(--accent2))' }} initial={{ width: 0 }}
              whileInView={{ width: `${(y.utilities / y.count) / maxY * 100}%` }} viewport={{ once: true }} transition={soft} />
          </div></div>;
      })}
      <div className="faint tiny" style={{ marginTop: 10 }}>Місяці з позначкою «не враховувати» сюди не входять.</div>
    </Item>}
  </>;
}

// ---------------- Показники ----------------

export function Readings({ open }) {
  const rs = C.rows().reverse(), first = C.readings()[0];
  return <>
    <Head title="Показники" sub="Торкніться місяця, щоб змінити його" />
    <AnimatePresence initial={false}>
      {rs.map(m => {
        const [y, mo] = C.ymd(m.period);
        return <TapCard key={m.r.id} onClick={() => open('reading', m.r)} style={{ opacity: m.exclude ? 0.6 : 1, padding: 14 }}>
          <div className="list-row">
            <div className="badge" style={m.isMax ? { color: 'var(--bad)', background: 'rgba(248,113,113,.12)' } : null}>{MONTHS_SHORT[mo - 1]}<br />{String(y).slice(2)}</div>
            <div className="main">
              <div className="title">{monthName(m.period)}{m.exclude && <span className="tag">не враховується</span>}</div>
              <div className="small" style={{ marginTop: 2 }}><span style={{ color: m.waterHigh ? 'var(--warn)' : 'var(--water)' }}>{num(m.waterM3, 0)} м³</span>
                <span className="faint"> · </span><span style={{ color: m.lightHigh ? 'var(--warn)' : 'var(--light)' }}>{num(m.kwh, 0)} кВт·год</span>
                {m.r.note && <span className="faint"> · {m.r.note}</span>}</div>
            </div>
            <div className="right"><div className="b" style={{ fontSize: 16, color: m.isMax ? 'var(--bad)' : 'var(--text)' }}>{money(m.utilities)}</div>
              <div className="small" style={{ color: 'var(--accent)' }}>з орендою {nf0.format(m.withRent)}</div></div>
          </div>
          <Stack m={m} className="minibars" />
        </TapCard>;
      })}
    </AnimatePresence>
    {first ? <TapCard onClick={() => open('reading', first)} style={{ padding: 16 }}>
      <div className="b muted">Початкові показники</div>
      <div className="faint small">{dmy(first.date)} · вода {plain(first.wk)} / {plain(first.wb)} · світло {plain(first.day)} / {plain(first.night)}</div>
    </TapCard> : <Item className=""><p className="muted">Поки порожньо. Підключіть синхронізацію в налаштуваннях або внесіть перші показники.</p></Item>}
  </>;
}

// ---------------- Розрахунки ----------------

export function Settlements({ open }) {
  const rs = C.rows(), st = C.stats(rs) || { said: 0, forecast: 0 };
  const diff = st.said - st.forecast, okc = d => Math.abs(d) <= st.forecast * 0.02 ? 'var(--good)' : 'var(--warn)';
  const items = C.settlements().reverse();
  return <>
    <Head title="Розрахунки" sub="Суми від орендодавця і порівняння з прогнозом" />
    <Item>
      <KV l="Сказали сплатити всього" v={<AnimatedNumber value={st.said} />} />
      <KV l="Мій прогноз за ті самі періоди" v={<AnimatedNumber value={st.forecast} />} />
      <div className="sep" />
      <KV l="Різниця" v={(diff > 0 ? '+' : '') + money(diff)} c={okc(diff)} />
    </Item>
    {!items.length && <Item className=""><p className="muted">Поки порожньо. Коли орендодавець назве суму — додайте її тут.</p></Item>}
    <AnimatePresence initial={false}>
      {items.map(s => {
        const fc = C.forecastFor(s.from, s.to, rs), d = s.amount - fc;
        return <TapCard key={s.id} onClick={() => open('settlement', s)} style={{ padding: 16 }}>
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

export function Settings({ open }) {
  const [url, setUrl] = useState(C.settings.url), [token, setToken] = useState(C.settings.token);
  const ts = C.tariffs().reverse();
  const share = C.db.heating.share;
  const s = C.syncState.s;
  return <>
    <Head title="Налаштування" />
    <Item>
      <div className="row"><span style={{ color: 'var(--accent)', width: 24, display: 'grid' }}><Icon n="sync" /></span><h3 className="grow">Синхронізація</h3><SyncButton goSettings={() => {}} /></div>
      <div className="hint" style={{ margin: '6px 0 12px' }}>Телефон, Android і ПК обмінюються даними через вашу Google Таблицю. Адресу і ключ ви отримали, коли встановлювали скрипт.</div>
      <div className="field"><label>Адреса (URL)</label><input value={url} onChange={e => setUrl(e.target.value)} inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} placeholder="https://script.google.com/macros/s/…/exec" /></div>
      <div className="field"><label>Ключ синхронізації</label><input value={token} onChange={e => setToken(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></div>
      <Button icon="sync" onClick={() => { if (!C.saveSync(url, token)) toast('Вкажіть адресу і ключ'); }}>Зберегти й синхронізувати</Button>
      <div className="small" style={{ marginTop: 10, color: s === 'err' ? 'var(--bad)' : 'var(--muted)' }}>{C.syncText() || ''}</div>
    </Item>
    <Item>
      <div className="row"><span style={{ color: 'var(--light)', width: 24, display: 'grid' }}><Icon n="bell" /></span><h3 className="grow">Нагадування</h3></div>
      <div className="muted small" style={{ margin: '8px 0 12px' }}>На iPhone нагадування надсилає стандартний Календар — надійно, навіть коли застосунок закрито.
        Додайте дві події, що повторюються щомісяця: <b>останній день о 20:00</b> і <b>1-ше число о 09:00</b>.</div>
      <Button kind="secondary" icon="calendar" href={icsHref()} {...(standalone() ? {} : { target: '_blank', rel: 'noopener' })}>Додати нагадування в Календар</Button>
      <div className="hint" style={{ marginTop: 8 }}>Відкриється Safari із запитом календаря — натисніть «Додати все». Не відкрилося? Скопіюйте адресу й вставте її в Safari:</div>
      <div className="row" style={{ marginTop: 6 }}><span className="grow small ellipsis" style={{ color: 'var(--accent)' }}>{icsUrl()}</span>
        <motion.button whileTap={{ scale: 0.92 }} className="icon-btn" style={{ width: 'auto', padding: '0 12px', color: 'var(--text)', height: 36 }}
          onClick={() => (navigator.clipboard ? navigator.clipboard.writeText(icsUrl()) : Promise.reject()).then(() => toast('Адресу скопійовано'), () => toast(icsUrl()))}>Копіювати</motion.button></div>
    </Item>

    <Item className=""><div className="section-title">Тарифи</div><div className="hint" style={{ marginBottom: 10 }}>Новий тариф — з датою, з якої він діє. Старі місяці рахуються за старими.</div></Item>
    <AnimatePresence initial={false}>
      {ts.map((t, i) => <TapCard key={t.id} onClick={() => open('tariff', t)} style={{ padding: 16 }}>
        <div className="list-row"><div className="main">
          <div className="b" style={{ fontSize: 15 }}>з {dmy(t.from)}{i === 0 && <span className="tag good">діє зараз</span>}</div>
          <div className="muted small">вода {num(t.water, 3)} · світло {num(t.day, 2)} (ніч ×{plain(t.nightCoef)})</div>
          <div className="faint small">ОСББ {num(t.osbb, 2)} · опалення {num(t.heating, 0)} · оренда {num(t.rent, 0)}</div></div>
          <span className="faint" style={{ width: 22, display: 'grid' }}><Icon n="chevron" /></span></div>
      </TapCard>)}
    </AnimatePresence>
    {!ts.length && <Item className=""><p className="faint small">Використовуються стандартні тарифи. Вони підтягнуться після синхронізації.</p></Item>}
    <Item className=""><Button kind="secondary" icon="add" onClick={() => open('tariff')}>Новий тариф</Button></Item>

    <Item className=""><div className="section-title">Опалювальний сезон</div><div className="hint" style={{ marginBottom: 10 }}>Торкніться місяця: 0% → 50% → 100%. 50% — сезон почався чи закінчився посеред місяця.</div></Item>
    <motion.div className="tiles" variants={{ show: { transition: { staggerChildren: 0.03 } } }}>
      {MONTHS.map((name, m) => {
        const v = share[m];
        return <motion.button key={m} className="tile" variants={{ hidden: { opacity: 0, scale: 0.8 }, show: { opacity: 1, scale: 1, transition: spring } }}
          whileTap={{ scale: 0.92 }}
          onClick={() => { const nv = v >= 1 ? 0 : v >= 0.5 ? 1 : 0.5; C.setHeating(m, nv); toast(name + ': опалення ' + Math.round(nv * 100) + '%'); }}>
          <motion.div className="fill" initial={false} animate={{ height: v * 100 + '%', opacity: v ? 0.25 + 0.3 * v : 0 }} transition={soft} />
          <span className="muted small">{name}</span>
          <span className="pct" style={{ color: v ? 'var(--text)' : 'var(--faint)' }}><AnimatedNumber value={v * 100} format={x => Math.round(x) + '%'} duration={0.4} from={v * 100} /></span>
        </motion.button>;
      })}
    </motion.div>
    <Item className=""><p className="faint small" style={{ marginTop: 24 }}>Комуналка 2.0 · React + Motion · дані зберігаються на пристрої й у вашій Google Таблиці</p></Item>
  </>;
}
