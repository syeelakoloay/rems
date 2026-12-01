import test from 'node:test';
import assert from 'node:assert/strict';
import { getPatientReadFilter, getPrescriptionReadFilter, getChronicBookPrescriptionReadFilter } from '../src/utils/access-scopes.js';

test('Dokter FKTP hanya menerima daftar pasien yang sedang ditugaskan kepadanya', () => {
  const userId = 'doctor-a';
  assert.deepEqual(getPatientReadFilter({ role: 'doctor', userId }), { assignedDoctorId: userId });
});

test('Apoteker dapat membaca seluruh data pasien untuk pelayanan', () => {
  assert.deepEqual(getPatientReadFilter({ role: 'pharmacy', userId: 'pharmacist-1' }), {});
});

test('Dokter FKTP dapat melihat resep pada versi penugasan aktif dan resep historis yang dibuatnya sendiri', () => {
  const filter = getPrescriptionReadFilter({
    role: 'doctor',
    userId: 'doctor-b',
    patientAssignments: [
      { _id: 'patient-a', assignmentVersion: 2 },
      { _id: 'patient-b', assignmentVersion: 0 },
    ],
  });

  assert.deepEqual(filter, {
    $or: [
      { createdBy: 'doctor-b' },
      { patientId: 'patient-a', patientAssignmentVersion: 2 },
      {
        patientId: 'patient-b',
        $or: [
          { patientAssignmentVersion: 0 },
          { patientAssignmentVersion: { $exists: false } },
        ],
      },
    ],
  });
});

test('Dokter FKTP yang lama tetap dapat membaca resep buatannya setelah pasien tidak lagi ditugaskan kepadanya', () => {
  assert.deepEqual(getPrescriptionReadFilter({
    role: 'doctor',
    userId: 'doctor-a',
    patientAssignments: [],
  }), { $or: [{ createdBy: 'doctor-a' }] });
});

test('Dokter FKTP baru tidak memperoleh resep versi penugasan sebelumnya melalui cakupan pasien aktif', () => {
  const filter = getPrescriptionReadFilter({
    role: 'doctor',
    userId: 'doctor-b',
    patientAssignments: [{ _id: 'patient-a', assignmentVersion: 2 }],
  });
  assert.deepEqual(filter, {
    $or: [
      { createdBy: 'doctor-b' },
      { patientId: 'patient-a', patientAssignmentVersion: 2 },
    ],
  });
});

test('Apoteker dapat membaca seluruh resep untuk pelayanan', () => {
  assert.deepEqual(getPrescriptionReadFilter({ role: 'pharmacy', userId: 'pharmacist-1' }), {});
});


test('modal Detail Buku Kronis tetap dapat membaca seluruh versi resep pasien yang sedang ditugaskan', () => {
  assert.deepEqual(getChronicBookPrescriptionReadFilter({
    role: 'doctor',
    patientIds: ['patient-a'],
  }), { patientId: { $in: ['patient-a'] } });
});


test('endpoint daftar resep hanya mengembalikan resep dokter sendiri dan versi aktif pasien yang ditugaskan', () => {
  assert.deepEqual(getPrescriptionReadFilter({
    role: 'doctor',
    userId: 'doctor-b',
    patientAssignments: [{ _id: 'patient-a', assignmentVersion: 3 }],
  }), {
    $or: [
      { createdBy: 'doctor-b' },
      { patientId: 'patient-a', patientAssignmentVersion: 3 },
    ],
  });
});
