// Форма 4. Список пациентов: поиск, фильтры «требует внимания», диагноз.

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../auth/AuthContext';
import { AttentionPanel } from '../components/AttentionPanel';
import { PatientsTable } from '../components/PatientsTable';
import { EmptyState, ErrorBox, Loading } from '../components/ui';
import {
  attentionCount,
  filterPatients,
  STALE_DAYS,
  type AttentionKind,
} from '../lib/attention';
import { isoDay } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useMedicalCards } from '../lib/useMedicalCards';

export function PatientsPage() {
  const api = useApi();
  const { data, loading, error } = useAsync(() => api.patients(), [api]);

  const [query, setQuery] = useState('');
  const [kinds, setKinds] = useState<AttentionKind[]>([]);
  const [onlyAttention, setOnlyAttention] = useState(false);

  const ids = useMemo(() => (data ?? []).map((row) => row.patient.id), [data]);
  const cardsQuery = useMedicalCards(ids);

  const today = isoDay(new Date());
  const filtered = useMemo(
    () =>
      data
        ? filterPatients(data, { query, kinds, onlyAttention }, today)
        : [],
    [data, query, kinds, onlyAttention, today],
  );

  const attentionTotal = data ? attentionCount(data, today) : 0;

  function toggleKind(kind: AttentionKind) {
    setKinds((prev) =>
      prev.includes(kind) ? prev.filter((k) => k !== kind) : [...prev, kind],
    );
  }

  const hasFilter = query.trim() !== '' || kinds.length > 0 || onlyAttention;

  return (
    <section>
      <div className="page-head">
        <div className="page-head-row">
          <div>
            <h1>Пациенты</h1>
            <p className="page-sub">
              Динамика домашних тренировок: повторы, корректность и выполнение
              программы.
            </p>
          </div>
          <Link className="btn btn-primary" to="/patients/new">
            + Новый пациент
          </Link>
        </div>
      </div>

      {loading && <Loading />}
      {error && <ErrorBox message={error} />}

      {data && data.length > 0 && (
        <>
          <AttentionPanel
            rows={data}
            activeKinds={kinds}
            onlyAttention={onlyAttention}
            onToggleKind={toggleKind}
            onToggleAttention={() => setOnlyAttention((v) => !v)}
          />

          <div className="card filters-card patient-search">
            <label className="field">
              <span>Поиск по ФИО или ID</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Иванова или p-anna"
              />
            </label>
            <span className="search-result-note">
              Показано {filtered.length} из {data.length}
              {attentionTotal > 0 ? ` · требуют внимания: ${attentionTotal}` : ''}
            </span>
            {hasFilter && (
              <button
                type="button"
                className="btn btn-ghost btn-small"
                onClick={() => {
                  setQuery('');
                  setKinds([]);
                  setOnlyAttention(false);
                }}
              >
                Сбросить фильтры
              </button>
            )}
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title="Ничего не найдено"
              hint="Измените запрос или сбросьте фильтры внимания."
            />
          ) : (
            <PatientsTable rows={filtered} cards={cardsQuery.data ?? undefined} />
          )}

          <p className="card-note">
            ⚠ — нет занятий более {STALE_DAYS} дней при активной программе.
          </p>
        </>
      )}

      {data && data.length === 0 && (
        <EmptyState
          title="Пациентов пока нет"
          hint="Создайте первого пациента кнопкой «Новый пациент», затем назначьте ему программу."
        />
      )}
    </section>
  );
}
