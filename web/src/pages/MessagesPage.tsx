// Служебный раздел «Сообщения»: в прототипе сообщений нет.

import { EmptyState } from '../components/ui';

export function MessagesPage() {
  return (
    <section>
      <div className="page-head">
        <h1>Сообщения</h1>
        <p className="page-sub">
          Канал обмена сообщениями между врачом и пациентом.
        </p>
      </div>
      <EmptyState
        title="Сообщений нет"
        hint="Раздел прототипа: переписка появится в следующей версии. Пока связь с пациентом — очная или по телефону."
      />
    </section>
  );
}