// Служебный раздел «О системе»: описание прототипа и упражнений.

import { EXERCISE_CONFIGS, EXERCISE_IDS } from '../lib/exercises';

export function AboutPage() {
  return (
    <section>
      <div className="page-head">
        <h1>О системе</h1>
        <p className="page-sub">Виртуальный инструктор ЛФК · кабинет врача</p>
      </div>

      <div className="card">
        <h2>Назначение</h2>
        <p className="muted-note">
          Исследовательский прототип для дистанционного сопровождения домашних
          занятий лечебной физкультурой. Пациент выполняет упражнения в
          Android-приложении, врач видит в кабинете динамику: повторы,
          корректность техники, амплитуду движений и выполнение программы.
        </p>
        <p className="muted-note">
          Прототип не ставит диагнозов, не назначает лечение и не заменяет
          очную консультацию специалиста. Не является медицинским изделием.
        </p>
      </div>

      <div className="card">
        <h2>Упражнения</h2>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Упражнение</th>
                <th>Идентификатор</th>
                <th>Контролируемая метрика</th>
              </tr>
            </thead>
            <tbody>
              {EXERCISE_IDS.map((id) => (
                <tr key={id}>
                  <td className="cell-primary">{EXERCISE_CONFIGS[id].title}</td>
                  <td className="cell-secondary">{id}</td>
                  <td className="cell-secondary">
                    {EXERCISE_CONFIGS[id].rep_quality.correct_when.feature}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="card-note">
          Пороги, подсказки и метрики берутся из общих конфигов упражнений —
          единого источника истины для веб-кабинета и Android-клиента.
        </p>
      </div>

      <div className="card">
        <h2>Данные</h2>
        <p className="muted-note">
          В демонстрационном режиме сессии сгенерированы эталонным движком из
          golden-фикстур. Даты сдвигаются к текущей дате, поэтому демо не
          устаревает. Изменения интерфейса живут до перезагрузки страницы.
        </p>
      </div>
    </section>
  );
}