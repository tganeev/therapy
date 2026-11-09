import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Конфигурации упражнений и демо-данные лежат вне корня web/ — разрешаем
// dev-серверу отдавать файлы из родительской директории репозитория.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': '/src' },
  },
  server: {
    fs: { allow: ['..'] },
    // Только для локального live-прототипа: браузер ходит на тот же origin,
    // Vite проксирует /api на удалённый API (обходим CORS при разработке).
    proxy: {
      '/api': {
        target: 'http://2.26.73.137:8080',
        changeOrigin: true,
      },
      '/health': {
        target: 'http://2.26.73.137:8080',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
