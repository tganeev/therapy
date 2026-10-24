// Различение «сущности нет» (404) и «сервер недоступен / сбой» (0, 5xx).
//
// Зачем: страницы писали `.catch(() => null)`, из-за чего сетевой сбой
// выглядел как «программы нет» — врач мог назначить новую программу поверх
// существующей. Теперь 404 трактуем как «не найдено», а остальное
// пробрасываем в useAsync, чтобы показать ErrorBox.

import { ApiError } from '../api/types';

/** Ошибка «не найдено» (404). Всё прочее — реальный сбой. */
export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

/** Ошибка «функция доступна только в демо-режиме» (501). */
export function isNotImplemented(error: unknown): boolean {
  return error instanceof ApiError && error.status === 501;
}

/** Сбой сети (fetch не дошёл до сервера). */
export function isNetworkError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}

/**
 * Оборачивает промис: 404 → null, остальные ошибки пробрасываются.
 * Использование: `useAsync(() => orNull(api.program(id)), [api, id])`.
 */
export async function orNullOn404<T>(promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

/** Человекочитаемый текст ошибки для ErrorBox. */
export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) {
      return 'Сервер недоступен. Проверьте соединение и повторите попытку.';
    }
    if (error.status === 501) {
      return 'Раздел доступен только в демо-режиме.';
    }
    return error.message;
  }
  return error instanceof Error ? error.message : 'Не удалось загрузить данные';
}
