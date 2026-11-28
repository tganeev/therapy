import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import { useAsync } from '../lib/useAsync';
import { usePilotApi } from './usePilotApi';
import type { ChatMessage, ChatThread } from './types';

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

function formatTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function lastTime(thread: ChatThread): number {
  return thread.last_message ? Date.parse(thread.last_message.created_at) : 0;
}

export function ChatPage() {
  const api = usePilotApi();
  const navigate = useNavigate();
  const { patientId: patientParam } = useParams<{ patientId: string }>();
  const patientId = patientParam ?? null;
  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const chatsState = useAsync(() => api.chats(), [api, refreshKey]);
  const messagesState = useAsync<ChatMessage[]>(
    () => (patientId ? api.messages(patientId) : Promise.resolve<ChatMessage[]>([])),
    [api, patientId, refreshKey],
  );

  const threads = useMemo(() => {
    const rows = chatsState.data ?? [];
    const query = search.trim().toLowerCase();
    const filtered = query
      ? rows.filter(
          (thread) =>
            thread.patient_name.toLowerCase().includes(query) ||
            thread.login.toLowerCase().includes(query),
        )
      : rows;
    return [...filtered].sort((a, b) => lastTime(b) - lastTime(a));
  }, [chatsState.data, search]);

  const selected = useMemo(
    () => chatsState.data?.find((thread) => thread.patient_id === patientId) ?? null,
    [chatsState.data, patientId],
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messagesState.data, patientId]);

  async function send() {
    const body = draft.trim();
    if (!patientId || !body || sending) return;
    setSending(true);
    setSendError(null);
    try {
      await api.sendMessage(patientId, body);
      setDraft('');
      setRefreshKey((key) => key + 1);
    } catch (err) {
      setSendError(err instanceof Error ? err.message : 'Не удалось отправить сообщение');
    } finally {
      setSending(false);
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send();
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void send();
    }
  }

  return (
    <div className="pilot-chat-page">
      <div className="pilot-chat-layout">
        <aside className="pilot-chat-list">
          <div className="pilot-chat-list-head">
            <h2>Чаты</h2>
            <input
              className="pilot-chat-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Поиск пациента"
              aria-label="Поиск пациента"
            />
          </div>
          {chatsState.loading && <Loading />}
          {chatsState.error && <ErrorBox message={chatsState.error} />}
          <div className="pilot-chat-items">
            {threads.map((thread) => (
              <button
                type="button"
                key={thread.patient_id}
                className={`pilot-chat-item${thread.patient_id === patientId ? ' active' : ''}`}
                onClick={() => navigate(`/chat/${thread.patient_id}`)}
              >
                <span className="pilot-chat-avatar">{initials(thread.patient_name)}</span>
                <span className="pilot-chat-item-body">
                  <span className="pilot-chat-item-top">
                    <strong>{thread.patient_name}</strong>
                    {thread.last_message && <time>{formatTime(thread.last_message.created_at)}</time>}
                  </span>
                  <span className="pilot-chat-item-login">{thread.login}</span>
                  <span className="pilot-chat-item-preview">
                    {thread.last_message
                      ? `${thread.last_message.sender_role === 'doctor' ? 'Вы: ' : ''}${thread.last_message.body}`
                      : 'Сообщений пока нет'}
                  </span>
                </span>
              </button>
            ))}
            {!chatsState.loading && threads.length === 0 && (
              <EmptyState title="Пациенты не найдены" hint="Попробуйте изменить запрос" />
            )}
          </div>
        </aside>

        <section className="pilot-chat-thread">
          {!patientId && (
            <EmptyState title="Выберите чат" hint="Слева список всех пациентов" />
          )}
          {patientId && (
            <>
              <div className="pilot-chat-thread-head">
                <span className="pilot-chat-avatar">
                  {initials(selected?.patient_name ?? 'Пациент')}
                </span>
                <div>
                  <strong>{selected?.patient_name ?? 'Пациент'}</strong>
                  {selected?.login && <div className="pilot-chat-item-login">{selected.login}</div>}
                </div>
              </div>
              {messagesState.loading && <Loading />}
              {messagesState.error && <ErrorBox message={messagesState.error} />}
              <div className="pilot-chat-messages">
                {messagesState.data?.map((message) => (
                  <div
                    key={message.id}
                    className={`pilot-chat-message pilot-chat-message--${message.sender_role}`}
                  >
                    <div className={`pilot-bubble pilot-bubble--${message.sender_role}`}>
                      {message.body}
                    </div>
                    <time>{formatTime(message.created_at)}</time>
                  </div>
                ))}
                {!messagesState.loading &&
                  messagesState.data?.length === 0 && (
                    <EmptyState title="Сообщений пока нет" hint="Напишите первое сообщение" />
                  )}
                <div ref={bottomRef} />
              </div>
              <form className="pilot-chat-compose" onSubmit={onSubmit}>
                {sendError && <ErrorBox message={sendError} />}
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={onKeyDown}
                  placeholder="Напишите сообщение…"
                  aria-label="Сообщение"
                  rows={2}
                />
                <button type="submit" className="btn primary" disabled={sending || !draft.trim()}>
                  {sending ? 'Отправка…' : 'Отправить'}
                </button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
