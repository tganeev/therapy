import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Конфиг исполняется в node, но браузерный tsconfig не знает @types/node —
// объявляем минимум для чтения переменных окружения.
declare const process: { env: Record<string, string | undefined> };

// Адрес локального API для dev-прокси (тот же набор путей, что в продовом
// web/nginx.conf проксируется на api:8000) — чтобы VITE_API_BASE=same-origin
// работало одинаково и в dev, и в docker.
const apiTarget = `http://127.0.0.1:${process.env.API_PORT ?? '8000'}`;

// Конфигурации упражнений и демо-данные лежат вне корня web/ — разрешаем
// dev-серверу отдавать файлы из родительской директории репозитория.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': '/src' },
  },
  server: {
    fs: { allow: ['..'] },
    proxy: {
      '/api': apiTarget,
      '/health': apiTarget,
      '/docs': apiTarget,
      '/openapi.json': apiTarget,
      '/redoc': apiTarget,
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
