import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, MotionConfig, useMotionValue, useTransform, animate, useScroll, useMotionValueEvent } from 'motion/react';
import * as C from './core.js';
import { Icon } from './icons.jsx';
import { useStore, screenV, spring, Sheet, Toaster, Dialog } from './ui.jsx';
import { Overview, Yearly, Readings, Settlements, Settings } from './screens.jsx';
import { ReadingEditor, SettlementEditor, TariffEditor } from './editors.jsx';

const ALL_TABS = [['overview', 'Місячний', 'dashboard', Overview], ['yearly', 'Річний', 'chart', Yearly], ['readings', 'Показники', 'speed', Readings], ['settlements', 'Розрахунки', 'payments', Settlements], ['settings', 'Налаштування', 'tune', Settings]];
// «Розрахунки» можна сховати в налаштуваннях.
const visibleTabs = () => ALL_TABS.filter(t => t[0] !== 'settlements' || C.settings.showSettlements !== false);
const EDITORS = {
  reading: [ReadingEditor, o => o ? 'Редагування' : 'Нові показники'],
  settlement: [SettlementEditor, o => o ? 'Редагування суми' : 'Сума від орендодавця'],
  tariff: [TariffEditor, o => o ? 'Редагування тарифу' : 'Новий тариф'],
};

// Потягнути сторінку вниз від самого верху — синхронізація з таблицею.
function usePullToSync(enabled) {
  const pull = useMotionValue(0);
  useEffect(() => {
    if (!enabled) return;
    let start = null;
    const down = e => { start = window.scrollY <= 0 && !document.body.style.overflow ? e.touches[0].clientY : null; };
    const move = e => { if (start == null) return; const d = e.touches[0].clientY - start; pull.set(d > 0 ? Math.min(d * 0.5, 110) : 0); };
    const up = () => {
      if (start == null) return;
      start = null;
      if (pull.get() > 70) C.sync();
      animate(pull, 0, { type: 'spring', stiffness: 300, damping: 30 });
    };
    window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('touchend', up);
    return () => { window.removeEventListener('touchstart', down); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', up); };
  }, [enabled]);
  return pull;
}

export default function App() {
  useStore();
  const [stored, setTab] = useState(() => sessionStorage.getItem('tabId') || 'overview');
  const tabs = visibleTabs();
  const idx = Math.max(0, tabs.findIndex(t => t[0] === stored));
  const tab = tabs[idx][0];
  const [sheet, setSheet] = useState(null); // { kind, item, key }
  const dir = useRef(1);
  const pull = usePullToSync(C.syncConfigured());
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
  const open = (kind, item = null) => {
    if (!sheet) history.pushState({ sheet: 1 }, '');
    setSheet({ kind, item, key: Date.now() });
  };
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
    return () => { window.removeEventListener('popstate', onPop); document.removeEventListener('visibilitychange', onVis); };
  }, []);
  useEffect(() => { document.body.style.overflow = sheet ? 'hidden' : ''; }, [sheet]);

  const Screen = tabs[idx][3];
  const fab = tab === 'overview' || tab === 'yearly' || tab === 'readings' ? ['reading', 'Показники'] : tab === 'settlements' ? ['settlement', 'Сума'] : null;
  const [Editor, titleOf] = sheet ? EDITORS[sheet.kind] : [];

  return (
    <MotionConfig reducedMotion="user">
      <div className="backdrop-bg" />
      <motion.div className="ptr" style={{ y: ptrY, rotate: ptrRot, opacity: ptrOpacity, scale: ptrScale }}><Icon n="sync" /></motion.div>
      <motion.div className="depth" style={{ y: pageY }}
        animate={sheet ? { scale: 0.93, opacity: 0.55, borderRadius: 26 } : { scale: 1, opacity: 1, borderRadius: 0 }}
        transition={{ type: 'spring', stiffness: 300, damping: 32 }}>
        <AnimatePresence mode="wait" initial={true} custom={dir.current}>
          <motion.main key={tab} className="screen" custom={dir.current} variants={screenV} initial="hidden" animate="show" exit="exit">
            <Screen open={open} go={go} />
          </motion.main>
        </AnimatePresence>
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

      <div className="nav-wrap">
        <nav>
          <AnimatePresence initial={false}>
            {tabs.map(([id, label, icon]) => (
              <motion.button key={id} layout className={id === tab ? 'on' : ''} onClick={() => go(id)} whileTap={{ scale: 0.9 }}
                initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.6 }} transition={spring}>
                {id === tab && <motion.div layoutId="navpill" className="nav-pill" transition={spring} />}
                <motion.span style={{ display: 'grid' }} animate={id === tab ? { y: -1, scale: 1.1 } : { y: 0, scale: 1 }} transition={spring}><Icon n={icon} /></motion.span>
                <span>{label}</span>
              </motion.button>
            ))}
          </AnimatePresence>
        </nav>
      </div>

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
