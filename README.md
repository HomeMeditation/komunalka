# Комуналка

Облік і прогноз комунальних витрат. React + [Motion for React](https://motion.dev/docs/react), збірка Vite.
Живе на https://homemeditation.github.io/komunalka/

Дані — на пристрої та в Google Таблиці (Apps Script `/exec` + ключ, вводяться в «Налаштуваннях», у репозиторії їх немає).

- `npm run dev` — локально на http://localhost:8124/komunalka/ (`?demo` — дані з ПК з `.dev/demo.json`, `node test/make-demo.mjs`)
- `npm test` — звіряє розрахунки зі старою версією (app.js 1.2) на даних з ПК
- push у `main` — GitHub Actions збирає й публікує сайт
