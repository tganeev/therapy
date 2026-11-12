/** Форматирует секунды в «55 сек» / «12 мин 30 сек». */
export function formatDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds)) {
    return '—';
  }
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} сек`;
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return rest === 0 ? `${minutes} мин` : `${minutes} мин ${rest} сек`;
}

/** Локализованная дата из YYYY-MM-DD без сдвига часового пояса. */
export function formatRuDate(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  if (!year || !month || !day) return iso;
  return `${day}.${month}.${year}`;
}
