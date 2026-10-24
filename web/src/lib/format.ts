// Форматирование дат и величин (ru-RU).

const DAY_MS = 86_400_000;

export function parseDate(iso: string): Date {
  // Демо-данные без зоны; парсим как локальное время.
  return new Date(iso.includes('T') ? iso : `${iso}T00:00:00`);
}

export function formatDate(iso: string): string {
  return parseDate(iso).toLocaleDateString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  return parseDate(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** Русская плюрализация: год/года/лет, день/дня/дней и т.п. */
export function pluralRu(n: number, one: string, few: string, many: string): string {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

/** «3 дня назад», «вчера», «сегодня». */
export function daysAgoText(iso: string, now = new Date()): string {
  const days = Math.floor(
    (startOfDay(now).getTime() - startOfDay(parseDate(iso)).getTime()) / DAY_MS,
  );
  if (days <= 0) return 'сегодня';
  if (days === 1) return 'вчера';
  return `${days} ${pluralRu(days, 'день', 'дня', 'дней')} назад`;
}

export function daysBetween(isoA: string, isoB: string): number {
  return Math.round(
    (startOfDay(parseDate(isoB)).getTime() -
      startOfDay(parseDate(isoA)).getTime()) /
      DAY_MS,
  );
}

export function startOfDay(d: Date): Date {
  const copy = new Date(d);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function isoDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Локальная дата-время без зоны: `YYYY-MM-DDTHH:MM:SS`.
 * Демо-данные и бэкенд используют «наивные» локальные времена, поэтому
 * `toISOString()` (UTC) здесь применять нельзя — он сдвигает дату сессии.
 */
export function localIsoDateTime(d: Date = new Date()): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${isoDay(d)}T${hh}:${mm}:${ss}`;
}

/** Локальное время суток `HH:MM:SS` — для сравнения с планом дня. */
export function currentTimeHms(d: Date = new Date()): string {
  return localIsoDateTime(d).slice(11);
}

/** Миллисекунды → «2:14» или «1:02:30». */
export function formatDuration(ms: number): string {
  const totalSec = Math.round(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
}

/** 0.833 → «83 %»; null → «—». */
export function formatPercent(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined) return '—';
  return `${Math.round(ratio * 100)} %`;
}

export function patientAge(birthYear: number, now = new Date()): string {
  const age = now.getFullYear() - birthYear;
  return `${age} ${pluralRu(age, 'год', 'года', 'лет')}`;
}
