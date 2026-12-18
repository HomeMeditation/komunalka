import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as C from './core.js';
import App from './App.jsx';
import './styles.css';

async function start() {
  // Лише на localhost: ?demo підставляє дані з ПК (файл .dev/demo.json не публікується).
  // VITE_DEMO=1 — те саме в тестовій збірці для перевірки на телефоні по Wi-Fi (у публікацію не йде).
  if ((import.meta.env.DEV || import.meta.env.VITE_DEMO) && new URLSearchParams(location.search).has('demo') && !C.readings().length) {
    try { C.merge(await (await fetch(import.meta.env.BASE_URL + '.dev/demo.json')).json()); C.save(); } catch (e) { /* немає файлу */ }
  }
  createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
}
start();

// Mac-версія: вікно без рамки заголовка — лишаємо місце під кнопки вікна і смужку, за яку вікно можна тягати.
if (import.meta.env.MODE === 'mac') {
  document.documentElement.classList.add('mac');
  const bar = document.createElement('div');
  bar.className = 'mac-drag';
  bar.setAttribute('data-tauri-drag-region', '');
  document.body.appendChild(bar);
}

// Android-застосунок: Chrome усередині вміє справжній вигин сторінки під склом Glisse — і малює його щокадру,
// від чого застосунок сильно гальмував. Вигин вимикаємо (офіційний перемикач Glisse), розмиття лишається.
// Клас android — щоб підняти нижню панель над системною смугою жестів.
if (import.meta.env.MODE === 'android') {
  document.documentElement.setAttribute('data-glisse-refraction', 'off');
  document.documentElement.classList.add('android');
}

// В Android-застосунку файли й так лежать усередині, service worker не потрібен.
if ('serviceWorker' in navigator && import.meta.env.PROD && import.meta.env.MODE !== 'android' && import.meta.env.MODE !== 'mac') navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {});
// Просимо браузер не очищати сховище застосунку, коли бракує місця.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
