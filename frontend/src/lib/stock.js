import { EXPIRY_ALERT_DAYS, STOCK_ALERT_THRESHOLD } from '../data/constants.js';
import { formatDate } from './date.js';

/** Menentukan tone kartu stok berdasarkan jumlah dan batas minimum yang berlaku. */
export const getStockCardTone = (item) => {
  const quantity = Number(item?.qty ?? 0);
  const minimum = Number(item?.minStock ?? STOCK_ALERT_THRESHOLD);
  if (quantity <= 0) return 'danger';
  if (quantity <= minimum) return 'warning';
  return 'success';
};

/** Mengambil tanggal kedaluwarsa terdekat dari batch berisi stok, dengan fallback ke tanggal master obat. */
export const getNearestExpiryLabel = (item) => {
  const batches = Array.isArray(item?.batches) ? item.batches : [];
  const candidates = batches
    .filter((batch) => Number(batch?.qty ?? batch?.quantity ?? 0) > 0 && batch?.expiryDate)
    .map((batch) => String(batch.expiryDate).slice(0, 10))
    .filter((value) => /^\d{4}-\d{2}-\d{2}$/.test(value));

  if (!candidates.length && item?.expiryDate) {
    const fallback = String(item.expiryDate).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(fallback)) candidates.push(fallback);
  }

  if (!candidates.length) return '-';
  const nearestExpiry = candidates.sort((a, b) => a.localeCompare(b))[0];
  return formatDate(nearestExpiry);
};

/** Menormalisasi nama obat untuk pencarian toleran variasi spasi, aksen, dan tanda baca. */
export const normalizeMedicationSearchText = (value) => String(value ?? '')
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLocaleLowerCase('id-ID')
  .replace(/[^a-z0-9]/g, '');

/** Menghitung kemiripan dua nama obat menggunakan jarak Levenshtein yang dinormalisasi. */
export const medicationNameSimilarity = (left, right) => {
  const a = normalizeMedicationSearchText(left);
  const b = normalizeMedicationSearchText(right);
  if (!a || !b) return 0;
  if (a === b) return 1;

  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const above = previous[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      previous[j] = Math.min(previous[j] + 1, previous[j - 1] + 1, diagonal + cost);
      diagonal = above;
    }
  }

  return 1 - previous[b.length] / Math.max(a.length, b.length);
};

/** Mendeteksi kemungkinan salah ketik tanpa menyamakan obat yang memiliki kekuatan berbeda. */
export const isSimilarMedicationName = (query, candidate, threshold = 0.82) => {
  const normalizedQuery = normalizeMedicationSearchText(query);
  const normalizedCandidate = normalizeMedicationSearchText(candidate);
  if (!normalizedQuery || !normalizedCandidate) return false;
  if (normalizedQuery === normalizedCandidate) return true;
  if (Math.min(normalizedQuery.length, normalizedCandidate.length) < 6) return false;

  const getStrength = (value) => {
    const match = String(value ?? '').toLocaleLowerCase('id-ID').replace(',', '.')
      .match(/(\d+(?:\.\d+)?)\s*(mcg|µg|μg|mg|ml|iu|g|%)/i);
    return match ? `${Number(match[1])}${match[2].replace('μ', 'µ')}` : null;
  };
  const queryStrength = getStrength(query);
  const candidateStrength = getStrength(candidate);
  if (queryStrength && candidateStrength && queryStrength !== candidateStrength) return false;
  return medicationNameSimilarity(query, candidate) >= threshold;
};


/**
 * Mengubah tanggal kedaluwarsa menjadi tanggal kalender lokal agar perhitungan sisa hari tidak bergeser karena parsing UTC.
 */
const parseStockExpiryDate = (value) => {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : new Date(value.getFullYear(), value.getMonth(), value.getDate());
  }
  const text = String(value).trim();
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
  const parsed = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
};

/**
 * Menyusun baris peringatan stok per obat. Data batch dipakai agar tanggal kedaluwarsa dan sisa stok yang ditampilkan berasal dari batch yang benar.
 */
export const getStockDashboardRows = (
  stockSource,
  filter = 'low',
  referenceDate = new Date(),
) => {
  const stockItems = Array.isArray(stockSource)
    ? stockSource
    : Object.values(stockSource || {});
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);
  const isExpiryFilter = filter === 'expiry';

  return stockItems.map((item) => {
    const totalQty = Number(item?.qty ?? 0) || 0;
    const batches = (Array.isArray(item?.batches) ? item.batches : [])
      .filter((batch) => Number(batch?.qty ?? batch?.quantity ?? 0) > 0)
      .map((batch) => {
        const expiryDate = parseStockExpiryDate(batch?.expiryDate);
        if (!expiryDate) return null;
        const daysLeft = Math.ceil((expiryDate.getTime() - today.getTime()) / 86400000);
        return {
          batchNumber: batch?.batchNumber || '-',
          expiryDate: String(batch?.expiryDate || '').slice(0, 10),
          batchQty: Number(batch?.qty ?? batch?.quantity ?? 0) || 0,
          daysLeft,
          expiryTime: expiryDate.getTime(),
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.expiryTime - b.expiryTime);

    const fallbackExpiry = parseStockExpiryDate(item?.expiryDate);
    const nearestBatch = batches[0] || (fallbackExpiry && totalQty > 0 ? {
      batchNumber: '-',
      expiryDate: String(item.expiryDate).slice(0, 10),
      batchQty: totalQty,
      daysLeft: Math.ceil((fallbackExpiry.getTime() - today.getTime()) / 86400000),
      expiryTime: fallbackExpiry.getTime(),
    } : null);

    let selectedBatch = nearestBatch;
    if (isExpiryFilter) {
      selectedBatch = batches.find((batch) => batch.daysLeft >= 0 && batch.daysLeft <= EXPIRY_ALERT_DAYS)
        || (!batches.length && nearestBatch?.daysLeft >= 0 && nearestBatch?.daysLeft <= EXPIRY_ALERT_DAYS ? nearestBatch : null);
      if (!selectedBatch) return null;
    } else if (totalQty > STOCK_ALERT_THRESHOLD) {
      return null;
    }

    const daysLeft = selectedBatch?.daysLeft;
    const monthsLeft = Number.isFinite(daysLeft)
      ? Number(Math.max(0.1, daysLeft / 30).toFixed(1))
      : 0;

    return {
      id: String(item?._id || item?.id || item?.name || ''),
      label: item?.name || 'Tanpa Nama',
      name: item?.name || 'Tanpa Nama',
      qty: totalQty,
      value: isExpiryFilter ? monthsLeft : totalQty,
      unit: item?.unit || '',
      manufacturer: item?.distributor || item?.manufacturer || item?.pabrik || '-',
      administrationRoute: item?.administrationRoute || '-',
      stockQty: totalQty,
      batchQty: selectedBatch?.batchQty ?? totalQty,
      minStock: Number.isFinite(Number(item?.minStock)) ? Number(item.minStock) : STOCK_ALERT_THRESHOLD,
      batchNumber: selectedBatch?.batchNumber || '-',
      expiryDate: selectedBatch?.expiryDate || '',
      daysLeft: Number.isFinite(daysLeft) ? daysLeft : null,
      status: isExpiryFilter
        ? (daysLeft < 0 ? 'Kedaluwarsa' : 'Hampir Kedaluwarsa')
        : (totalQty <= 0 ? 'Habis' : 'Hampir Habis'),
    };
  })
    .filter(Boolean)
    .sort((a, b) => a.value - b.value || a.label.localeCompare(b.label, 'id', { sensitivity: 'base' }));
};

/** Memformat tanggal kedaluwarsa dari data batch untuk tooltip dan tabel dashboard. */
export const formatStockExpiryDate = (value) => {
  if (!value) return '-';
  const date = parseStockExpiryDate(value);
  if (!date) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Makassar',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
};
