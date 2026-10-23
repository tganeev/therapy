import { describe, expect, it } from 'vitest';
import type { MedicalCard } from '../api/types';
import {
  handLabel,
  mergeMedicalCard,
  normalizeMedicalCard,
  sexLabel,
  validateMedicalCard,
  wellbeingTone,
  WELLBEING_LABELS,
} from './medical';
import { emptyMedicalCard, seedMedicalCard } from '../data/patients-extra';

function card(overrides: Partial<MedicalCard> = {}): MedicalCard {
  return { ...emptyMedicalCard('p1'), ...overrides };
}

describe('seedMedicalCard', () => {
  it('отдаёт заполненную карту для демо-пациента', () => {
    const anna = seedMedicalCard('p-anna');
    expect(anna.icd10).toBe('M17.1');
    expect(anna.goals.length).toBeGreaterThan(0);
  });

  it('для неизвестного пациента — пустая карта', () => {
    const empty = seedMedicalCard('unknown');
    expect(empty.diagnosis).toBe('');
    expect(empty.goals).toEqual([]);
  });

  it('копии независимы', () => {
    const a = seedMedicalCard('p-anna');
    a.goals[0].text = 'изменено';
    expect(seedMedicalCard('p-anna').goals[0].text).not.toBe('изменено');
  });
});

describe('validateMedicalCard', () => {
  it('пропускает пустую карту', () => {
    expect(validateMedicalCard(card())).toBeNull();
  });

  it('проверяет рост и вес', () => {
    expect(validateMedicalCard(card({ height_cm: 10 }))).toContain('Рост');
    expect(validateMedicalCard(card({ height_cm: 300 }))).toContain('Рост');
    expect(validateMedicalCard(card({ weight_kg: 5 }))).toContain('Вес');
    expect(validateMedicalCard(card({ weight_kg: 500 }))).toContain('Вес');
    expect(validateMedicalCard(card({ height_cm: 168, weight_kg: 62 }))).toBeNull();
  });

  it('проверяет формат МКБ-10', () => {
    expect(validateMedicalCard(card({ icd10: 'M17.1' }))).toBeNull();
    expect(validateMedicalCard(card({ icd10: 'M54' }))).toBeNull();
    expect(validateMedicalCard(card({ icd10: 'M171' }))).toContain('МКБ-10');
    expect(validateMedicalCard(card({ icd10: 'неверно' }))).toContain('МКБ-10');
  });

  it('не допускает пустые цели', () => {
    expect(
      validateMedicalCard(
        card({ goals: [{ id: 'g1', text: '  ', done: false }] }),
      ),
    ).toContain('цели');
  });
});

describe('normalizeMedicalCard', () => {
  it('обрезает строки, поднимает регистр МКБ-10, чистит цели', () => {
    const normalized = normalizeMedicalCard(
      card({
        diagnosis: '  Артроз  ',
        icd10: ' m17.1 ',
        goals: [
          { id: 'g1', text: '  Цель 1 ', done: true },
          { id: 'g2', text: '   ', done: false },
        ],
      }),
    );
    expect(normalized.diagnosis).toBe('Артроз');
    expect(normalized.icd10).toBe('M17.1');
    expect(normalized.goals).toEqual([{ id: 'g1', text: 'Цель 1', done: true }]);
  });
});

describe('mergeMedicalCard', () => {
  it('патч перекрывает поля, patient_id сохраняется', () => {
    const merged = mergeMedicalCard(card(), {
      patient_id: 'другой',
      height_cm: 170,
      goals: [{ id: 'g', text: 'цель', done: false }],
    });
    expect(merged.patient_id).toBe('p1');
    expect(merged.height_cm).toBe(170);
    expect(merged.goals).toHaveLength(1);
  });
});

describe('подписи', () => {
  it('пол и рука', () => {
    expect(sexLabel('female')).toBe('женский');
    expect(sexLabel(null)).toBe('—');
    expect(handLabel('left')).toBe('левая');
    expect(handLabel(null)).toBe('—');
  });

  it('самочувствие и тональность', () => {
    expect(WELLBEING_LABELS.great).toContain('Отлично');
    expect(wellbeingTone('great')).toBe('good');
    expect(wellbeingTone('mild')).toBe('warn');
    expect(wellbeingTone('severe')).toBe('bad');
  });
});
