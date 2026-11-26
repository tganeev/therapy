// Пилот: мелкая моторика. Упрощённый контракт врачебного кабинета.

export type Slot = 'morning' | 'evening';
export type SessionStatus = 'COMPLETED' | 'PENDING';

/** Один комплекс: утренний или вечерний. */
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
}

export interface PilotPatient {
  id: string;
  full_name: string;
  login: string;
  /** Сколько комплексов выполнено сегодня: 0..2. */
  today_completed: number;
  program: PilotProgram | null;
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
}

export interface PilotApi {
  suggestLogin(): Promise<PilotLoginSuggestion>;
  patients(): Promise<PilotPatient[]>;
  patient(id: string): Promise<PilotPatient>;
  createPatient(input: PilotCreateInput): Promise<PilotCreatedPatient>;
  assignProgram(patientId: string, input: PilotAssignInput): Promise<void>;
  sessions(patientId: string, from: string, to: string): Promise<PilotSession[]>;
}
