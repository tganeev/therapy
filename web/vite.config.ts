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
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
