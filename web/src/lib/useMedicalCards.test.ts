import { describe, expect, it } from 'vitest';
import { shortDiagnosis } from './useMedicalCards';

describe('shortDiagnosis', () => {
  it('короткий диагноз возвращается как есть', () => {
    expect(shortDiagnosis('Гонартроз')).toBe('Гонартроз');
  });

  it('пустая строка → пустая строка', () => {
    expect(shortDiagnosis('')).toBe('');
    expect(shortDiagnosis('   ')).toBe('');
  });

  it('строка ровно по лимиту не обрезается', () => {
    const exact = 'а'.repeat(40);
    expect(shortDiagnosis(exact, 40)).toBe(exact);
    expect(shortDiagnosis(exact, 40)).not.toContain('…');
  });

  it('длинный диагноз обрезается с многоточием', () => {
    const long =
      'Посттравматический артроз правого коленного сустава, I стадия. Состояние после артроскопии.';
    const result = shortDiagnosis(long, 40);
    expect(result.endsWith('…')).toBe(true);
    expect(result.length).toBeLessThanOrEqual(41);
  });

  it('обрезает по границе слова: последнее слово не рвётся', () => {
    const text = 'Восстановление после операции на плечевом суставе';
    const result = shortDiagnosis(text, 30);
    const body = result.replace(/…$/, '');

    // Слово перед многоточием должно быть целым: следующий символ в
    // исходной строке — пробел или конец строки.
    const nextChar = text.charAt(body.length);
    expect(nextChar === ' ' || nextChar === '').toBe(true);
  });

  it('уважает пользовательский лимит', () => {
    const text = 'Очень длинный диагноз для проверки лимита';
    expect(shortDiagnosis(text, 10).length).toBeLessThanOrEqual(11);
  });

  it('не оставляет висящих пробелов перед многоточием', () => {
    const text = 'Гонартроз обеих коленных суставов, вторая стадия';
    const result = shortDiagnosis(text, 35);
    expect(result).not.toMatch(/\s…$/);
  });
});
