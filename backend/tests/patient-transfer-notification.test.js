import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPatientFktpTransferNotification } from '../src/utils/patient-transfer-notification.js';

const expiresAt = new Date('2027-02-01T00:00:00.000Z');

test('notifikasi perpindahan FKTP ditujukan hanya ke Dokter FKTP sebelumnya dan berisi pesan yang jelas', () => {
  const notification = buildPatientFktpTransferNotification({
    recipientUserId: 'doctor-old',
    patient: { _id: 'patient-1', name: 'Budi Santoso' },
    expiresAt,
  });

  assert.deepEqual(notification, {
    recipientUserId: 'doctor-old',
    type: 'patient.fktp.transferred',
    title: 'Pasien berpindah FKTP',
    message: 'Dokter FKTP lain telah mengonfirmasi perpindahan FKTP pasien Budi Santoso. Penugasan pasien kini berada pada Dokter FKTP yang baru.',
    tone: 'info',
    entityType: 'patient',
    entityId: 'patient-1',
    expiresAt,
  });
});

test('notifikasi tidak dibuat jika Dokter FKTP sebelumnya atau identitas pasien tidak tersedia', () => {
  assert.equal(buildPatientFktpTransferNotification({
    recipientUserId: null,
    patient: { _id: 'patient-1', name: 'Budi Santoso' },
    expiresAt,
  }), null);

  assert.equal(buildPatientFktpTransferNotification({
    recipientUserId: 'doctor-old',
    patient: null,
    expiresAt,
  }), null);
});
