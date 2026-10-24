// Отзыв пациента о занятии (формы 10 и 12).
// Вынесен из WorkoutDetailsPage, чтобы использовать и в кабинете врача,
// и в интерфейсе пациента — раньше в PatientWorkoutPage была ссылка на
// несуществующий роут /feedback.

import { useState } from 'react';
import type { CabinetApi, PatientFeedback, Wellbeing } from '../api/types';
import { WELLBEING_LABELS } from '../lib/medical';
import { ErrorBox } from './ui';

const WELLBEING_ORDER: Wellbeing[] = ['great', 'mild', 'moderate', 'severe'];

export function FeedbackForm({
  sessionId,
  initial,
  onSaved,
  api,
  readOnlyHint,
}: {
  sessionId: string;
  initial: PatientFeedback | null;
  onSaved: (saved: PatientFeedback) => void;
  api: CabinetApi;
  /** Текст подсказки, если отзыв ещё не заполнен. */
  readOnlyHint?: string;
}) {
  const [wellbeing, setWellbeing] = useState<Wellbeing>(
    initial?.wellbeing ?? 'great',
  );
  const [comment, setComment] = useState(initial?.comment ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<PatientFeedback | null>(initial);

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const result = await api.saveFeedback(sessionId, {
        wellbeing,
        comment,
        created_at: saved?.created_at ?? null,
      });
      setSaved(result);
      onSaved(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Не удалось сохранить отзыв',
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="card">
      <h2>Отзыв пациента</h2>
      <p className="card-note">
        {saved
          ? `Заполнен ${saved.created_at ?? ''}. Можно исправить.`
          : (readOnlyHint ?? 'Отзыв о занятии пока не заполнен.')}
      </p>
      {error && <ErrorBox message={error} />}
      <p className="muted-note">Как вы себя чувствуете после тренировки?</p>
      <div className="feedback-options">
        {WELLBEING_ORDER.map((option) => (
          <label key={option} className="feedback-option">
            <input
              type="radio"
              name={`wellbeing-${sessionId}`}
              value={option}
              checked={wellbeing === option}
              onChange={() => setWellbeing(option)}
            />
            {WELLBEING_LABELS[option]}
          </label>
        ))}
      </div>
      <label className="field">
        <span>Комментарий</span>
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Например: небольшая боль в колене на последних повторах"
        />
      </label>
      <div className="actions-row">
        <button
          type="button"
          className="btn btn-primary"
          onClick={save}
          disabled={saving}
        >
          {saving ? 'Сохраняем…' : saved ? 'Обновить отзыв' : 'Сохранить отзыв'}
        </button>
      </div>
    </div>
  );
}
