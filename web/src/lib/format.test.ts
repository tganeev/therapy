import { describe, expect, it } from 'vitest';
import {
  currentTimeHms,
  daysAgoText,
  formatDuration,
  formatPercent,
  localIsoDateTime,
  patientAge,
  pluralRu,
} from './format';

describe('pluralRu / patientAge', () => {
  it('год/года/лет', () => {
    expect(patientAge(1992, new Date('2026-09-24'))).toBe('34 года');
    expect(patientAge(1985, new Date('2026-09-24'))).toBe('41 год');
    expect(patientAge(1978, new Date('2026-09-24'))).toBe('48 лет');
    expect(pluralRu(11, 'год', 'года', 'лет')).toBe('лет');
    expect(pluralRu(21, 'год', 'года', 'лет')).toBe('год');
  });
});

describe('localIsoDateTime / currentTimeHms', () => {
  it('отдают локальные дату и время без UTC-сдвига', () => {
    const local = new Date(2026, 9, 24, 19, 5, 7);
    expect(localIsoDateTime(local)).toBe('2026-10-24T19:05:07');
    expect(currentTimeHms(local)).toBe('19:05:07');
  });
});

describe('daysAgoText', () => {
  const now = new Date('2026-09-24T12:00:00');
  it('склоняет дни', () => {
    expect(daysAgoText('2026-09-24T08:00:00', now)).toBe('сегодня');
    expect(daysAgoText('2026-09-23T22:00:00', now)).toBe('вчера');
    expect(daysAgoText('2026-09-21T08:00:00', now)).toBe('3 дня назад');
    expect(daysAgoText('2026-09-11T08:00:00', now)).toBe('13 дней назад');
  });
});

describe('formatDuration / formatPercent', () => {
  it('мм:сс и ч:мм:сс', () => {
    expect(formatDuration(32_000)).toBe('0:32');
    expect(formatDuration(95_500)).toBe('1:36');
    expect(formatDuration(3_723_000)).toBe('1:02:03');
  });

  it('проценты', () => {
    expect(formatPercent(0.833)).toBe('83 %');
    expect(formatPercent(null)).toBe('—');
    expect(formatPercent(1)).toBe('100 %');
  });
});
