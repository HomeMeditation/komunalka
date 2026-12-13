import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Сайт живе за адресою https://homemeditation.github.io/komunalka/
export default defineConfig({
  base: '/komunalka/',
  plugins: [react()],
  server: { port: 8124 },
});
