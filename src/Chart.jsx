import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MONTHS_SHORT, monthIdx, monthName, num, nf0 } from './core.js';
import { Breakdown, soft, spring, useQuiet } from './ui.jsx';

const PARTS = [['waterCost', '--water'], ['lightCost', '--light'], ['osbb', '--osbb'], ['heating', '--heat']];

// Стовпчаста діаграма: стовпчики виростають пружно, вибраний можна «вести» пальцем по діаграмі.
// За замовчуванням — місяці; для років передаються keyOf / label / title / extra.
const monthDefaults = { keyOf: r => r.period, label: r => MONTHS_SHORT[monthIdx(r.period)], title: r => monthName(r.period), extra: () => null };
export function Chart({ rows, keyOf = monthDefaults.keyOf, label = monthDefaults.label, title = monthDefaults.title, extra = monthDefaults.extra }) {
  const quiet = useQuiet();        // вкладку вже бачили — стовпчики одразу на місці
  const box = useRef(null);
  const [W, setW] = useState(320);
  const [sel, setSel] = useState(rows.length - 1);
  const dir = useRef(0);
  const dragging = useRef(false);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  useEffect(() => { setSel(rows.length - 1); }, [rows.length]);

  const H = 220, axis = 34, bottom = 18, h = H - bottom;
  const max = Math.max(...rows.map(m => m.utilities), 1);
  const raw = max / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
  const step = (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  const lines = Math.max(1, Math.ceil(max / step)), top = step * lines;
  const slot = (W - axis) / Math.max(rows.length, 1), bw = Math.min(slot * 0.62, 28);
  const every = rows.length <= 12 ? 1 : rows.length <= 24 ? 2 : 3;
  const cur = Math.min(Math.max(sel, 0), rows.length - 1);

  const pick = e => {
    const r = box.current.getBoundingClientRect();
    const i = Math.floor((e.clientX - r.left - axis) / slot);
    if (i >= 0 && i < rows.length && i !== cur) { dir.current = i > cur ? 1 : -1; setSel(i); }
  };

  const m = rows[cur];
  return (
    <>
      <div ref={box}>
        <svg className="chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`}
          onPointerDown={e => { dragging.current = true; pick(e); }}
          onPointerMove={e => dragging.current && pick(e)}
          onPointerUp={() => { dragging.current = false; }} onPointerLeave={() => { dragging.current = false; }}>
          <defs>
            <linearGradient id="selg" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="rgba(255,127,80,0)" /><stop offset="1" stopColor="rgba(255,127,80,.16)" />
            </linearGradient>
          </defs>
          {Array.from({ length: lines + 1 }, (_, i) => {
            const y = h - h * i / lines, v = step * i;
            return <g key={'l' + i}>
              <line x1={axis} x2={W} y1={y} y2={y} stroke="rgba(255,255,255,.06)" />
              {i > 0 && <text x="0" y={y + 3}>{v >= 1000 ? num(v / 1000, v % 1000 ? 1 : 0) + 'к' : num(v, 0)}</text>}
            </g>;
          })}
          <motion.rect y="0" height={h} rx="8" fill="url(#selg)" initial={false}
            animate={{ x: axis + slot * cur + 1, width: Math.max(slot - 2, 1) }} transition={spring} />
          {rows.map((r, i) => {
            const x = axis + slot * i + (slot - bw) / 2;
            let y = h;
            return <g key={keyOf(r)}>
              {PARTS.map(([k, c], p) => {
                const sh = r[k] / top * h;
                if (sh <= 0.5) return null;
                const yy = y - sh; y = yy;
                return <motion.rect key={k} rx="3" fill={`var(${c})`} opacity={r.exclude ? 0.3 : 1}
                  initial={quiet ? false : { x, width: bw, y: h, height: 0 }}
                  animate={{ x, width: bw, y: yy, height: Math.max(sh - 2, 1) }}
                  transition={{ ...soft, delay: i * 0.022 + p * 0.05 }} />;
              })}
              {(rows.length - 1 - i) % every === 0 &&
                <text className={i === cur ? 'sel' : ''} x={axis + slot * i + slot / 2} y={H - 3} textAnchor="middle">{label(r)}</text>}
            </g>;
          })}
          {m && (() => {
            // Підказка з сумою їде над вибраним стовпчиком.
            const t = nf0.format(m.utilities) + ' ₴', tw = t.length * 6.4 + 14;
            const cx = Math.min(Math.max(axis + slot * cur + slot / 2, axis + tw / 2), W - tw / 2);
            const cy = Math.max(h - m.utilities / top * h - 26, 0);
            return <motion.g className="tip" initial={false} animate={{ x: cx, y: cy }} transition={spring} style={{ pointerEvents: 'none' }}>
              <rect x={-tw / 2} y="0" width={tw} height="20" rx="10" />
              <text x="0" y="14" textAnchor="middle">{t}</text>
            </motion.g>;
          })()}
        </svg>
      </div>
      <div style={{ marginTop: 12, position: 'relative', overflow: 'hidden' }}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir.current}>
          {m && <motion.div key={keyOf(m)} custom={dir.current}
            variants={{ in: d => ({ opacity: 0, x: d * 40 }), on: { opacity: 1, x: 0 }, out: d => ({ opacity: 0, x: d * -40 }) }}
            initial="in" animate="on" exit="out" transition={spring}>
            <div className="row"><span className="grow b" style={{ fontSize: 15 }}>{title(m)}</span>
              {m.exclude && <span className="tag warn">не враховується</span>}</div>
            <div style={{ marginTop: 6 }}><Breakdown m={m} />{extra(m)}</div>
          </motion.div>}
        </AnimatePresence>
      </div>
    </>
  );
}
