// Учётные записи демо-пациентов (форма 3 — вход пациента).
// Пароли — только для демо-режима; боевой режим идёт через бэкенд.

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
  return (
    PATIENT_ACCOUNTS.find(
      (account) =>
        account.email.toLowerCase() === normalized && account.password === password,
    ) ?? null
  );
}