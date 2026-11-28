import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLivePilotApi } from './live';
import { defaultSettings, PROGRAM_TITLE } from './programSettings';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('live pilot api', () => {
  it('читает список пациентов и прогресс сегодня', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(String(url));
      return json([
        {
          id: 'p1',
          full_name: 'Иванова Анна',
          login: 'kindanna',
          today_completed: 1,
          today_total: 3,
          program_completion: 0.5,
          program: { title: PROGRAM_TITLE, assigned_at: '2026-11-12' },
          program_status: 'В процессе',
          strike: 3,
          miss: 1,
        },
      ]);
    });
    const api = createLivePilotApi('token');
    const rows = await api.patients();
    expect(calls[0]).toContain('/api/v1/doctor/patients');
    expect(rows[0]).toMatchObject({
      id: 'p1',
      today_completed: 1,
      today_total: 3,
      program_completion: 0.5,
      program_status: 'В процессе',
      strike: 3,
      miss: 1,
    });
  });

  it('находит пациента в списке, не требуя detail endpoint', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', async (url: string) => {
      calls.push(String(url));
      return json([
        { id: 'p1', full_name: 'Иванова Анна', login: 'kindanna', today_completed: 0 },
      ]);
    });
    const api = createLivePilotApi('token');
    const patient = await api.patient('p1');
    expect(patient.full_name).toBe('Иванова Анна');
    expect(calls[0]).toContain('/doctor/patients');
    expect(calls.some((url) => url.endsWith('/doctor/patients/p1'))).toBe(false);
  });

  it('нормализует сессии и отправляет дату назначения', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      requests.push({ url: String(url), init });
      if (String(url).includes('/sessions')) {
        return json([
          {
            id: 's1',
            date: '2026-11-12',
            slot: 'День',
            status: 'completed',
            duration_seconds: 750,
            blood_pressure: '120/80',
            pulse: 75,
            reps_done: 74,
            reps_plan: 74,
          },
        ]);
      }
      return json({}, 201);
    });
    const api = createLivePilotApi('token');
    const sessions = await api.sessions('p1', '2026-11-01', '2026-11-30');
    expect(sessions[0]).toMatchObject({
      slot: 'day',
      status: 'COMPLETED',
      duration_seconds: 750,
      systolic: 120,
      diastolic: 80,
      pulse: 75,
    });

    const settings = defaultSettings();
    await api.assignProgram('p1', { start_date: '2026-11-20', settings });
    const assign = requests.find((r) => r.url.includes('/assign-program'));
    expect(assign?.init?.method).toBe('POST');
    expect(JSON.parse(String(assign?.init?.body))).toEqual({
      start_date: '2026-11-20',
      settings,
    });
  });

  it('генерирует логин и создаёт пациента по логину и паролю', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      requests.push({ url: String(url), init });
      if (String(url).includes('/suggest-login')) return json({ login: 'kindstep' });
      if (init?.method === 'POST') {
        return json(
          { id: 'p2', login: 'kindstep', role: 'patient', initial_password: 'secret' },
          201,
        );
      }
      return json([]);
    });

    const api = createLivePilotApi('token');
    expect(await api.suggestLogin()).toEqual({ login: 'kindstep' });
    expect(await api.createPatient({ login: 'kindstep', password: 'secret' })).toEqual({
      id: 'p2',
      login: 'kindstep',
      initial_password: 'secret',
    });
    const post = requests.find((r) => r.init?.method === 'POST');
    expect(post?.init?.body).toBe(JSON.stringify({ login: 'kindstep', password: 'secret' }));
  });

  it('сбрасывает пароль пациента', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      requests.push({ url: String(url), init });
      return json({ id: 'p1', login: 'kindstep', initial_password: 'fresh-pass' });
    });
    const api = createLivePilotApi('token');
    expect(await api.resetPassword('p1')).toEqual({
      id: 'p1',
      login: 'kindstep',
      initial_password: 'fresh-pass',
    });
    expect(requests[0].url).toContain('/doctor/patients/p1/reset-password');
    expect(requests[0].init?.method).toBe('POST');
  });

  it('читает настройки назначенной программы', async () => {
    const settings = defaultSettings();
    settings.duration_days = 14;
    vi.stubGlobal('fetch', async (url: string) => {
      if (String(url).includes('/program')) {
        return json({
          assignment: {
            title: PROGRAM_TITLE,
            starts_on: '2026-11-20',
            settings,
          },
        });
      }
      return json([]);
    });
    const api = createLivePilotApi('token');
    const program = await api.program('p1');
    expect(program).toMatchObject({
      title: PROGRAM_TITLE,
      assigned_at: '2026-11-20',
    });
    expect(program?.settings?.duration_days).toBe(14);
  });

  it('читает чаты, историю и отправляет сообщение', async () => {
    const requests: Array<{ url: string; init?: RequestInit }> = [];
    const message = {
      id: 'm1',
      patient_id: 'p1',
      sender_id: 'd1',
      sender_role: 'doctor',
      body: 'Привет',
      created_at: '2026-11-28T12:00:00',
    };
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      requests.push({ url: String(url), init });
      if (String(url).includes('/doctor/chats')) {
        return json([
          {
            patient_id: 'p1',
            patient_name: 'Иванова Анна',
            login: 'kindanna',
            last_message: message,
          },
        ]);
      }
      if (init?.method === 'POST') return json(message, 201);
      return json([message]);
    });
    const api = createLivePilotApi('token');
    const chats = await api.chats();
    expect(chats[0]).toMatchObject({ patient_id: 'p1', login: 'kindanna' });
    expect(chats[0].last_message?.sender_role).toBe('doctor');
    expect((await api.messages('p1'))[0].body).toBe('Привет');
    expect((await api.sendMessage('p1', 'Привет')).id).toBe('m1');
    const post = requests.find((request) => request.init?.method === 'POST');
    expect(post?.url).toContain('/doctor/patients/p1/messages');
    expect(post?.init?.body).toBe(JSON.stringify({ body: 'Привет' }));
  });
});
