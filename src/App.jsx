import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import * as C from './core.js';
import { Icon } from './icons.jsx';
import { useStore, screenV, spring, Sheet, Toaster, Dialog } from './ui.jsx';
import { Overview, Readings, Settlements, Settings } from './screens.jsx';
import { ReadingEditor, SettlementEditor, TariffEditor } from './editors.jsx';

const TABS = [['Огляд', 'dashboard', Overview], ['Показники', 'speed', Readings], ['Розрахунки', 'payments', Settlements], ['Налаштування', 'tune', Settings]];
const EDITORS = {
  reading: [ReadingEditor, o => o ? 'Редагування' : 'Нові показники'],
  settlement: [SettlementEditor, o => o ? 'Редагування суми' : 'Сума від орендодавця'],
  tariff: [TariffEditor, o => o ? 'Редагування тарифу' : 'Новий тариф'],
};

// Фон, що повільно «дихає».
const Aurora = () => (
  <div className="aurora">
    <motion.i animate={{ x: [0, 60, -20, 0], y: [0, 40, 80, 0] }} transition={{ duration: 28, repeat: Infinity, ease: 'easeInOut' }} />
    <motion.i animate={{ x: [0, -70, 20, 0], y: [0, 60, -30, 0] }} transition={{ duration: 34, repeat: Infinity, ease: 'easeInOut' }} />
    <motion.i animate={{ x: [0, 40, -50, 0], y: [0, -60, -20, 0] }} transition={{ duration: 40, repeat: Infinity, ease: 'easeInOut' }} />
  </div>
);

export default function App() {
  useStore();
  const [tab, setTab] = useState(() => +(sessionStorage.getItem('tab') || 0));
  const [sheet, setSheet] = useState(null); // { kind, item, key }
  const dir = useRef(1);

  const go = n => {
    if (n === tab) return;
    dir.current = n > tab ? 1 : -1;
    sessionStorage.setItem('tab', n);
    window.scrollTo({ top: 0 });
    setTab(n);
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

  const Screen = TABS[tab][2];
  const fab = tab === 1 ? ['reading', 'Показники'] : tab === 2 ? ['settlement', 'Сума'] : null;
  const [Editor, titleOf] = sheet ? EDITORS[sheet.kind] : [];

  return (
    <MotionConfig reducedMotion="user">
      <Aurora />
      <AnimatePresence mode="wait" initial={true} custom={dir.current}>
        <motion.main key={tab} className="screen" custom={dir.current} variants={screenV} initial="hidden" animate="show" exit="exit">
          <Screen open={open} go={go} />
        </motion.main>
      </AnimatePresence>

      <AnimatePresence>
        {fab && <motion.button key="fab" className="fab" onClick={() => open(fab[0])}
          initial={{ scale: 0, opacity: 0, rotate: -30 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0, opacity: 0 }}
          whileTap={{ scale: 0.9 }} transition={{ type: 'spring', stiffness: 500, damping: 28 }} layout>
          <Icon n="add" />
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={fab[1]} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>{fab[1]}</motion.span>
          </AnimatePresence>
        </motion.button>}
      </AnimatePresence>

      <div className="nav-wrap">
        <nav>
          {TABS.map(([label, icon], n) => (
            <motion.button key={n} className={n === tab ? 'on' : ''} onClick={() => go(n)} whileTap={{ scale: 0.9 }}>
              {n === tab && <motion.div layoutId="navpill" className="nav-pill" transition={spring} />}
              <motion.span style={{ display: 'grid' }} animate={n === tab ? { y: -1, scale: 1.1 } : { y: 0, scale: 1 }} transition={spring}><Icon n={icon} /></motion.span>
              <span>{label}</span>
            </motion.button>
          ))}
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
