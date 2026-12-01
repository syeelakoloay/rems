/**
 * Membentuk dokumen notifikasi untuk Dokter FKTP lama ketika penugasan pasien berhasil berpindah.
 */
export function buildPatientFktpTransferNotification({ recipientUserId, patient, expiresAt }) {
  if (!recipientUserId || !patient?._id || !expiresAt) return null;

  const patientName = String(patient.name || '').trim() || 'Pasien';

  return {
    recipientUserId,
    type: 'patient.fktp.transferred',
    title: 'Pasien berpindah FKTP',
    message: `Dokter FKTP lain telah mengonfirmasi perpindahan FKTP pasien ${patientName}. Penugasan pasien kini berada pada Dokter FKTP yang baru.`,
    tone: 'info',
    entityType: 'patient',
    entityId: patient._id,
    expiresAt,
  };
}
