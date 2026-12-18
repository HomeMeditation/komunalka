import { createContext, useContext, useEffect, useRef, useSyncExternalStore, useState } from 'react';
import { motion, animate, useMotionValue, useTransform, AnimatePresence, useDragControls } from 'motion/react';
import { subscribe, getVersion, money, num, r2 } from './core.js';
import { Icon } from './icons.jsx';

// Перемальовує компонент після кожної зміни даних (див. core.js → subscribe).
export const useStore = () => useSyncExternalStore(subscribe, getVersion);

// ---------- Пружини й варіанти, спільні для всього застосунку ----------

export const spring = { type: 'spring', stiffness: 380, damping: 32 };
export const soft = { type: 'spring', stiffness: 220, damping: 26 };

// Екран: діти з'являються по черзі.
export const screenV = {
  hidden: d => ({ opacity: 0, x: d * 28 }),
  show: { opacity: 1, x: 0, transition: { ...soft, staggerChildren: 0.04, delayChildren: 0.03 } },
  exit: d => ({ opacity: 0, x: d * -28, transition: { duration: 0.16 } }),
};
export const itemV = {
  hidden: { opacity: 0, y: 18, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: soft },
};

// ---------- Числа, що «набігають» ----------

// Сторінки вкладок з'являються миттєво, без анімацій (як в Instagram / Threads): числа одразу повні, графік одразу
// побудований, без фейду. Будь-яка анімація сторінки під скляною панеллю змушує скло щокадру заново рахувати
// розмиття — саме в ті кадри, коли пливе лінза, — і панель підгальмовувала. Усю «живість» дає сама панель.
// Quiet = true вмикає це для вмісту вкладки (App.jsx); поза вкладками (аркуші тощо) числа анімуються як раніше.
export const Quiet = createContext(false);
export const useQuiet = () => useContext(Quiet);

export function AnimatedNumber({ value, format = money, duration = 0.9, from = 0 }) {
  const quiet = useQuiet();
  if (quiet) duration = 0;
  const mv = useMotionValue(quiet ? value : from);
  const text = useTransform(mv, v => format(v));
  useEffect(() => {
    const c = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] });
    return () => c.stop();
  }, [value]);
  return <motion.span>{text}</motion.span>;
}

// ---------- Дрібні будівельні блоки ----------

export const Item = ({ className = 'card', children, ...p }) => <motion.div variants={itemV} className={className} {...p}>{children}</motion.div>;

export const TapCard = ({ children, onClick, style, className = '' }) => (
  <motion.div variants={itemV} layout="position" className={'card tap ' + className} style={style} onClick={onClick}
    whileTap={{ scale: 0.975 }} transition={spring}
    exit={{ opacity: 0, x: -60, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0, transition: { duration: 0.28 } }}>
    {children}
  </motion.div>
);

export function Button({ icon, children, onClick, kind = '', style, href, ...p }) {
  const Comp = href ? motion.a : motion.button;
  return (
    <Comp className={'btn ' + kind} onClick={onClick} href={href} style={style} whileTap={{ scale: 0.96 }} transition={spring} {...p}>
      {icon && <Icon n={icon} />}{children}
    </Comp>
  );
}

// Іконка змінюється з поворотом і пружним «вискоком» (наприклад, синхронізація → галочка).
export const IconBtn = ({ n, onClick, className = '', label, spinning }) => (
  <motion.button className={'icon-btn ' + className} onClick={onClick} aria-label={label} whileTap={{ scale: 0.88 }} transition={spring}>
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={n} style={{ display: 'grid' }} initial={{ scale: 0.3, opacity: 0, rotate: -90 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
        exit={{ scale: 0.3, opacity: 0, transition: { duration: 0.12 } }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}>
        <span className={spinning ? 'spin' : ''} style={{ display: 'grid' }}><Icon n={n} /></span>
      </motion.span>
    </AnimatePresence>
  </motion.button>
);

export const Head = ({ title, sub, subColor, children }) => (
  <motion.div variants={itemV} className="head">
    <div className="grow"><h1>{title}</h1>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={sub || ''} className="sub" style={{ color: subColor }} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>{sub}</motion.div>
      </AnimatePresence>
    </div>
    {children}
  </motion.div>
);

export const Line = ({ color = 'transparent', label, value, cls = '' }) => (
  <div className={'line ' + cls}><span className="dot" style={{ background: color }} /><span className="lbl">{label}</span><span className="val">{value}</span></div>
);

// Тихий підсумок групи: назва ліворуч, сума праворуч у колонці сум (як «вода + світло» на «Місячному»).
export const Note = ({ label, value }) => <div className="group-note"><span>{label}</span><span>{value}</span></div>;

export const Totals = ({ m, noTotal }) => <>
  {!noTotal && <Line label="Разом" value={money(m.utilities)} cls="total" />}
  {m.rent > 0 && <Note label="з орендою" value={money(m.withRent)} />}
</>;

export const PARTS = [['waterCost', 'var(--water)', 'Вода'], ['lightCost', 'var(--light)', 'Світло'], ['osbb', 'var(--osbb)', 'ОСББ'], ['heating', 'var(--heat)', 'Опалення']];

// Розбивка місяця у стилі «квитанції», як на «Місячному»: група «За лічильниками» (точні суми) з тихим
// підсумком «вода + світло», група «Прогноз» (ОСББ, опалення), далі «Разом» і тихо «з орендою» (18.12).
export const Breakdown = ({ m, noTotal, noTotals }) => <>
  <div className="group-title">За лічильниками</div>
  <Line color="var(--water)" label={`Вода · ${num(m.waterM3, 0)} м³`} value={money(m.waterCost)} />
  <Line color="var(--light)" label={`Світло · ${num(m.kwhDay, 0)} + ${num(m.kwhNight, 0)} кВт·год`} value={money(m.lightCost)} />
  <Note label="вода + світло" value={money(r2(m.waterCost + m.lightCost))} />
  <div className="group-title next">Прогноз</div>
  <Line color="var(--osbb)" label="ОСББ" value={money(m.osbb)} />
  <Line color="var(--heat)" label="Опалення" value={money(m.heating)} />
  {!noTotals && <><div className="sep" />
  <Totals m={m} noTotal={noTotal} /></>}
</>;

// Кольорова смужка-розбивка: частки води, світла, ОСББ, опалення.
export function Stack({ m, className = 'stack', delay = 0 }) {
  const total = PARTS.reduce((s, [k]) => s + Math.max(0, m[k]), 0) || 1;
  return (
    <div className={className}>
      {PARTS.map(([k, c], i) => m[k] > 0 && (
        <motion.div key={k} style={{ background: c }} initial={{ width: 0 }} animate={{ width: `${(m[k] / total) * 100}%` }}
          transition={{ ...soft, delay: delay + i * 0.07 }} />
      ))}
    </div>
  );
}

// ---------- Поля форм ----------

// Курсор у перше поле ставимо лише тоді, коли аркуш уже виїхав (FOCUS_DELAY): інакше на Android клавіатура
// відкривалась посеред анімації, стискала екран, і телефон щокадру перераховував усю сторінку — сильне гальмування.
const FOCUS_DELAY = 450;
export function Field({ id, label, value, onChange, num: isNum, hint, help, bad, autoFocus }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!autoFocus) return;
    const t = setTimeout(() => ref.current?.focus({ preventScroll: true }), FOCUS_DELAY);
    return () => clearTimeout(t);
  }, []);
  return (
  <div className="field">
    <label htmlFor={id}>{label}</label>
    <input ref={ref} id={id} value={value} onChange={e => onChange(e.target.value)} inputMode={isNum ? 'decimal' : undefined} placeholder={hint}
      autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} className={bad ? 'bad' : ''} />
    {help != null && <div className="help">{help}</div>}
  </div>
  );
}

export const Toggle = ({ on, onChange, label }) => (
  <div className="switch"><span className="grow">{label}</span>
    <button className={'tog ' + (on ? 'on' : '')} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <motion.span layout className="knob" transition={{ type: 'spring', stiffness: 600, damping: 32 }} />
    </button>
  </div>
);

// ---------- Аркуш знизу, який можна стягнути пальцем ----------

export function Sheet({ title, onClose, children }) {
  const controls = useDragControls();
  return <>
    <motion.div className="backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
    <motion.div className="sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%', transition: { type: 'spring', stiffness: 400, damping: 40 } }}
      transition={{ type: 'spring', stiffness: 300, damping: 32 }}
      drag="y" dragControls={controls} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0.05, bottom: 0.9 }}
      onDragEnd={(e, i) => { if (i.offset.y > 120 || i.velocity.y > 600) onClose(); }}>
      <div className="sheet-grab" onPointerDown={e => controls.start(e)}>
        <div className="handle" />
        <div className="sheet-head"><IconBtn n="close" onClick={onClose} label="Закрити" /><h2>{title}</h2></div>
      </div>
      <div className="sheet-body">{children}</div>
    </motion.div>
  </>;
}

// ---------- Сповіщення і діалог ----------

let toastSet = () => {};
let toastTimer;
export const toast = t => { toastSet({ t, k: Date.now() }); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastSet(null), 2400); };

export function Toaster() {
  const [m, set] = useState(null);
  toastSet = set;
  return (
    <AnimatePresence>
      {m && <motion.div key={m.k} className="toast" initial={{ opacity: 0, y: 30, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.95, transition: { duration: 0.15 } }} transition={spring}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.12, ease: 'easeOut' }} />
        </svg>{m.t}</motion.div>}
    </AnimatePresence>
  );
}

let askSet = () => {};
export const ask = (title, text, yes = 'Видалити') => new Promise(res => askSet({ title, text, yes, res }));

export function Dialog() {
  const [q, set] = useState(null);
  askSet = set;
  const done = v => { q.res(v); set(null); };
  return (
    <AnimatePresence>
      {q && <>
        <motion.div key="b" className="dialog-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => done(false)} />
        <motion.div key="d" className="dialog" style={{ x: '-50%', y: '-50%' }} initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }} transition={spring}>
          <h3>{q.title}</h3><p>{q.text}</p>
          <div className="row">
            <Button kind="secondary" onClick={() => done(false)}>Скасувати</Button>
            <Button kind="secondary" style={{ color: 'var(--bad)' }} onClick={() => done(true)}>{q.yes}</Button>
          </div>
        </motion.div>
      </>}
    </AnimatePresence>
  );
}
