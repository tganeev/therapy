// Live-контур: разделы без бэкенда отвечают 501. Методы контракта обязаны
// возвращать отклонённый промис, а не бросать синхронно: синхронный throw
// из не-async стрелки в useAsync пробивает useEffect и роняет страницу
// в ErrorBoundary (падение /patients/:id из-за medicalCard).

import { describe, expect, it } from 'vitest';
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
