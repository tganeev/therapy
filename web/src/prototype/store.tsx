import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { EXERCISES, type Measurement, type PrototypeState } from './types';

const KEY = 'lfk-prototype-v1';

const INITIAL: PrototypeState = {
  program: { weeks: 6, startDate: '2026-11-09', exercises: EXERCISES.map((e) => ({ ...e })) },
  completed: 12,
  before: null,
  after: null,
  feedback: '',
  feedbackVoice: false,
  doctorComment: 'Техника верная. На следующем занятии изменим диапазон метрики 1, чтобы не было боли.',
};

function load(): PrototypeState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return INITIAL;
    const parsed = JSON.parse(raw) as Partial<PrototypeState>;
    return {
      ...INITIAL,
      ...parsed,
      program: { ...INITIAL.program, ...(parsed.program ?? {}) },
      before: parsed.before ?? null,
      after: parsed.after ?? null,
    };
  } catch {
    return INITIAL;
  }
}

interface Ctx {
  state: PrototypeState;
  sessionsTotal: number;
  saveProgram: (program: PrototypeState['program']) => void;
  saveExercises: (exercises: PrototypeState['program']['exercises']) => void;
  saveBefore: (m: Measurement) => void;
  saveAfter: (m: Measurement, feedback: string, feedbackVoice: boolean) => void;
  completeSession: () => void;
  reset: () => void;
}

const StoreContext = createContext<Ctx | null>(null);

export function PrototypeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PrototypeState>(load);

  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  const sessionsTotal = Math.max(1, state.program.weeks * 3);
  const value = useMemo<Ctx>(
    () => ({
      state,
      sessionsTotal,
      saveProgram: (program) => setState((s) => ({ ...s, program })),
      saveExercises: (exercises) =>
        setState((s) => ({ ...s, program: { ...s.program, exercises } })),
      saveBefore: (before) => setState((s) => ({ ...s, before })),
      saveAfter: (after, feedback, feedbackVoice) =>
        setState((s) => ({ ...s, after, feedback, feedbackVoice })),
      completeSession: () =>
        setState((s) => ({
          ...s,
          completed: Math.min(s.program.weeks * 3, s.completed + 1),
        })),
      reset: () => {
        localStorage.removeItem(KEY);
        setState({ ...INITIAL, program: { ...INITIAL.program, exercises: EXERCISES.map((e) => ({ ...e })) } });
      },
    }),
    [state, sessionsTotal],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function usePrototype(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('usePrototype must be used inside PrototypeProvider');
  return ctx;
}
