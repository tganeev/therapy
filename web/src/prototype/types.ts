export interface Exercise {
  id: number;
  title: string;
  sets: number;
  reps: number;
  metric1: string;
  metric2: string;
  side: 'обе' | 'правая' | 'левая';
}

export interface Measurement {
  systolic: string;
  diastolic: string;
  pulse: string;
  pain: string;
  wellbeing: string;
  comment: string;
  voice: boolean;
}

export interface PrototypeState {
  program: {
    weeks: number;
    startDate: string;
    exercises: Exercise[];
  };
  completed: number;
  before: Measurement | null;
  after: Measurement | null;
  feedback: string;
  feedbackVoice: boolean;
  doctorComment: string;
}

export const PATIENT = {
  id: 'anna',
  name: 'Иванова Анна Сергеевна',
  age: 64,
  diagnosis: 'Последствия ишемического инсульта, левосторонний гемипарез',
  icd: 'I69.3',
  email: 'anna@demo.local',
};

export const EXERCISES: Exercise[] = [
  { id: 1, title: 'Упражнение 1', sets: 3, reps: 10, metric1: '0–90', metric2: '0–45', side: 'обе' },
  { id: 2, title: 'Упражнение 2', sets: 3, reps: 10, metric1: '0–45', metric2: '0–30', side: 'правая' },
  { id: 3, title: 'Упражнение 3', sets: 3, reps: 10, metric1: '0–90', metric2: '0–45', side: 'левая' },
  { id: 4, title: 'Упражнение 4', sets: 3, reps: 10, metric1: '0–30', metric2: '0–20', side: 'обе' },
  { id: 5, title: 'Упражнение 5', sets: 2, reps: 8, metric1: '0–60', metric2: '0–30', side: 'обе' },
  { id: 6, title: 'Упражнение 6', sets: 3, reps: 10, metric1: '0–45', metric2: '0–30', side: 'обе' },
  { id: 7, title: 'Упражнение 7', sets: 2, reps: 10, metric1: '0–45', metric2: '0–30', side: 'обе' },
  { id: 8, title: 'Упражнение 8', sets: 3, reps: 10, metric1: '0–90', metric2: '0–45', side: 'обе' },
  { id: 9, title: 'Упражнение 9', sets: 2, reps: 6, metric1: '0–30', metric2: '0–20', side: 'обе' },
  { id: 10, title: 'Упражнение 10', sets: 2, reps: 6, metric1: '0–30', metric2: '0–20', side: 'обе' },
  { id: 11, title: 'Упражнение 11', sets: 3, reps: 12, metric1: '0–30', metric2: '0–20', side: 'обе' },
  { id: 12, title: 'Упражнение 12', sets: 2, reps: 20, metric1: '0–40', metric2: '0–20', side: 'обе' },
];
