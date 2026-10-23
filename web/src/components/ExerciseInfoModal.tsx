// Модальное окно «Описание упражнения» (форма 14).
// Данные — data/exercise-details.ts; триггеры: форма 7 (колонка «Описание»),
// формы 12 и 13 («Техника выполнения»).

import { useEffect } from 'react';
import type { ExerciseId } from '../api/types';
import { EXERCISE_DETAILS } from '../data/exercise-details';
import { exerciseTitle } from '../lib/exercises';

export function ExerciseInfoModal({
  exerciseId,
  onClose,
}: {
  exerciseId: ExerciseId;
  onClose: () => void;
}) {
  const details = EXERCISE_DETAILS[exerciseId];

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="exercise-modal-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="exercise-modal-title">
            Описание упражнения: {exerciseTitle(exerciseId)}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-small"
            onClick={onClose}
            aria-label="Закрыть"
          >
            ✕
          </button>
        </div>

        <div className="modal-body">
          <section className="card">
            <h2>Видео-инструкция</h2>
            <div className="video-stub">
              <span className="video-play" aria-hidden="true">
                ▶
              </span>
              <span className="video-caption">видео {details.video_duration}</span>
            </div>
          </section>

          <section className="card">
            <h2>Техника выполнения</h2>
            <ol className="info-list info-list--ordered">
              {details.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>

          <section className="card">
            <h2>Рекомендации</h2>
            <ul className="info-list">
              {details.recommendations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section className="card">
            <h2>Противопоказания</h2>
            <ul className="info-list info-list--bad">
              {details.contraindications.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>

          <section className="card">
            <h2>Частые ошибки</h2>
            <ul className="info-list info-list--warn">
              {details.common_mistakes.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Закрыть
          </button>
        </div>
      </div>
    </div>
  );
}