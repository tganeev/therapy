// Загрузка занятий всех пациентов для обзорного расписания врача.

import { useAuth, useApi } from '../auth/AuthContext';
import type { PatientWorkouts } from './workouts';
import { useAsync } from './useAsync';

/**
 * Возвращает занятия по всем пациентам. `patients()` даёт список с ФИО,
 * `workouts(id)` — план и факт конкретного пациента. Ошибка любого запроса
 * пробрасывается в useAsync, чтобы врач увидел ErrorBox, а не пустой экран.
 */
export function useSchedule() {
  const api = useApi();
  const { token } = useAuth();

  return useAsync<PatientWorkouts[]>(async () => {
    if (!token) return [];
    const overview = await api.patients();
    const entries = await Promise.all(
      overview.map(async (row) => ({
        patient_id: row.patient.id,
        patient_name: row.patient.full_name,
        workouts: await api.workouts(row.patient.id),
      })),
    );
    return entries;
  }, [api, token]);
}
