// Аккордеон для карточек упражнений (формы 9, 10, 12).

import { useState, type ReactNode } from 'react';

export function Accordion({
  header,
  children,
  defaultOpen = false,
  meta,
}: {
  /** Заголовок в одну строку: название + сводка. */
  header: ReactNode;
  /** Содержимое (таблица повторов, события техники). */
  children: ReactNode;
  defaultOpen?: boolean;
  /** Правый блок заголовка (длительность, корректность). */
  meta?: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`accordion${open ? ' accordion--open' : ''}`}>
      <button
        type="button"
        className="accordion-head"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
      >
        <span className="accordion-caret" aria-hidden="true">
          {open ? '▼' : '▶'}
        </span>
        <span className="accordion-title">{header}</span>
        {meta && <span className="accordion-meta">{meta}</span>}
      </button>
      {open && <div className="accordion-body">{children}</div>}
    </div>
  );
}