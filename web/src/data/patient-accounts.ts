// Учётные записи демо-пациентов (форма 3 — вход пациента).
// Логины — 8 строчных латинских букв, как в Школе 21.
// Пароли — только для демо-режима; боевой режим идёт через бэкенд.
//
// Реестр изменяемый: врач может создать пациента в интерфейсе и сразу
// передать ему логин/пароль — вход должен работать без перезагрузки.

export interface PatientAccount {
  patient_id: string;
  login: string;
  password: string;
}

/** Демо-пациенты: у каждого свой логин и простой пароль. */
export const PATIENT_ACCOUNTS: PatientAccount[] = [
  { patient_id: 'p-anna', login: 'annademo', password: 'patient123' },
  { patient_id: 'p-dmitry', login: 'dmitrydm', password: 'patient123' },
  { patient_id: 'p-maria', login: 'mariadem', password: 'patient123' },
  { patient_id: 'p-igor', login: 'igordemo', password: 'patient123' },
  { patient_id: 'p-elena', login: 'elenadem', password: 'patient123' },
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
 * Повторная регистрация того же логина перезаписывает пароль
 * (пациента могли «пересоздать» в демо-сессии).
 */
export function registerPatientAccount(
  patient_id: string,
  login: string,
  password: string,
): PatientAccount {
  const normalized = login.trim().toLowerCase();
  const existing = registry.find(
    (account) => account.login.toLowerCase() === normalized,
  );
  if (existing) {
    existing.patient_id = patient_id;
    existing.password = password;
    return { ...existing };
  }
  const created: PatientAccount = {
    patient_id,
    login: normalized,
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
 * Занят ли логин (демо-пациентом или созданным в сессии).
 * Нужно до создания пациента: иначе регистрация «перевесит» существующую
 * учётку на нового пациента, и демо-пациент потеряет вход.
 */
export function isPatientLoginTaken(login: string): boolean {
  const normalized = login.trim().toLowerCase();
  return registry.some(
    (account) => account.login.toLowerCase() === normalized,
  );
}

/** Подсказка для кнопки «Войти как демо-пациент». */
export const demoPatientCredentials = {
  login: PATIENT_ACCOUNTS[0].login,
  password: PATIENT_ACCOUNTS[0].password,
};

/** Ищет учётку по логину и паролю; null — если не найдено. */
export function findPatientAccount(
  login: string,
  password: string,
): PatientAccount | null {
  const normalized = login.trim().toLowerCase();
  const found =
    registry.find(
      (account) =>
        account.login.toLowerCase() === normalized &&
        account.password === password,
    ) ?? null;
  return found ? { ...found } : null;
}
