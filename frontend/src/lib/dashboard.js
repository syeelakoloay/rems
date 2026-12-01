/**
 * Menyediakan perhitungan seri grafik dashboard yang dipakai lintas peran.
 */
import { getPrescriptionRedemptionTime } from './prescriptions.js';

/** Mengelompokkan resep yang telah ditebus menurut periode grafik. */
export function createRedeemedPrescriptionSeries(items, period, referenceDate = new Date()) {
  const now = new Date(referenceDate);
  const redeemedItems = (Array.isArray(items) ? items : [])
    .filter((item) => item?.status === 'picked')
    .map((item) => {
      const redeemedAt = getPrescriptionRedemptionTime(item);
      if (!redeemedAt) return null;
      const date = new Date(redeemedAt);
      return Number.isNaN(date.getTime()) ? null : { redeemedDate: date };
    })
    .filter(Boolean);

  if (period === 'day') {
    const endDate = new Date(now);
    endDate.setHours(0, 0, 0, 0);
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - 6);
    const counts = new Map();

    redeemedItems.forEach(({ redeemedDate }) => {
      const date = new Date(redeemedDate);
      date.setHours(0, 0, 0, 0);
      if (date < startDate || date > endDate) return;
      const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
      counts.set(key, (counts.get(key) || 0) + 1);
    });

    return Array.from({ length: 7 }, (_, index) => {
      const date = new Date(startDate);
      date.setDate(startDate.getDate() + index);
      const key = [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
      return {
        label: date.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' }),
        value: counts.get(key) || 0,
      };
    });
  }

  if (period === 'week') {
    const weekCount = 8;
    const latestWeekEnd = new Date(now);
    latestWeekEnd.setHours(23, 59, 59, 999);
    return Array.from({ length: weekCount }, (_, index) => {
      const weekEnd = new Date(latestWeekEnd);
      weekEnd.setDate(latestWeekEnd.getDate() - ((weekCount - index - 1) * 7));
      const weekStart = new Date(weekEnd);
      weekStart.setHours(0, 0, 0, 0);
      weekStart.setDate(weekStart.getDate() - 6);
      const value = redeemedItems.reduce((total, item) => (
        item.redeemedDate >= weekStart && item.redeemedDate <= weekEnd ? total + 1 : total
      ), 0);
      return { label: weekEnd.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' }), value };
    });
  }

  if (period === 'month') {
    const currentYear = now.getFullYear();
    const counts = Array(12).fill(0);
    redeemedItems.forEach(({ redeemedDate }) => {
      if (redeemedDate.getFullYear() === currentYear) counts[redeemedDate.getMonth()] += 1;
    });
    return counts.map((value, monthIndex) => ({
      label: new Date(currentYear, monthIndex, 1).toLocaleDateString('id-ID', { month: 'long' }),
      value,
    }));
  }

  if (period === 'year') {
    const currentYear = now.getFullYear();
    const numberOfYears = 5;
    const startYear = currentYear - (numberOfYears - 1);
    const counts = new Map();
    redeemedItems.forEach(({ redeemedDate }) => {
      const year = redeemedDate.getFullYear();
      if (year >= startYear && year <= currentYear) counts.set(year, (counts.get(year) || 0) + 1);
    });
    return Array.from({ length: numberOfYears }, (_, index) => {
      const year = startYear + index;
      return { label: String(year), value: counts.get(year) || 0 };
    });
  }

  return [];
}
