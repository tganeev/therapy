// Контракт API кабинета врача (см. docs/web-api-contract.md).
// Формат сводки сессии совпадает с session_summary движка
// (docs/algo-spec.md §8), поля переименованы в snake_case REST-стиля.

export type ExerciseId = 'squat' | 'knee_flexion' | 'shoulder_abduction';
export type Role = 'doctor' | 'patient';

export interface AuthInfo {
  access_token: string;
  role: Role;
  full_name: string;
}

export interface ProgramExercise {
  exercise_id: ExerciseId;
  /** Сессий в неделю по программе. */
  sessions_per_week: number;
  /** Целевые повторы за сессию. */
  target_reps: number;
}

export interface TrainingProgram {
  id: string;
  title: string;
  /** ISO-дата назначения. */
  assigned_at: string;
  /** Длительность программы в неделях. */
  period_weeks: number;
  exercises: ProgramExercise[];
}

export interface Patient {
  id: string;
  full_name: string;
  birth_year: number;
  program: TrainingProgram | null;
}

/** session_summary движка: docs/algo-spec.md §8. */
export interface SessionSummary {
  exercise_id: ExerciseId;
  total_reps: number;
  correct_reps: number;
  correct_ratio: number | null;
  /** Метрики по повторам: ключ вида `knee_angle_min` → значение на каждый реп. */
  rom: Record<string, number[]>;
  /** prompt_key → число срабатываний. */
  technique_counts: Record<string, number>;
  tracking_lost_count: number;
  tracked_ratio: number | null;
  duration_ms: number;
  summary_state: 'completed' | 'interrupted';
}

export interface Session {
  id: string;
  patient_id: string;
  exercise_id: ExerciseId;
  /** ISO-datetime начала сессии. */
  started_at: string;
  device: 'android' | 'web';
  summary: SessionSummary;
}

export interface RepEvent {
  rep: number;
  t_start_ms: number;
  t_end_ms: number;
  correct: boolean;
  metrics: Record<string, number>;
  /** Ключи подсказок некорректного повтора (пусто, если реп зачтён). */
  errors: string[];
}

export interface TechniqueEvent {
  rule: string;
  prompt_key: string;
  severity: 'warning';
  t_ms: number;
}

export interface SessionDetail extends Session {
  reps: RepEvent[];
  technique_events: TechniqueEvent[];
}

/** Агрегаты по всей истории пациента — строка списка пациентов. */
export interface PatientOverview {
  patient: Patient;
  last_session: Session | null;
  totals: {
    sessions: number;
    total_reps: number;
    correct_reps: number;
    correct_ratio: number | null;
    avg_tracked_ratio: number | null;
  };
  /** Доля выполнения программы на сегодня, [0..1], null — программы нет. */
  program_completion: number | null;
}

export interface PatientDetail {
  patient: Patient;
  sessions: Session[];
}

/** Единый интерфейс доступа к данным: live-бэкенд или демо-режим. */
export interface CabinetApi {
  login(email: string, password: string): Promise<AuthInfo>;
  patients(): Promise<PatientOverview[]>;
  patient(id: string): Promise<PatientDetail>;
  session(id: string): Promise<SessionDetail>;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}
