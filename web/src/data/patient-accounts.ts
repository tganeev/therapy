// Учётные записи демо-пациентов (форма 3 — вход пациента).
// Пароли — только для демо-режима; боевой режим идёт через бэкенд.
//
// Реестр изменяемый: врач может создать пациента в интерфейсе и сразу
// передать ему e-mail/пароль — вход должен работать без перезагрузки.

export interface PatientAccount {
  patient_id: string;
  email: string;
  password: string;
}

/** Демо-пациенты: у каждого свой e-mail и простой пароль. */
export const PATIENT_ACCOUNTS: PatientAccount[] = [
  { patient_id: 'p-anna', email: 'anna@lfk.local', password: 'patient123' },
  { patient_id: 'p-dmitry', email: 'dmitry@lfk.local', password: 'patient123' },
  { patient_id: 'p-maria', email: 'maria@lfk.local', password: 'patient123' },
  { patient_id: 'p-igor', email: 'igor@lfk.local', password: 'patient123' },
  { patient_id: 'p-elena', email: 'elena@lfk.local', password: 'patient123' },
];

/**
 * Рабочий реестр: в демо-режиме пополняется при создании пациента врачом.
 * Живёт в памяти вкладки — как и остальные демо-изменения.
 */
const registry: PatientAccount[] = PATIENT_ACCOUNTS.map((account) => ({
  ...account,
}));

/**
 * Регистрирует учётку созданного пациента.
 * Повторная регистрация того же e-mail перезаписывает пароль
 * (пациента могли «пересоздать» в демо-сессии).
 */
export function registerPatientAccount(
  patient_id: string,
  email: string,
  password: string,
): PatientAccount {
  const normalized = email.trim().toLowerCase();
  const existing = registry.find(
    (account) => account.email.toLowerCase() === normalized,
  );
  if (existing) {
    existing.patient_id = patient_id;
    existing.password = password;
    return { ...existing };
  }
  const created: PatientAccount = {
    patient_id,
    email: normalized,
    password,
  };
  registry.push(created);
  return { ...created };
}

/** Все известные учётки (демо + созданные в сессии). */
export function listPatientAccounts(): PatientAccount[] {
  return registry.map((account) => ({ ...account }));
}

/**
 * Занят ли e-mail (демо-пациентом или созданным в сессии).
 * Нужно до создания пациента: иначе регистрация «перевесит» существующую
 * учётку на нового пациента, и демо-пациент потеряет вход.
 */
export function isPatientEmailTaken(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return registry.some(
    (account) => account.email.toLowerCase() === normalized,
  );
}

/** Подсказка для кнопки «Войти как демо-пациент». */
export const demoPatientCredentials = {
  email: PATIENT_ACCOUNTS[0].email,
  password: PATIENT_ACCOUNTS[0].password,
};

/** Ищет учётку по e-mail и паролю; null — если не найдено. */
export function findPatientAccount(
  email: string,
  password: string,
): PatientAccount | null {
  const normalized = email.trim().toLowerCase();
  const found =
    registry.find(
      (account) =>
        account.email.toLowerCase() === normalized &&
        account.password === password,
    ) ?? null;
  return found ? { ...found } : null;
}
