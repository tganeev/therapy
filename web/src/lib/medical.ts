// Медкарта: значения по умолчанию, валидация, подписи.
// Чистые функции — легко покрыть тестами.

import type { MedicalCard, Wellbeing } from '../api/types';
import { emptyMedicalCard } from '../data/patients-extra';

/** Ограничения физиологических значений. */
export const MEDICAL_LIMITS = {
  heightMin: 50,
  heightMax: 250,
  weightMin: 20,
  weightMax: 300,
  yearMin: 1900,
  icd10Pattern: /^[A-Z]\d{2}(\.\d{1,2})?$/,
};

/** Подписи вариантов самочувствия (форма 10). */
export const WELLBEING_LABELS: Record<Wellbeing, string> = {
  great: 'Отлично, без боли',
  mild: 'Лёгкий дискомфорт',
  moderate: 'Умеренная боль',
  severe: 'Сильная боль',
};

/** Тональность самочувствия для чипа. */
export function wellbeingTone(wellbeing: Wellbeing): 'good' | 'warn' | 'bad' {
  if (wellbeing === 'great') return 'good';
  if (wellbeing === 'severe') return 'bad';
  return 'warn';
}

/** Подпись пола. */
export function sexLabel(sex: MedicalCard['sex']): string {
  if (sex === 'female') return 'женский';
  if (sex === 'male') return 'мужской';
  return '—';
}

/** Подпись доминирующей руки. */
export function handLabel(hand: MedicalCard['dominant_hand']): string {
  if (hand === 'right') return 'правая';
  if (hand === 'left') return 'левая';
  return '—';
}

/**
 * Проверка медкарты: возвращает текст ошибки или null.
 * Пустые необязательные поля допустимы.
 */
export function validateMedicalCard(card: MedicalCard): string | null {
  if (card.height_cm !== null) {
    if (
      !Number.isFinite(card.height_cm) ||
      card.height_cm < MEDICAL_LIMITS.heightMin ||
      card.height_cm > MEDICAL_LIMITS.heightMax
    ) {
      return `Рост — от ${MEDICAL_LIMITS.heightMin} до ${MEDICAL_LIMITS.heightMax} см`;
    }
  }
  if (card.weight_kg !== null) {
    if (
      !Number.isFinite(card.weight_kg) ||
      card.weight_kg < MEDICAL_LIMITS.weightMin ||
      card.weight_kg > MEDICAL_LIMITS.weightMax
    ) {
      return `Вес — от ${MEDICAL_LIMITS.weightMin} до ${MEDICAL_LIMITS.weightMax} кг`;
    }
  }
  if (card.icd10.trim() && !MEDICAL_LIMITS.icd10Pattern.test(card.icd10.trim())) {
    return 'МКБ-10: формат вида M17.1';
  }
  if (card.goals.some((goal) => !goal.text.trim())) {
    return 'Заполните текст цели или удалите пустую';
  }
  return null;
}

/** Нормализует карту перед сохранением: обрезает строки, чистит цели. */
export function normalizeMedicalCard(card: MedicalCard): MedicalCard {
  return {
    ...card,
    diagnosis: card.diagnosis.trim(),
    icd10: card.icd10.trim().toUpperCase(),
    complaints: card.complaints.trim(),
    anamnesis: card.anamnesis.trim(),
    restrictions: card.restrictions.trim(),
    goals: card.goals
      .map((goal) => ({ ...goal, text: goal.text.trim() }))
      .filter((goal) => goal.text.length > 0),
  };
}

/** Слияние медкарты с патчем (для updateMedicalCard). */
export function mergeMedicalCard(
  base: MedicalCard,
  patch: Partial<MedicalCard>,
): MedicalCard {
  return {
    ...base,
    ...patch,
    patient_id: base.patient_id,
    goals: patch.goals ? patch.goals.map((goal) => ({ ...goal })) : base.goals,
  };
}

export { emptyMedicalCard };