import { describe, expect, it } from 'vitest';
import {
  findPatientAccount,
  isPatientEmailTaken,
  listPatientAccounts,
  registerPatientAccount,
} from './patient-accounts';

describe('реестр учёток пациентов', () => {
  it('находит демо-пациента', () => {
    const account = findPatientAccount('anna@lfk.local', 'patient123');
    expect(account?.patient_id).toBe('p-anna');
  });

  it('не находит при неверном пароле', () => {
    expect(findPatientAccount('anna@lfk.local', 'неверный')).toBeNull();
  });

  it('сообщает, что e-mail занят (демо или созданный)', () => {
    expect(isPatientEmailTaken('ANNA@lfk.local')).toBe(true);
    registerPatientAccount('p-taken', 'taken@example.com', 'secret123');
    expect(isPatientEmailTaken('taken@example.com')).toBe(true);
    expect(isPatientEmailTaken('nobody@example.com')).toBe(false);
  });

  it('регистрирует созданного пациента — вход работает', () => {
    registerPatientAccount('p-new', 'new@example.com', 'secret123');
    const found = findPatientAccount('NEW@example.com', 'secret123');
    expect(found?.patient_id).toBe('p-new');
    expect(found?.email).toBe('new@example.com');
  });

  it('повторная регистрация того же e-mail обновляет пароль', () => {
    registerPatientAccount('p-new', 'new@example.com', 'первый');
    registerPatientAccount('p-new', 'new@example.com', 'второй');
    expect(findPatientAccount('new@example.com', 'первый')).toBeNull();
    expect(findPatientAccount('new@example.com', 'второй')?.patient_id).toBe(
      'p-new',
    );
  });

  it('listPatientAccounts отдаёт копии', () => {
    const list = listPatientAccounts();
    expect(list.length).toBeGreaterThanOrEqual(5);
    list[0].email = 'испорчено@example.com';
    expect(listPatientAccounts()[0].email).not.toBe('испорчено@example.com');
  });
});
