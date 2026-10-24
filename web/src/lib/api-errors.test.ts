import { describe, expect, it } from 'vitest';
import { ApiError } from '../api/types';
import {
  describeError,
  isNetworkError,
  isNotFound,
  isNotImplemented,
  orNullOn404,
} from './api-errors';

describe('классификация ошибок', () => {
  it('404 — «не найдено»', () => {
    expect(isNotFound(new ApiError(404, 'нет'))).toBe(true);
    expect(isNotFound(new ApiError(500, 'сбой'))).toBe(false);
    expect(isNotFound(new Error('иное'))).toBe(false);
  });

  it('501 — раздел не реализован', () => {
    expect(isNotImplemented(new ApiError(501, 'демо'))).toBe(true);
    expect(isNotImplemented(new ApiError(404, 'нет'))).toBe(false);
  });

  it('0 — сеть недоступна', () => {
    expect(isNetworkError(new ApiError(0, 'сеть'))).toBe(true);
    expect(isNetworkError(new ApiError(500, 'сбой'))).toBe(false);
  });
});

describe('orNullOn404', () => {
  it('404 превращается в null', async () => {
    await expect(
      orNullOn404(Promise.reject(new ApiError(404, 'нет'))),
    ).resolves.toBeNull();
  });

  it('остальные ошибки пробрасываются', async () => {
    await expect(
      orNullOn404(Promise.reject(new ApiError(500, 'сбой сервера'))),
    ).rejects.toThrow('сбой сервера');
    await expect(
      orNullOn404(Promise.reject(new ApiError(0, 'нет сети'))),
    ).rejects.toThrow('нет сети');
  });

  it('успешный результат проходит как есть', async () => {
    await expect(orNullOn404(Promise.resolve({ ok: true }))).resolves.toEqual({
      ok: true,
    });
  });
});

describe('describeError', () => {
  it('даёт понятные тексты', () => {
    expect(describeError(new ApiError(0, ''))).toContain('Сервер недоступен');
    expect(describeError(new ApiError(501, ''))).toContain('демо-режиме');
    expect(describeError(new ApiError(400, 'Плохой запрос'))).toBe('Плохой запрос');
    expect(describeError(new Error('бум'))).toBe('бум');
    expect(describeError('строка')).toContain('Не удалось');
  });
});
