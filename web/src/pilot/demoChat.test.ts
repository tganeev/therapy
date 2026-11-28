import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDemoPilotApi } from './demo';

function stubStorage() {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    removeItem: (key: string) => {
      values.delete(key);
    },
  });
}

beforeEach(stubStorage);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('demo pilot chat', () => {
  it('показывает чаты и сохраняет отправленное сообщение', async () => {
    const api = createDemoPilotApi();
    const chats = await api.chats();
    expect(chats.length).toBeGreaterThan(0);
    expect(chats.some((thread) => thread.patient_id === 'anna' && thread.last_message)).toBe(true);

    const sent = await api.sendMessage('anna', '  Проверим связь  ');
    expect(sent.body).toBe('Проверим связь');
    expect(sent.sender_role).toBe('doctor');

    const messages = await api.messages('anna');
    expect(messages[messages.length - 1].body).toBe('Проверим связь');
  });

  it('не принимает пустое сообщение', async () => {
    const api = createDemoPilotApi();
    await expect(api.sendMessage('anna', '   ')).rejects.toThrow(
      'Сообщение не может быть пустым',
    );
  });
});
