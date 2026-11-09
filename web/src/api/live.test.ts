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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('liveApi: разделы без бэкенда (501)', () => {
  const api = liveApi('token');

  it('отклоняют промис, а не бросают синхронно', async () => {
    await expectDemoOnly(() => api.medicalCard('p1'));
    await expectDemoOnly(() => api.updateMedicalCard('p1', {}));
    await expectDemoOnly(() => api.sessionFeedback('s1'));
    await expectDemoOnly(() => api.saveFeedback('s1', {} as PatientFeedback));
    await expectDemoOnly(() => api.saveSession({} as SaveSessionInput));
  });

  it('ошибка — ApiError со статусом 501', async () => {
    const err = await api.medicalCard('p1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(501);
  });
});

describe('liveApi: пациентский контур', () => {
  it('входит пациентом и получает patient_id', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          access_token: 'jwt',
          token_type: 'bearer',
          role: 'patient',
          full_name: 'Иванова Анна',
          patient_id: '7c2f1d3e-0000-4000-8000-000000000001',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const info = await liveApi('').login('anna@demo.local', 'demo123', 'patient');
    expect(info.role).toBe('patient');
    expect(info.patient_id).toBe('7c2f1d3e-0000-4000-8000-000000000001');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/auth/login'),
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('собирает занятия из patient overview', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          patient: {
            id: 'p1',
            full_name: 'Иванова Анна',
            birth_year: 1992,
            program: null,
          },
          program: null,
          sessions: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(liveApi('jwt').workouts('p1')).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/v1/patient/overview'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer jwt',
        }),
      }),
    );
  });
});
