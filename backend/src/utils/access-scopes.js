/** Menentukan cakupan data pasien dan resep berdasarkan peran pengguna. */
export function getPatientReadFilter({ role, userId }) {
  return role === 'doctor' ? { assignedDoctorId: userId } : {};
}

/**
 * Menentukan daftar resep yang dapat dibaca Dokter FKTP berdasarkan versi penugasan pasien.
 * Resep buatan dokter tetap tersedia sebagai riwayat setelah pasien berpindah FKTP, sedangkan dokter baru hanya menerima resep dari versi penugasan aktif.
 */
export function getPrescriptionReadFilter({ role, userId, patientAssignments = [] }) {
  if (role !== 'doctor') return {};

  const currentAssignmentClauses = patientAssignments
    .filter((patient) => patient?._id || patient?.id)
    .map((patient) => {
      const patientId = String(patient._id || patient.id);
      const assignmentVersion = Number.isInteger(patient.assignmentVersion)
        ? patient.assignmentVersion
        : 0;

      return assignmentVersion === 0
        ? {
            patientId,
            $or: [
              { patientAssignmentVersion: 0 },
              { patientAssignmentVersion: { $exists: false } },
            ],
          }
        : { patientId, patientAssignmentVersion: assignmentVersion };
    });

  const clauses = [
    ...(userId ? [{ createdBy: userId }] : []),
    ...currentAssignmentClauses,
  ];

  return clauses.length ? { $or: clauses } : { _id: { $exists: false } };
}


/**
 * Menentukan cakupan riwayat resep pasien yang hanya dibutuhkan di modal Detail Buku Kronis Dokter FKTP.
 * Riwayat lintas versi penugasan tetap tersedia untuk pasien yang sedang ditangani, tanpa masuk ke daftar Riwayat Resep.
 */
export function getChronicBookPrescriptionReadFilter({ role, patientIds = [] }) {
  if (role !== 'doctor') return {};
  return { patientId: { $in: patientIds } };
}

