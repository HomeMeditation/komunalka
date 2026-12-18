// Нижня панель із бібліотеки Glisse (MIT, npm glisse 1.0.2) з нашою латкою (glisse-patch.js):
// лінза — одна «крапля», як у панелі «Мурмяу», і всю її Glisse малює сам (рамка і скло завжди разом):
//  • дотик: скло одразу піднімається над поточною вкладкою (спроба; без скла було легше для телефона —
//    тоді лінза лише набухала: bar.__glisseSwell);
//  • натискання: відпустили — лінза пливе піднятою до нової вкладки на пружині «Мурмяу», витягується краплею
//    і сідає трохи після прибуття;
//  • свайп: палець зрушив більш як на 6 пікселів — Glisse піднімає скло, і лінза їде за пальцем;
//    відпустили — сідає тією самою пружиною, що й після натискання.
import { useRef } from 'react';
import { TabBar } from 'glisse';
import { motion } from 'motion/react';
import { NAV } from './icons.jsx';

const LAND = 260;                      // мс: скільки лінза ще пливе піднятою після відпускання

// Іконка щойно вибраної вкладки коротко «підстрибує», як у старій панелі Комуналки.
// Сама іконка — SVG (як радить навик Glisse: розмір і колір задає Glisse), лише з анімацією.
function PopIcon({ n, on }) {
  return (
    <motion.svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      animate={on ? { scale: [1, 1.18, 1], y: [0, -2, 0] } : { scale: 1, y: 0 }} transition={{ duration: 0.4, ease: 'easeOut' }}>
      {NAV[n](on)}
    </motion.svg>
  );
}

export default function GlisseBar({ tabs, tab, go, covered }) {
  const wrap = useRef(null);
  const press = useRef(null);          // натискання, яке ще не стало свайпом
  const held = useRef(null);           // палець, під яким лінза набухла
  const swallow = useRef(false);       // ковтаємо клацання браузера після нашого натискання
  const index = tabs.findIndex(t => t[0] === tab);
  const bar = () => wrap.current?.querySelector('.lg-tab-bar');
  const drop = useRef(0);              // таймер, коли опустити скло
  // Скло піднімається на дотик, лінза пливе піднятою і сідає трохи після прибуття (LAND мс після відпускання).
  const lift = on => { clearTimeout(drop.current); if (on) bar()?.__glisseLift?.(true); else drop.current = setTimeout(() => bar()?.__glisseLift?.(false), LAND); };

  // Дотик: Glisse про нього поки не знає, тож скло не піднімається — лінза лише набухає.
  // Відпустили без руху — вибираємо вкладку самі (покладатися на «клацання» браузера не можна:
  // після свайпу Glisse ковтає наступне клацання).
  const down = e => {
    if (press.current?.handing) return;                       // це наш передаваний дотик для Glisse
    press.current = null; swallow.current = false;
    const t = e.target.closest?.('.lg-tab');
    if (!e.isPrimary || e.button || !t) return;
    e.stopPropagation();
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, target: e.target, i: [...wrap.current.querySelectorAll('.lg-tab')].indexOf(t) };
    held.current = e.pointerId; lift(true);
  };
  // Палець зрушив — це свайп: віддаємо його Glisse, ніби палець щойно торкнувся.
  const move = e => {
    const pr = press.current;
    if (!pr || e.pointerId !== pr.id || Math.abs(e.clientX - pr.x) < 6) return;
    press.current = null;
    const pe = { pointerId: pr.id, isPrimary: true, button: 0, buttons: 1, pointerType: e.pointerType, clientX: pr.x, clientY: pr.y, bubbles: true, cancelable: true };
    const hand = { handing: true }; press.current = hand;
    pr.target.dispatchEvent(new PointerEvent('pointerdown', pe));
    if (press.current === hand) press.current = null;
  };
  const up = e => {
    if (held.current === e.pointerId) { held.current = null; lift(false); }
    const pr = press.current; if (pr?.id !== e.pointerId) return;
    press.current = null;
    if (e.type !== 'pointerup') return;
    swallow.current = true;                                   // наступне клацання браузера вже не потрібне
    if (tabs[pr.i] && pr.i !== index) go(tabs[pr.i][0]);
  };
  // Клацання від дотику ковтаємо; клацання з клавіатури чи VoiceOver (без дотику) лишаємо Glisse.
  const click = e => { if (e.isTrusted && e.detail && swallow.current) { swallow.current = false; e.stopPropagation(); e.preventDefault(); } };

  return (
    <div className={'nav-wrap glisse-wrap' + (covered ? ' covered' : '')} ref={wrap}
      onPointerDownCapture={down} onPointerMoveCapture={move} onPointerUpCapture={up} onPointerCancelCapture={up} onClickCapture={click}>
      <TabBar className="glisse-bar" aria-label="Вкладки" value={tab} onValueChange={go}
        items={tabs.map(([id, label, icon]) => ({ value: id, label, icon: <PopIcon n={icon} on={id === tab} /> }))} />
    </div>
  );
}
