// Пилот: реабилитация после инсульта. Упрощённый контракт врачебного кабинета.

export type Slot = 'morning' | 'day' | 'evening';
export type SessionStatus = 'COMPLETED' | 'PENDING';
export type RehabDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type ProgramStatus = 'Назначена' | 'Установлена' | 'В процессе' | 'Выполнена';

export interface RehabThresholds {
  gesture_stable_ms: number;
  extension_ratio: number;
  fan_open_ratio: number;
  fan_close_ratio: number;
  claw_fist_ratio: number;
  claw_straight_ratio: number;
  thumb_touch_distance: number;
  piano_touch_distance: number;
  wall_stable_frames: number;
  wall_lift_delta: number;
  wall_thumb_delta: number;
  wall_release_delta: number;
  wall_thumb_release_delta: number;
  wall_down_delta: number;
}

export interface RehabExerciseSettings {
  exercise_id: string;
  name: string;
  sets: number;
  reps: number;
  rest_seconds: number;
  difficulty: RehabDifficulty;
  use_custom_thresholds: boolean;
  custom_thresholds: RehabThresholds;
}

export interface RehabComplexSettings {
  enabled: boolean;
  exercises: RehabExerciseSettings[];
}

export interface RehabProgramSettings {
  duration_days: number;
  complexes: Record<Slot, RehabComplexSettings>;
  exercises?: RehabExerciseSettings[];
}

/** Один комплекс: утренний, дневной или вечерний. */
export interface PilotSession {
  id: string;
  /** ISO-дата: YYYY-MM-DD. */
  date: string;
  slot: Slot;
  status: SessionStatus;
  /** Время выполнения; null — ещё не выполнено. */
  duration_seconds: number | null;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  reps_done: number | null;
  reps_plan: number | null;
}

export interface PilotProgram {
  title: string;
  /** ISO-дата назначения. */
  assigned_at: string;
  settings?: RehabProgramSettings | null;
}

export interface PilotPatient {
  id: string;
  full_name: string;
  login: string;
  /** Сколько комплексов выполнено сегодня. */
  today_completed: number;
  /** Сколько комплексов запланировано на сегодня. */
  today_total: number;
  /** Доля выполненных занятий от начала программы. */
  program_completion: number | null;
  program: PilotProgram | null;
  program_status: ProgramStatus | null;
  /** Серия дней с выполненным комплексом. */
  strike: number;
  /** Число пропущенных дней. */
  miss: number;
}

export interface PilotCreatedPatient {
  id: string;
  login: string;
  /** Пароль показывается один раз. */
  initial_password: string;
}

export interface PilotCreateInput {
  login: string;
  /** Если пусто — backend генерирует пароль. */
  password?: string;
}

export interface PilotLoginSuggestion {
  login: string;
}

export interface PilotAssignInput {
  start_date: string;
  settings: RehabProgramSettings;
}

export interface ChatMessage {
  id: string;
  patient_id: string;
  sender_id: string;
  sender_role: 'doctor' | 'patient';
  body: string;
  created_at: string;
}

export interface ChatThread {
  patient_id: string;
  patient_name: string;
  login: string;
  last_message: ChatMessage | null;
}

export interface PilotApi {
  suggestLogin(): Promise<PilotLoginSuggestion>;
  patients(): Promise<PilotPatient[]>;
  patient(id: string): Promise<PilotPatient>;
  program(patientId: string): Promise<PilotProgram | null>;
  createPatient(input: PilotCreateInput): Promise<PilotCreatedPatient>;
  assignProgram(patientId: string, input: PilotAssignInput): Promise<void>;
  sessions(patientId: string, from: string, to: string): Promise<PilotSession[]>;
  resetPassword(patientId: string): Promise<PilotCreatedPatient>;
  chats(): Promise<ChatThread[]>;
  messages(patientId: string): Promise<ChatMessage[]>;
  sendMessage(patientId: string, body: string): Promise<ChatMessage>;
}
