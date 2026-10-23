// Дополнительные данные пациентов, которых нет в demo.json (он генерируется
// tools/gen_demo_data.py и будет перезаписан). Здесь — медицинская карта
// (форма 8) и служебные поля для списка/обзора. Ключ — id пациента из demo.json;
// для пациентов, созданных в демо-сессии, карта заполняется значениями по умолчанию.

import type { MedicalCard } from '../api/types';

/** Значения медкарты по умолчанию (пациент создан в сессии, данных нет). */
export function emptyMedicalCard(patientId: string): MedicalCard {
  return {
    patient_id: patientId,
    sex: null,
    height_cm: null,
    weight_kg: null,
    dominant_hand: null,
    diagnosis: '',
    icd10: '',
    diagnosis_date: null,
    complaints: '',
    anamnesis: '',
    goals: [],
    restrictions: '',
  };
}

/** Предзаполненные медкарты демо-пациентов. */
export const MEDICAL_CARDS: Record<string, MedicalCard> = {
  'p-anna': {
    patient_id: 'p-anna',
    sex: 'female',
    height_cm: 168,
    weight_kg: 62,
    dominant_hand: 'right',
    diagnosis:
      'Посттравматический артроз правого коленного сустава, I стадия. Состояние после артроскопии (15.08.2026).',
    icd10: 'M17.1',
    diagnosis_date: '2026-09-01',
    complaints:
      'Боль в правом колене при нагрузке, ограничение сгибания до 90°, отёк по вечерам.',
    anamnesis:
      'Травма (разрыв мениска) — июнь 2026. Артроскопия, резекция мениска — 15.08.2026. Хронических заболеваний нет. Аллергий нет.',
    goals: [
      { id: 'g-anna-1', text: 'Полное сгибание колена (до 135°)', done: true },
      { id: 'g-anna-2', text: 'Возврат к бытовой активности без боли', done: true },
      { id: 'g-anna-3', text: 'Возврат к спорту (бег)', done: false },
    ],
    restrictions:
      'Осевая нагрузка на правую ногу — ограничена до 20 кг в первые 4 недели.',
  },
  'p-dmitry': {
    patient_id: 'p-dmitry',
    sex: 'male',
    height_cm: 181,
    weight_kg: 84,
    dominant_hand: 'right',
    diagnosis:
      'Адгезивный капсулит правого плечевого сустава, стадия размораживания.',
    icd10: 'M75.0',
    diagnosis_date: '2026-08-28',
    complaints:
      'Ограничение активного отведения правой руки до 85°, ноющая боль в покое.',
    anamnesis:
      'Постепенное ограничение подвижности с мая 2026. Консервативное лечение, курс НПВС. Сопутствующих заболеваний нет.',
    goals: [
      { id: 'g-dm-1', text: 'Активное отведение плеча до 120°', done: true },
      { id: 'g-dm-2', text: 'Выполнение бытовых действий без боли', done: false },
    ],
    restrictions: 'Не поднимать руку выше 120° в первые 2 недели программы.',
  },
  'p-maria': {
    patient_id: 'p-maria',
    sex: 'female',
    height_cm: 162,
    weight_kg: 74,
    dominant_hand: 'right',
    diagnosis: 'Гонартроз обеих коленных суставов, II стадия.',
    icd10: 'M17.0',
    diagnosis_date: '2026-08-20',
    complaints:
      'Стартовая боль в коленях, снижение переносимости бытовой нагрузки, эпизоды отёка.',
    anamnesis:
      'Избыточная масса тела, гиподинамия. Артроскопий не было. Аллергия на новокаин.',
    goals: [
      { id: 'g-mr-1', text: 'Безболезненный присед до параллели', done: true },
      { id: 'g-mr-2', text: 'Снижение массы тела на 5 кг', done: false },
      { id: 'g-mr-3', text: 'Возврат к прогулкам 40 минут', done: false },
    ],
    restrictions:
      'Исключить осевую нагрузку более 1,5 массы тела. Не приседать ниже параллели.',
  },
  'p-igor': {
    patient_id: 'p-igor',
    sex: 'male',
    height_cm: 178,
    weight_kg: 71,
    dominant_hand: 'left',
    diagnosis:
      'Последствия травмы ПКС правого колена и тендинопатия плеча, поддерживающая фаза.',
    icd10: 'M67.8',
    diagnosis_date: '2026-09-05',
    complaints:
      'Нестабильность в правом колене при беге, дискомфорт в плече при отведении.',
    anamnesis:
      'Разрыв ПКС правого колена — апрель 2026, консервативное лечение. Спорт: любительский футбол.',
    goals: [
      { id: 'g-ig-1', text: 'Симметричная амплитуда коленей', done: true },
      { id: 'g-ig-2', text: 'Отведение плеча без наклона корпуса', done: false },
    ],
    restrictions: 'Бег и прыжки — только после стабильности в тесте на присед.',
  },
  'p-elena': {
    patient_id: 'p-elena',
    sex: 'female',
    height_cm: 170,
    weight_kg: 59,
    dominant_hand: 'right',
    diagnosis: 'Пояснично-крестцовый болевой синдром, ремиссия.',
    icd10: 'M54.5',
    diagnosis_date: '2026-09-22',
    complaints: 'Эпизодическая тянущая боль в пояснице после длительного сидения.',
    anamnesis: 'Без операций. Сидячая работа. Аллергий нет.',
    goals: [
      { id: 'g-el-1', text: 'Освоить технику приседа', done: false },
      { id: 'g-el-2', text: 'Двигательная пауза 2 раза в день', done: false },
    ],
    restrictions: 'Не выполнять упражнения при острой боли в пояснице.',
  },
};

/** Медкарта для пациента: предзаполненная или пустая. */
export function seedMedicalCard(patientId: string): MedicalCard {
  const found = MEDICAL_CARDS[patientId];
  return found
    ? { ...found, goals: found.goals.map((g) => ({ ...g })) }
    : emptyMedicalCard(patientId);
}