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

/** Упражнение в шаблоне или плановом занятии. */
export interface TemplateExercise {
  exercise_id: ExerciseId;
  sets: number;
  reps_per_set: number;
  order_in_session: number;
}

/** Шаблон занятия: упражнения, дни недели, время. */
export interface SessionTemplate {
  id?: string;
  seq_no: number;
  title: string;
  /** `HH:MM:SS` */
  time_of_day: string;
  /** 1..7, пн=1 */
  days_of_week: number[];
  exercises: TemplateExercise[];
}

/** Запланированное занятие с конкретной датой. */
export interface PlannedSession {
  id: string;
  date: string;
  order_in_day: number;
  time_of_day: string;
  seq_no: number;
  note: string | null;
  exercises: TemplateExercise[];
}

/** Версия назначения без вложенных шаблонов. */
export interface ProgramAssignment {
  id: string;
  title: string;
  period_weeks: number;
  starts_on: string;
  ended_at: string | null;
  created_at: string | null;
}

/** Текущее назначение с шаблонами, планом и историей. */
export interface ProgramDetail {
  assignment: ProgramAssignment;
  templates: SessionTemplate[];
  planned_sessions: PlannedSession[];
  history: ProgramAssignment[];
}

/** Тело запроса на назначение программы. */
export interface ProgramAssignInput {
  title: string;
  period_weeks: number;
  starts_on: string;
  templates: SessionTemplate[];
  planned_sessions?: PlannedSession[];
  future_action?: 'replace' | 'keep_until_period_end' | 'cancel';
}

/** Ответ на создание пациента: пароль показывается один раз. */
export interface PatientCreated {
  id: string;
  full_name: string;
  email: string;
  birth_year: number | null;
  initial_password: string;
}

/** Данные для создания пациента. */
export interface PatientCreateInput {
  full_name: string;
  email: string;
  birth_year: number | null;
}

/** Единый интерфейс доступа к данным: live-бэкенд или демо-режим. */
export interface CabinetApi {
  login(email: string, password: string): Promise<AuthInfo>;
  patients(): Promise<PatientOverview[]>;
  patient(id: string): Promise<PatientDetail>;
  session(id: string): Promise<SessionDetail>;
  /** Создание пациента врачом; в демо-режиме — только в памяти сессии. */
  createPatient(input: PatientCreateInput): Promise<PatientCreated>;
  /** Текущее назначение; ошибка 404, если программы нет. */
  program(patientId: string): Promise<ProgramDetail>;
  /** Назначение или переназначение программы. */
  assignProgram(patientId: string, input: ProgramAssignInput): Promise<ProgramDetail>;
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
