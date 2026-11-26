import { describe, expect, it } from 'vitest';
import {
  findPatientAccount,
  isPatientLoginTaken,
  listPatientAccounts,
  registerPatientAccount,
} from './patient-accounts';

describe('реестр учёток пациентов', () => {
  it('находит демо-пациента по логину', () => {
    const account = findPatientAccount('annademo', 'patient123');
    expect(account?.patient_id).toBe('p-anna');
  });

  it('не находит при неверном пароле', () => {
    expect(findPatientAccount('annademo', 'неверный')).toBeNull();
  });

  it('сообщает, что логин занят (демо или созданный)', () => {
    expect(isPatientLoginTaken('ANNADEMO')).toBe(true);
    registerPatientAccount('p-taken', 'takenlog', 'secret123');
    expect(isPatientLoginTaken('takenlog')).toBe(true);
    expect(isPatientLoginTaken('nobodyxx')).toBe(false);
  });

  it('регистрирует созданного пациента — вход работает', () => {
    registerPatientAccount('p-new', 'newlogin', 'secret123');
    const found = findPatientAccount('NEWLOGIN', 'secret123');
    expect(found?.patient_id).toBe('p-new');
    expect(found?.login).toBe('newlogin');
  });

  it('повторная регистрация того же логина обновляет пароль', () => {
    registerPatientAccount('p-new', 'newlogin', 'первый');
    registerPatientAccount('p-new', 'newlogin', 'второй');
    expect(findPatientAccount('newlogin', 'первый')).toBeNull();
    expect(findPatientAccount('newlogin', 'второй')?.patient_id).toBe('p-new');
  });

  it('listPatientAccounts отдаёт копии', () => {
    const list = listPatientAccounts();
    expect(list.length).toBeGreaterThanOrEqual(5);
    list[0].login = 'испорчено';
    expect(listPatientAccounts()[0].login).not.toBe('испорчено');
  });
});
