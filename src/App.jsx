import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, MotionConfig, useMotionValue, useTransform, animate, useScroll, useMotionValueEvent, useVelocity, useSpring } from 'motion/react';
import * as C from './core.js';
import { Icon, NavIcon } from './icons.jsx';
import { useStore, spring, Sheet, Toaster, Dialog, Quiet } from './ui.jsx';
import { Overview, Yearly, Readings, Settlements, Settings } from './screens.jsx';
import { ReadingEditor, SettlementEditor, TariffEditor } from './editors.jsx';
import { initReminders } from './reminders.js';
import { initPush } from './push.js';
import { LiquidLens, glassAllowed } from './LiquidLens.jsx';
// Glisse вантажимо одразу з застосунком: раніше він догружався окремо, і на мить було видно стару панель.
import GlisseBar from './GlisseBar.jsx';

const ALL_TABS = [['overview', 'Місячний', 'month', Overview], ['yearly', 'Річний', 'year', Yearly], ['readings', 'Показники', 'meter', Readings], ['settlements', 'Розрахунки', 'wallet', Settlements], ['settings', 'Профіль', 'gear', Settings]];
// «Розрахунки» можна сховати в налаштуваннях.
const visibleTabs = () => ALL_TABS.filter(t => t[0] !== 'settlements' || C.settings.showSettlements !== false);
const EDITORS = {
  reading: [ReadingEditor, o => o ? 'Редагування' : 'Нові показники'],
  settlement: [SettlementEditor, o => o ? 'Редагування суми' : 'Сума від орендодавця'],
  tariff: [TariffEditor, o => o ? 'Редагування тарифу' : 'Новий тариф'],
};

// Потягнути сторінку вниз від самого верху — синхронізація з таблицею.
// Індикатор показується тільки під час такого жесту: крутиться, поки йде синхронізація, потім галочка — і зникає.
function usePullToSync(enabled, onTrigger) {
  const pull = useMotionValue(0);
  const trigger = useRef(onTrigger);
  trigger.current = onTrigger;
  useEffect(() => {
    if (!enabled) return;
    let start = null;
    const down = e => { start = window.scrollY <= 0 && !document.body.style.overflow ? e.touches[0].clientY : null; };
    const move = e => { if (start == null) return; const d = e.touches[0].clientY - start; pull.set(d > 0 ? Math.min(d * 0.5, 110) : 0); };
    const up = () => {
      if (start == null) return;
      start = null;
      if (pull.get() > 70) trigger.current();
      animate(pull, 0, { type: 'spring', stiffness: 300, damping: 30 });
    };
    window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', up);
    return () => { window.removeEventListener('touchstart', down); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', up); };
  }, [enabled]);
  return pull;
}

// ---------- Нижня панель ----------
// Вкладку можна вибрати дотиком або провести пальцем по панелі: підсвітка-«лінза» їде за пальцем,
// розтягується від швидкості, іконки під нею збільшуються, а при відпусканні вона пружно сідає на вкладку.
const lensSpring = { type: 'spring', stiffness: 420, damping: 34 };

function TabButton({ id, label, icon, lit, finger, refs, onKey }) {
  const ref = useRef(null);
  const scale = useTransform(finger, f => {
    const b = ref.current;
    if (f < -500 || !b) return 1;
    const d = Math.abs(f - (b.offsetLeft + b.offsetWidth / 2));
    return 1 + 0.28 * Math.max(0, 1 - d / 70);
  });
  const s = useSpring(scale, { stiffness: 500, damping: 30 });
  return (
    <motion.button ref={el => { ref.current = el; refs.current[id] = el; }} className={lit ? 'on' : ''} onClick={e => e.detail === 0 && onKey(id)}
      aria-label={label} aria-current={lit ? 'page' : undefined}
      initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={spring}>
      <motion.span style={{ display: 'grid', scale: s, originY: 0.7 }}>
        <motion.span style={{ display: 'grid' }} animate={lit ? { scale: [1, 1.18, 1], y: [0, -2, 0] } : { scale: 1, y: 0 }} transition={{ duration: 0.4, ease: 'easeOut' }}><NavIcon n={icon} on={lit} /></motion.span>
      </motion.span>
      <span>{label}</span>
    </motion.button>
  );
}

function TabBar({ tabs, tab, go }) {
  const nav = useRef(null), refs = useRef({}), st = useRef({ down: false, moved: false, x0: 0, id: null });
  const x = useMotionValue(0), w = useMotionValue(0), finger = useMotionValue(-1000);
  const [drag, setDrag] = useState(false);
  const [hover, setHover] = useState(null);
  const [glass, setGlass] = useState(null);
  const vx = useVelocity(x);
  const stretch = useSpring(useTransform(vx, v => 1 + Math.min(Math.abs(v) / 2600, 0.32)), { stiffness: 500, damping: 30 });
  const squash = useTransform(stretch, v => 1 - (v - 1) * 0.45);

  const rect = id => { const b = refs.current[id]; return b && { l: b.offsetLeft, w: b.offsetWidth }; };
  const snap = (id, instant) => {
    const r = rect(id); if (!r) return;
    if (instant) { x.set(r.l); w.set(r.w); } else { animate(x, r.l, lensSpring); animate(w, r.w, lensSpring); }
  };
  const first = useRef(true);
  useLayoutEffect(() => { snap(tab, first.current); first.current = false; }, [tab, tabs.length]);
  useEffect(() => {
    const ro = new ResizeObserver(() => !st.current.down && snap(tab, true));
    ro.observe(nav.current);
    return () => ro.disconnect();
  }, [tab]);

  const idAt = px => {
    let best = tab, bd = Infinity;
    for (const [id] of tabs) { const r = rect(id); if (!r) continue; const d = Math.abs(px - (r.l + r.w / 2)); if (d < bd) { bd = d; best = id; } }
    return best;
  };
  const local = e => e.clientX - nav.current.getBoundingClientRect().left;

  const down = e => {
    st.current = { down: true, moved: false, x0: e.clientX, id: idAt(local(e)) };
    nav.current.setPointerCapture(e.pointerId);
  };
  const move = e => {
    const s = st.current; if (!s.down) return;
    if (!s.moved && Math.abs(e.clientX - s.x0) < 6) return;
    const px = local(e);
    if (!s.moved) {
      s.moved = true; setDrag(true);
      // експеримент «рідке скло»: розмір скла = ширина вкладки під пальцем
      if (glassAllowed()) { const nw = nav.current.offsetWidth; setGlass({ W: Math.round(Math.min(92, nw / 5 + 8)), H: nav.current.offsetHeight - 10, navW: nw, navH: nav.current.offsetHeight }); }
    }
    finger.set(px);
    const id = idAt(px);
    if (id !== s.id) { s.id = id; const r = rect(id); r && animate(w, r.w, lensSpring); }
    setHover(id);
    const navW = nav.current.offsetWidth, ww = w.get();
    x.set(Math.min(Math.max(px - ww / 2, 5), navW - ww - 5));
  };
  const up = e => {
    const s = st.current; if (!s.down) return;
    s.down = false;
    const id = s.moved ? s.id : idAt(local(e));
    setDrag(false); setHover(null); setGlass(null); finger.set(-1000);
    snap(id);
    if (e.type !== 'pointercancel' || s.moved) go(id);
  };

  return (
    <div className="nav-wrap">
      <nav ref={nav} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <motion.div className="nav-lens" style={{ x, width: w }}>
          <motion.div className="nav-lens-in" style={{ scaleX: stretch, scaleY: squash }}>
            <motion.div className={'nav-pill' + (drag ? ' drag' : '')} animate={drag ? { scale: 1.12 } : { scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }} />
            <AnimatePresence>
              {glass && <LiquidLens key="glass" {...glass} x={x} w={w} tabs={tabs} hover={hover} />}
            </AnimatePresence>
          </motion.div>
        </motion.div>
        {tabs.map(([id, label, icon]) => (
          <TabButton key={id} id={id} label={label} icon={icon} lit={drag ? hover === id : id === tab} finger={finger} refs={refs} onKey={go} />
        ))}
      </nav>
    </div>
  );
}

export default function App() {
  useStore();
  const [stored, setTab] = useState(() => sessionStorage.getItem('tabId') || 'overview');
  const tabs = visibleTabs();
  const idx = Math.max(0, tabs.findIndex(t => t[0] === stored));
  const tab = tabs[idx][0];
  const [sheet, setSheet] = useState(null); // { kind, item, key }
  const dir = useRef(1);
  const [ptr, setPtr] = useState(null); // null | 'run' | 'ok' | 'err'
  const pull = usePullToSync(C.syncConfigured(), async () => {
    if (ptr) return;
    setPtr('run');
    const t0 = Date.now();
    await C.sync();
    // Якщо синхронізація вже йшла, чекаємо, поки вона закінчиться.
    while (C.syncState.s === 'run') await new Promise(r => setTimeout(r, 150));
    await new Promise(r => setTimeout(r, Math.max(0, 1200 - (Date.now() - t0)))); // щоб обертання було помітне
    setPtr(C.syncState.s === 'ok' ? 'ok' : 'err');
    setTimeout(() => setPtr(null), 1300);
  });
  const ptrY = useTransform(pull, [0, 110], [-50, 50]);
  const ptrRot = useTransform(pull, [0, 110], [0, 300]);
  const ptrOpacity = useTransform(pull, [0, 30, 70], [0, 0.6, 1]);
  const ptrScale = useTransform(pull, [0, 70, 90], [0.6, 1, 1.12]);
  const pageY = useTransform(pull, v => v * 0.35);
  // Кнопка «+» згортається до кола, коли гортаєш униз, і розгортається, коли вгору.
  const { scrollY } = useScroll();
  const [compact, setCompact] = useState(false);
  useMotionValueEvent(scrollY, 'change', v => { const p = scrollY.getPrevious(); if (v > 120 && v > p + 4) setCompact(true); else if (v < p - 4 || v < 60) setCompact(false); });

  const go = id => {
    if (id === tab) return;
    dir.current = tabs.findIndex(t => t[0] === id) > idx ? 1 : -1;
    sessionStorage.setItem('tabId', id);
    window.scrollTo({ top: 0 });
    setTab(id);
  };
  const openRef = useRef(null);
  const open = (kind, item = null) => {
    if (!sheet) history.pushState({ sheet: 1 }, '');
    setSheet({ kind, item, key: Date.now() });
  };
  openRef.current = open;
  const close = () => {
    if (!sheet) return;
    setSheet(null);
    if (history.state && history.state.sheet) history.back();
  };

  useEffect(() => {
    const onPop = () => setSheet(null);
    const onVis = () => document.visibilityState === 'visible' && C.sync();
    window.addEventListener('popstate', onPop);
    document.addEventListener('visibilitychange', onVis);
    C.sync();
    if (new URLSearchParams(location.search).has('new')) open('reading');
    initReminders(() => openRef.current('reading')); // Android: торкання сповіщення відкриває форму показників
    initPush(); // вебверсія: повідомляє серверу нагадувань місяць останніх показників і час
    return () => { window.removeEventListener('popstate', onPop); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  useEffect(() => { document.body.style.overflow = sheet ? 'hidden' : ''; }, [sheet]);

  const Screen = tabs[idx][3];
  const fab = tab === 'readings' ? ['reading', 'Показники'] : tab === 'settlements' ? ['settlement', 'Сума'] : null;
  const [Editor, titleOf] = sheet ? EDITORS[sheet.kind] : [];

  return (
    <MotionConfig reducedMotion="user">
      <div className="backdrop-bg" />
      {!ptr && <motion.div className="ptr" style={{ y: ptrY, rotate: ptrRot, opacity: ptrOpacity, scale: ptrScale }}><Icon n="sync" /></motion.div>}
      <AnimatePresence>
        {ptr && <motion.div key="ptr" className={'ptr ' + ptr} initial={{ y: 50, scale: 1.12, opacity: 1 }} animate={{ y: 50, scale: 1, opacity: 1 }}
          exit={{ y: -50, scale: 0.6, opacity: 0, transition: { duration: 0.25 } }} transition={{ type: 'spring', stiffness: 500, damping: 34 }}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={ptr} style={{ display: 'grid' }} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.3, opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 500, damping: 34 }}>
              {ptr === 'run'
                ? <span className="spin"><Icon n="sync" /></span>
                : <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <motion.path d={ptr === 'ok' ? 'M5 12.5l4.5 4.5L19 7.5' : 'M7 7l10 10M17 7L7 17'} initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3, ease: 'easeOut' }} />
                  </svg>}
            </motion.span>
          </AnimatePresence>
        </motion.div>}
      </AnimatePresence>
      {/* Без data-glisse-backdrop: з ним Glisse у Safari перемальовує копію всієї сторінки, і натискання фрізили (18 довгих кадрів проти 0). */}
      {/* Під відкритим аркушем сторінка відступає (зменшення + затемнення). Анімуємо лише scale й opacity — їх телефон
          лише зсуває готову картинку. Раніше тут ще анімувався borderRadius (невидимий), і Android щокадру заново
          малював усю сторінку: відкриття «+ Показники» сильно гальмувало (29 перемальовувань за 1 с). */}
      <motion.div className="depth" style={{ y: pageY }}
        animate={sheet ? { scale: 0.93, opacity: 0.55 } : { scale: 1, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 32 }}>
        {/* Сторінки перемикаються миттєво, без зникання й ковзання. Інакше під склом панелі все рухалось, телефон
            на кожному кадрі заново розмивав і вигинав сторінку під склом, і панель вкладок гальмувала (перевірено на iPhone, 18.12). */}
        <main key={tab} className="screen"><Quiet.Provider value><Screen open={open} go={go} /></Quiet.Provider></main>
      </motion.div>

      <AnimatePresence>
        {fab && <motion.button key="fab" className={'fab' + (compact ? ' compact' : '')} aria-label={'Додати: ' + fab[1]} onClick={() => open(fab[0])}
          initial={{ scale: 0, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0, opacity: 0 }}
          whileTap={{ scale: 0.9 }} transition={{ type: 'spring', stiffness: 500, damping: 28 }} layout>
          <Icon n="add" />
          <AnimatePresence mode="popLayout" initial={false}>
            {!compact && <motion.span key={fab[1]} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.12 } }}>{fab[1]}</motion.span>}
          </AnimatePresence>
        </motion.button>}
      </AnimatePresence>

      {/* Тема «Скло» — панель Glisse. Стара панель без Glisse (TabBar) лишається в коді як основа для майбутньої матової теми. */}
      {C.settings.theme === 'classic'
        ? <TabBar tabs={tabs} tab={tab} go={go} />
        : <GlisseBar tabs={tabs} tab={tab} go={go} covered={!!sheet} />}

      <AnimatePresence>
        {sheet && <Sheet key={sheet.key} title={titleOf(sheet.item)} onClose={close}>
          <Editor old={sheet.item} done={close} />
        </Sheet>}
      </AnimatePresence>
      <Toaster />
      <Dialog />
    </MotionConfig>
  );
}
