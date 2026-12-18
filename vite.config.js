import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import glissePatch from './glisse-patch.js';

// Сайт живе за адресою https://homemeditation.github.io/komunalka/
// Для Android (Capacitor) і Mac (Tauri) збираємо з відносними шляхами: npm run android / npm run mac
export default defineConfig(({ mode }) => ({
  base: mode === 'android' || mode === 'mac' ? './' : '/komunalka/',
  plugins: [glissePatch(), react()],
  // Glisse не пакуємо наперед у режимі розробки — інакше латка до нього не дійде
  optimizeDeps: { exclude: ['glisse'] },
  server: { port: 8124 },
}));
