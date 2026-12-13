import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as C from './core.js';
import App from './App.jsx';
import './styles.css';

async function start() {
  // Лише на localhost: ?demo підставляє дані з ПК (файл .dev/demo.json не публікується).
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo') && !C.readings().length) {
    try { C.merge(await (await fetch(import.meta.env.BASE_URL + '.dev/demo.json')).json()); C.save(); } catch (e) { /* немає файлу */ }
  }
  createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>);
}
start();

if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {});
// Просимо браузер не очищати сховище застосунку, коли бракує місця.
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
