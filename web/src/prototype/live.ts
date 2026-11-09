import { useApi, useAuth } from '../auth/AuthContext';
import { isDemoMode } from '../api';
import { usePrototypeMode } from './mode';
import { orNullOn404 } from '../lib/api-errors';
import { useAsync } from '../lib/useAsync';
import type { Patient, PatientDetail, PatientOverview, ProgramDetail } from '../api/types';
import { planFromProgram } from '../lib/workouts';

/** Живой режим: включён VITE_API_BASE и есть токен врача. */
export function useLiveMode() {
  const { token, role } = useAuth();
  const { mode } = usePrototypeMode();
  return {
    live: mode === 'live' && !isDemoMode && Boolean(token) && role === 'doctor',
    token,
  };
}

export function useLivePatients() {
  const api = useApi();
  const { live } = useLiveMode();
  const query = useAsync<PatientOverview[]>(
    () => (live ? api.patients() : Promise.resolve([])),
    [api, live],
  );
  return { live, ...query };
}

export function programFromPatient(patient: Patient): ProgramDetail | null {
  if (!patient.program) return null;
  return {
    assignment: {
      id: `derived-${patient.id}`,
      title: patient.program.title,
      period_weeks: patient.program.period_weeks,
      starts_on: patient.program.assigned_at,
      ended_at: null,
      created_at: null,
    },
    templates: [],
    planned_sessions: planFromProgram(patient),
    history: [],
  };
}

export function useLivePatient(id: string) {
  const api = useApi();
  const { live } = useLiveMode();
  const query = useAsync<PatientDetail | null>(
    () => (live && id ? api.patient(id) : Promise.resolve(null)),
    [api, id, live],
  );
  return { live, ...query };
}

export function useLiveProgram(id: string) {
  const api = useApi();
  const { live } = useLiveMode();
  const query = useAsync<ProgramDetail | null>(
    () => (live && id ? orNullOn404(api.program(id)) : Promise.resolve(null)),
    [api, id, live],
  );
  return { live, ...query };
}

export function useLiveSchedule() {
  const api = useApi();
  const { live } = useLiveMode();
  const query = useAsync<{ patient: PatientDetail['patient']; program: ProgramDetail } | null>(
    async () => {
      if (!live) return null;
      const patients = await api.patients();
      for (const row of patients) {
        if (!row.patient.program) continue;
        const resolved = programFromPatient(row.patient);
        if (resolved) return { patient: row.patient, program: resolved };
      }
      return null;
    },
    [api, live],
  );
  return { live, ...query };
}
