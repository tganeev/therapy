// Форма 8. История болезни: медицинская карта пациента.

import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import type { MedicalCard } from '../api/types';
import { PageTabs } from '../components/PageTabs';
import { ErrorBox, Loading } from '../components/ui';
import {
  handLabel,
  normalizeMedicalCard,
  sexLabel,
  validateMedicalCard,
} from '../lib/medical';
import { formatDate, patientAge } from '../lib/format';
import { useAsync } from '../lib/useAsync';

/** Число из поля ввода: пусто → null. */
function toNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Глубокая копия карты: цели — массив объектов, его нельзя шарить. */
function cloneCard(card: MedicalCard): MedicalCard {
  return { ...card, goals: card.goals.map((goal) => ({ ...goal })) };
}

export function MedicalCardPage() {
  const { id = '' } = useParams();
  const api = useApi();
  const patientQuery = useAsync(() => api.patient(id), [api, id]);
  const cardQuery = useAsync(() => api.medicalCard(id), [api, id]);

  const [draft, setDraft] = useState<MedicalCard | null>(null);
  // Последняя сохранённая версия: «Отмена» должна возвращать к ней, а не к
  // данным первого запроса (иначе сохранённые правки визуально терялись).
  const [baseline, setBaseline] = useState<MedicalCard | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!cardQuery.data) return;
    const copy = cloneCard(cardQuery.data);
    setDraft(copy);
    setBaseline(copy);
  }, [cardQuery.data]);

  if (patientQuery.loading || cardQuery.loading) return <Loading />;
  if (patientQuery.error) return <ErrorBox message={patientQuery.error} />;
  if (cardQuery.error) return <ErrorBox message={cardQuery.error} />;
  if (!patientQuery.data || !draft) return null;

  const patient = patientQuery.data.patient;
  const card = draft;

  function patch(update: Partial<MedicalCard>) {
    setDraft((prev) => (prev ? { ...prev, ...update } : prev));
    setError(null);
  }

  function patchGoal(goalId: string, update: { text?: string; done?: boolean }) {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            goals: prev.goals.map((goal) =>
              goal.id === goalId ? { ...goal, ...update } : goal,
            ),
          }
        : prev,
    );
  }

  function addGoal() {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            goals: [
              ...prev.goals,
              { id: `goal-${Date.now()}`, text: '', done: false },
            ],
          }
        : prev,
    );
  }

  function removeGoal(goalId: string) {
    setDraft((prev) =>
      prev ? { ...prev, goals: prev.goals.filter((g) => g.id !== goalId) } : prev,
    );
  }

  async function save() {
    if (!draft) return;
    const problem = validateMedicalCard(draft);
    if (problem) {
      setError(problem);
      return;
    }
    setSaving(true);
    try {
      const normalized = normalizeMedicalCard(draft);
      const saved = cloneCard(await api.updateMedicalCard(id, normalized));
      setDraft(saved);
      setBaseline(saved);
      setEditing(false);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить карту');
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    if (baseline) setDraft(cloneCard(baseline));
    setEditing(false);
    setError(null);
  }

  return (
    <section>
      <Link className="back-link" to="/patients">
        ← Пациенты
      </Link>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>{patient.full_name}</h1>
            <p className="page-sub">История болезни</p>
          </div>
          {!editing && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setEditing(true)}
            >
              Редактировать
            </button>
          )}
        </div>
      </div>
      <PageTabs patientId={id} active="history" />

      {error && <ErrorBox message={error} />}

      <div className="card">
        <h2>Основная информация</h2>
        <div className="medical-grid">
          <label className="field">
            <span>Дата рождения</span>
            <input
              type="text"
              readOnly
              value={
                patient.birth_year
                  ? `${patient.birth_year} (${patientAge(patient.birth_year)})`
                  : '—'
              }
            />
          </label>
          <label className="field">
            <span>Пол</span>
            {editing ? (
              <select
                value={card.sex ?? ''}
                onChange={(e) =>
                  patch({
                    sex: (e.target.value || null) as MedicalCard['sex'],
                  })
                }
              >
                <option value="">—</option>
                <option value="female">женский</option>
                <option value="male">мужской</option>
              </select>
            ) : (
              <input type="text" readOnly value={sexLabel(card.sex)} />
            )}
          </label>
          <label className="field">
            <span>Рост, см</span>
            {editing ? (
              <input
                type="number"
                value={card.height_cm ?? ''}
                onChange={(e) => patch({ height_cm: toNumber(e.target.value) })}
                placeholder="168"
              />
            ) : (
              <input type="text" readOnly value={card.height_cm ?? '—'} />
            )}
          </label>
          <label className="field">
            <span>Вес, кг</span>
            {editing ? (
              <input
                type="number"
                value={card.weight_kg ?? ''}
                onChange={(e) => patch({ weight_kg: toNumber(e.target.value) })}
                placeholder="62"
              />
            ) : (
              <input type="text" readOnly value={card.weight_kg ?? '—'} />
            )}
          </label>
          <label className="field">
            <span>Доминирующая рука</span>
            {editing ? (
              <select
                value={card.dominant_hand ?? ''}
                onChange={(e) =>
                  patch({
                    dominant_hand: (e.target.value ||
                      null) as MedicalCard['dominant_hand'],
                  })
                }
              >
                <option value="">—</option>
                <option value="right">правая</option>
                <option value="left">левая</option>
              </select>
            ) : (
              <input type="text" readOnly value={handLabel(card.dominant_hand)} />
            )}
          </label>
        </div>
      </div>

      <div className="card">
        <h2>Диагноз</h2>
        {editing ? (
          <>
            <label className="field">
              <span>Диагноз</span>
              <textarea
                value={card.diagnosis}
                onChange={(e) => patch({ diagnosis: e.target.value })}
                placeholder="Посттравматический артроз правого коленного сустава, I стадия."
              />
            </label>
            <div className="medical-grid">
              <label className="field">
                <span>МКБ-10</span>
                <input
                  type="text"
                  value={card.icd10}
                  onChange={(e) => patch({ icd10: e.target.value })}
                  placeholder="M17.1"
                />
              </label>
              <label className="field">
                <span>Дата установления</span>
                <input
                  type="date"
                  value={card.diagnosis_date ?? ''}
                  onChange={(e) =>
                    patch({ diagnosis_date: e.target.value || null })
                  }
                />
              </label>
            </div>
          </>
        ) : (
          <>
            <p className="muted-note">
              {card.diagnosis || 'Диагноз не заполнен.'}
            </p>
            {(card.icd10 || card.diagnosis_date) && (
              <p className="cell-secondary">
                {card.icd10 ? `МКБ-10: ${card.icd10}` : ''}
                {card.icd10 && card.diagnosis_date ? ' · ' : ''}
                {card.diagnosis_date
                  ? `установлен ${formatDate(card.diagnosis_date)}`
                  : ''}
              </p>
            )}
          </>
        )}
      </div>

      <div className="card">
        <h2>Жалобы при поступлении</h2>
        {editing ? (
          <label className="field">
            <span>Жалобы</span>
            <textarea
              value={card.complaints}
              onChange={(e) => patch({ complaints: e.target.value })}
              placeholder="Боль в колене при нагрузке, ограничение сгибания."
            />
          </label>
        ) : (
          <p className="muted-note">{card.complaints || 'Не заполнено.'}</p>
        )}
      </div>

      <div className="card">
        <h2>Анамнез</h2>
        {editing ? (
          <label className="field">
            <span>Анамнез</span>
            <textarea
              value={card.anamnesis}
              onChange={(e) => patch({ anamnesis: e.target.value })}
              placeholder="Травма, операции, сопутствующие заболевания."
            />
          </label>
        ) : (
          <p className="muted-note">{card.anamnesis || 'Не заполнено.'}</p>
        )}
      </div>

      <div className="card">
        <h2>Цели реабилитации</h2>
        {editing ? (
          <>
            <ul className="goal-list">
              {card.goals.map((goal) => (
                <li key={goal.id} className="goal-row">
                  <input
                    type="checkbox"
                    checked={goal.done}
                    onChange={(e) => patchGoal(goal.id, { done: e.target.checked })}
                    aria-label="Цель достигнута"
                  />
                  <input
                    type="text"
                    value={goal.text}
                    onChange={(e) => patchGoal(goal.id, { text: e.target.value })}
                    placeholder="Например: полное сгибание колена"
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-small"
                    onClick={() => removeGoal(goal.id)}
                    aria-label="Удалить цель"
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="btn btn-ghost btn-small"
              onClick={addGoal}
            >
              + Добавить цель
            </button>
          </>
        ) : card.goals.length === 0 ? (
          <p className="muted-note">Цели не заданы.</p>
        ) : (
          <ul className="info-list">
            {card.goals.map((goal) => (
              <li key={goal.id}>
                {goal.done ? '☑' : '☐'} {goal.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="card">
        <h2>Противопоказания и ограничения</h2>
        {editing ? (
          <label className="field">
            <span>Ограничения</span>
            <textarea
              value={card.restrictions}
              onChange={(e) => patch({ restrictions: e.target.value })}
              placeholder="Осевая нагрузка ограничена до 20 кг."
            />
          </label>
        ) : (
          <p className="muted-note">{card.restrictions || 'Не заполнено.'}</p>
        )}
      </div>

      {editing && (
        <div className="actions-row">
          <button
            type="button"
            className="btn btn-primary"
            onClick={save}
            disabled={saving}
          >
            {saving ? 'Сохраняем…' : 'Сохранить'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={cancel}>
            Отмена
          </button>
        </div>
      )}
    </section>
  );
}