// Загрузка медкарт всех пациентов для таблицы и сводок.
//
// Одна недоступная карта не должна ломать список: ошибки отдельных
// запросов гасим через orNullOn404 и просто не показываем диагноз.

import { useMemo } from 'react';
import { useApi } from '../auth/AuthContext';
import type { MedicalCard } from '../api/types';
import { orNullOn404 } from './api-errors';
import { useAsync } from './useAsync';

export function useMedicalCards(patientIds: string[]) {
  const api = useApi();
  // Ключ стабилен между рендерами: сортируем и склеиваем id.
  const key = useMemo(() => [...patientIds].sort().join('|'), [patientIds]);

  return useAsync<Map<string, MedicalCard>>(async () => {
    const ids = key ? key.split('|') : [];
    const cards = await Promise.all(
      ids.map(async (id) => {
        try {
          const card = await orNullOn404(api.medicalCard(id));
          return card ? ([id, card] as const) : null;
        } catch {
          // Сбой сети по одной карте — не повод скрывать весь список.
          return null;
        }
      }),
    );
    return new Map(
      cards.filter((row): row is [string, MedicalCard] => row !== null),
    );
  }, [api, key]);
}

/** Короткая форма диагноза для узких колонок таблицы. */
export function shortDiagnosis(diagnosis: string, maxLength = 40): string {
  const trimmed = diagnosis.trim();
  if (!trimmed) return '';
  if (trimmed.length <= maxLength) return trimmed;
  // Обрезаем по границе слова, если получается не слишком коротко.
  const cut = trimmed.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${base.trimEnd()}…`;
}
