// Live-контур: разделы без бэкенда отвечают 501. Методы контракта обязаны
// возвращать отклонённый промис, а не бросать синхронно: синхронный throw
// из не-async стрелки в useAsync пробивает useEffect и роняет страницу
// в ErrorBoundary (падение /patients/:id из-за medicalCard).

import { afterEach, describe, expect, it, vi } from 'vitest';
import { liveApi } from './live';
import { ApiError } from './types';
import type { PatientFeedback, SaveSessionInput } from './types';

async function expectDemoOnly(call: () => Promise<unknown>): Promise<void> {
  let promise: Promise<unknown> | undefined;
  expect(() => {
    promise = call();
  }, 'метод не должен бросать синхронно').not.toThrow();
  expect(promise).toBeInstanceOf(Promise);
  await expect(promise).rejects.toBeInstanceOf(ApiError);
}

describe('liveApi: разделы без бэкенда (501)', () => {
  const api = liveApi('token');

  it('отклоняют промис, а не бросают синхронно', async () => {
    await expectDemoOnly(() => api.login('a@b.c', 'pw', 'patient'));
    await expectDemoOnly(() => api.workouts('p1'));
    await expectDemoOnly(() => api.medicalCard('p1'));
    await expectDemoOnly(() => api.updateMedicalCard('p1', {}));
    await expectDemoOnly(() => api.sessionFeedback('s1'));
    await expectDemoOnly(() => api.saveFeedback('s1', {} as PatientFeedback));
    await expectDemoOnly(() => api.saveSession({} as SaveSessionInput));
  });

  it('ошибка — ApiError со статусом 501', async () => {
    const err = await api.workouts('p1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(501);
  });
});

// Семантика VITE_API_BASE: демо-режим, сентинел same-origin (API за тем же
// nginx, относительные URL) и зачистка хвостовых слэшей — иначе
// `${API_BASE}${path}` даёт протокол-относительный `//api/...`.
async function importLive(): Promise<typeof import('./live')> {
  vi.resetModules();
  return import('./live');
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('API_BASE по VITE_API_BASE', () => {
  it('не задана — undefined (демо-режим)', async () => {
    vi.stubEnv('VITE_API_BASE', '');
    const { API_BASE } = await importLive();
    expect(API_BASE).toBeUndefined();
  });

  it('same-origin — пустая строка, live-режим с относительными URL', async () => {
    vi.stubEnv('VITE_API_BASE', 'same-origin');
    const { API_BASE } = await importLive();
    expect(API_BASE === '').toBe(true);
  });

  it('абсолютный origin — как есть', async () => {
    vi.stubEnv('VITE_API_BASE', 'http://localhost:8000');
    const { API_BASE } = await importLive();
    expect(API_BASE).toBe('http://localhost:8000');
  });

  it('хвостовые слэши и пробелы срезаются', async () => {
    vi.stubEnv('VITE_API_BASE', '  https://api.example.ru/  ');
    const { API_BASE } = await importLive();
    expect(API_BASE).toBe('https://api.example.ru');
  });

  it('isDemoMode включается только при незаданной переменной', async () => {
    vi.stubEnv('VITE_API_BASE', 'same-origin');
    const index = await import('./index');
    expect(index.isDemoMode).toBe(false);
  });
});
