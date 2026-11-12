import { describe, expect, it } from 'vitest';
import { formatDuration, formatRuDate } from './duration';

describe('formatDuration', () => {
  it('меньше минуты — секунды', () => {
    expect(formatDuration(55)).toBe('55 сек');
    expect(formatDuration(0)).toBe('0 сек');
  });

  it('минуты и секунды', () => {
    expect(formatDuration(750)).toBe('12 мин 30 сек');
    expect(formatDuration(60)).toBe('1 мин');
    expect(formatDuration(125)).toBe('2 мин 5 сек');
  });

  it('пустое значение', () => {
    expect(formatDuration(null)).toBe('—');
    expect(formatDuration(undefined)).toBe('—');
  });
});

describe('formatRuDate', () => {
  it('переставляет части без timezone', () => {
    expect(formatRuDate('2026-11-12')).toBe('12.11.2026');
  });
});
