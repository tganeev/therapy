// Контракт API кабинета врача (см. docs/web-api-contract.md).
// Формат сводки сессии совпадает с session_summary движка
// (docs/algo-spec.md §8), поля переименованы в snake_case REST-стиля.

export type ExerciseId = 'squat' | 'knee_flexion' | 'shoulder_abduction';
export type Role = 'doctor' | 'patient';

/** Статус планового занятия (план vs факт). */
export type DayStatus = 'future' | 'missed' | 'partial' | 'done';

export interface AuthInfo {
  access_token: string;
  role: Role;
  full_name: string;
  /** Для роли `patient` — id пациента из справочника. */
  patient_id?: string | null;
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
  login?: string;
  /** Новые пациенты создаются только по логину/паролю — год неизвестен. */
  birth_year: number | null;
  program: TrainingProgram | null;
}

/** Данные пациентского контура: программа и свои сессии. */
export interface PatientCabinetOverview {
  patient: Patient;
  program: ProgramDetail | null;
  sessions: Session[];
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

/** Самочувствие после тренировки (отзыв пациента). */
export type Wellbeing = 'great' | 'mild' | 'moderate' | 'severe';

export interface PatientFeedback {
  wellbeing: Wellbeing;
  comment: string;
  /** ISO-дата заполнения; null — отзыв ещё не сохранён. */
  created_at: string | null;
}

export interface SessionDetail extends Session {
  reps: RepEvent[];
  technique_events: TechniqueEvent[];
  /** Отзыв пациента о занятии (форма 10). */
  feedback?: PatientFeedback | null;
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
  today_completed?: number;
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
  /** Название занятия («Утренняя тренировка»). */
  title?: string | null;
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

/** Ответ на создание пациента: введённый пароль показывается один раз. */
export interface PatientCreated {
  id: string;
  login: string;
  role: 'patient';
  initial_password: string;
}

/** Данные для создания пациента. */
export interface PatientCreateInput {
  login: string;
  password: string;
}

/** Свободный логин, сгенерированный бэкендом. */
export interface LoginSuggestion {
  login: string;
}

/** Цель реабилитации в медкарте (форма 8). */
export interface MedicalGoal {
  id: string;
  text: string;
  done: boolean;
}

/** Медицинская карта пациента (форма 8). */
export interface MedicalCard {
  patient_id: string;
  sex: 'female' | 'male' | null;
  height_cm: number | null;
  weight_kg: number | null;
  dominant_hand: 'right' | 'left' | null;
  diagnosis: string;
  icd10: string;
  diagnosis_date: string | null;
  complaints: string;
  anamnesis: string;
  goals: MedicalGoal[];
  restrictions: string;
}

/** Факт по одному упражнению внутри занятия (форма 10). */
export interface WorkoutExerciseFact {
  exercise_id: ExerciseId;
  planned_reps: number;
  actual_reps: number;
  correct_reps: number;
  /** Факт-сессия этого упражнения в этот день, если была. */
  session_id: string | null;
  has_session: boolean;
  correct_ratio: number | null;
  duration_ms: number;
  tracking_lost_count: number;
}

/** Занятие (сессия дня) = плановое занятие + факт по упражнениям. */
export interface WorkoutView {
  planned_id: string;
  date: string;
  time_of_day: string;
  title: string;
  seq_no: number;
  status: DayStatus;
  exercises: WorkoutExerciseFact[];
  planned_reps: number;
  actual_reps: number;
  correct_reps: number;
  duration_ms: number;
  correct_ratio: number | null;
  session_ids: string[];
}

/** Результат тренировки, который присылает пациент (форма 13). */
export interface SaveSessionInput {
  patient_id: string;
  exercise_id: ExerciseId;
  /** Всего повторов за упражнение. */
  total_reps: number;
  /** Из них зачтено (корректных). */
  correct_reps: number;
  /** Длительность упражнения, мс. */
  duration_ms: number;
  /** ISO-datetime старта; если нет — берётся текущее время. */
  started_at?: string;
}

export interface AppSettings {
  only_current_date: boolean;
}

/** Единый интерфейс доступа к данным: live-бэкенд или демо-режим. */
export interface CabinetApi {
  login(login: string, password: string, role?: Role): Promise<AuthInfo>;
  /** Свободный осмысленный логин (только врач). */
  suggestLogin(): Promise<LoginSuggestion>;
  patients(): Promise<PatientOverview[]>;
  patient(id: string): Promise<PatientDetail>;
  session(id: string): Promise<SessionDetail>;
  /** Создание пациента врачом; в демо-режиме — только в памяти сессии. */
  createPatient(input: PatientCreateInput): Promise<PatientCreated>;
  /** Текущее назначение; ошибка 404, если программы нет. */
  program(patientId: string): Promise<ProgramDetail>;
  /** Назначение или переназначение программы. */
  assignProgram(patientId: string, input: ProgramAssignInput): Promise<ProgramDetail>;
  /** Занятия пациента: план + факт (расписание, карточки тренировок). */
  workouts(patientId: string): Promise<WorkoutView[]>;
  /** Медицинская карта пациента. */
  medicalCard(patientId: string): Promise<MedicalCard>;
  /** Сохранение медицинской карты. */
  updateMedicalCard(patientId: string, patch: Partial<MedicalCard>): Promise<MedicalCard>;
  /** Отзыв пациента о занятии (null — не заполнен). */
  sessionFeedback(sessionId: string): Promise<PatientFeedback | null>;
  /** Сохранение отзыва пациента. */
  saveFeedback(sessionId: string, feedback: PatientFeedback): Promise<PatientFeedback>;
  /** Сохранение результата тренировки пациентом (форма 13). */
  saveSession(input: SaveSessionInput): Promise<SessionDetail>;
  /** Глобальные настройки приложения, доступные врачу. */
  appSettings(): Promise<AppSettings>;
  updateAppSettings(patch: Partial<AppSettings>): Promise<AppSettings>;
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