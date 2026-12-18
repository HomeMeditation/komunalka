// «Рідке скло» для лінзи нижньої панелі (експеримент).
// Принцип: під склом лежить копія рядка вкладок, а SVG-фільтр (feDisplacementMap) зсуває її пікселі
// за «картою вигину»: у центрі — легке збільшення, біля країв — сильне заломлення всередину, як у краплі.
// Плюс світлий відблиск по контуру (CSS).
// Фільтр застосовано до вмісту самої панелі, тому працює і в Chromium (Android), і в WebKit (iPhone, Mac).
import { useMemo } from 'react';
import { motion, useTransform } from 'motion/react';
import { NavIcon } from './icons.jsx';

// Чи можна показувати скло: «Зменшити прозорість» і «Зменшити рух» — лишаємо звичайну лінзу.
export const glassAllowed = () =>
  typeof matchMedia === 'function' &&
  !matchMedia('(prefers-reduced-transparency: reduce)').matches &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches;

const maps = new Map();
// Карта вигину для «пігулки» W×H: червоний канал — зсув по X, зелений — по Y (128 = без зсуву).
function lensMap(W, H) {
  const key = W + 'x' + H;
  if (maps.has(key)) return maps.get(key);
  const r = H / 2, rim = r * 0.5;              // товщина «скла» біля краю, де заломлення помітне
  const edgeOff = H * 0.16, mag = 0.10;          // сила заломлення на краю і збільшення в центрі
  const S = 2 * (edgeOff + mag * W / 2);         // масштаб для feDisplacementMap
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = x + 0.5 - W / 2, dy = y + 0.5 - H / 2;
    const qx = Math.max(Math.abs(dx) - (W / 2 - r), 0), qy = Math.abs(dy);
    const len = Math.hypot(qx, qy), dist = r - len;  // відстань до краю (всередині > 0)
    let ox = 0, oy = 0;
    if (dist > 0) {
      const t = Math.min(dist / rim, 1), edge = (1 - t) * (1 - t) * (1 - t);
      const nx = len ? Math.sign(dx) * qx / len : 0, ny = len ? Math.sign(dy) * qy / len : 0;
      ox = -nx * edgeOff * edge - dx * mag;        // беремо пікселі ближче до центру → вміст «затікає» до країв
      oy = -ny * edgeOff * edge - dy * mag;
    }
    const i = (y * W + x) * 4;
    d[i] = Math.round(255 * (ox / S + 0.5)); d[i + 1] = Math.round(255 * (oy / S + 0.5)); d[i + 2] = 128; d[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const res = { url: c.toDataURL(), S };
  maps.set(key, res);
  return res;
}

// Скло W×H, що їде разом із лінзою. x і w — положення й ширина лінзи (motion values) у системі координат панелі.
export function LiquidLens({ W, H, x, w, navW, navH, tabs, hover }) {
  const { url, S } = useMemo(() => lensMap(W, H), [W, H]);
  const cloneX = useTransform([x, w], ([xv, wv]) => -(xv + (wv - W) / 2));
  return (
    <motion.div className="lens-glass" style={{ width: W, height: H, marginLeft: -W / 2 }}
      initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1.12 }} exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.15 } }}
      transition={{ type: 'spring', stiffness: 500, damping: 26 }}>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id="navlens" x="0" y="0" width="1" height="1" colorInterpolationFilters="sRGB">
          <feImage href={url} x="0" y="0" width={W} height={H} preserveAspectRatio="none" result="map" />
          <feDisplacementMap in="SourceGraphic" in2="map" scale={S} xChannelSelector="R" yChannelSelector="G" />
          {/* легке розкладання кольору на краях: червоний канал зсунуто трохи сильніше */}
        </filter>
      </svg>
      <div className="lens-src" style={{ filter: 'url(#navlens)' }}>
        <motion.div className="nav-clone" aria-hidden="true" style={{ x: cloneX, width: navW, height: navH }}>
          {tabs.map(([id, label, icon]) => (
            <button key={id} tabIndex={-1} className={hover === id ? 'on' : ''}>
              <span style={{ display: 'grid' }}><NavIcon n={icon} on={hover === id} /></span>
              <span>{label}</span>
            </button>
          ))}
        </motion.div>
      </div>
    </motion.div>
  );
}
