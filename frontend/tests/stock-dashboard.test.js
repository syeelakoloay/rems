import test from 'node:test';
import assert from 'node:assert/strict';
import { formatStockExpiryDate, getStockDashboardRows } from '../src/lib/stock.js';

const referenceDate = new Date('2026-11-30T12:00:00+08:00');

const sampleStock = {
  medA: {
    _id: 'medA',
    name: 'Amlodipine 5 mg',
    distributor: 'Pabrik A',
    administrationRoute: 'Oral (PO)',
    unit: 'tablet',
    qty: 35,
    minStock: 40,
    batches: [
      { batchNumber: 'B-001', expiryDate: '2026-12-15', qty: 20 },
      { batchNumber: 'B-002', expiryDate: '2027-05-01', qty: 15 },
    ],
  },
  medB: {
    _id: 'medB',
    name: 'Metformin 500 mg',
    distributor: 'Pabrik B',
    unit: 'tablet',
    qty: 80,
    batches: [{ batchNumber: 'B-003', expiryDate: '2026-12-10', qty: 80 }],
  },
  medC: {
    _id: 'medC',
    name: 'Captopril 25 mg',
    unit: 'tablet',
    qty: 0,
    batches: [{ batchNumber: 'B-004', expiryDate: '2026-12-05', qty: 0 }],
  },
};

test('filter Hampir Kedaluwarsa memakai batch aktif dan skala bulan serta menyertakan sisa stok', () => {
  const rows = getStockDashboardRows(sampleStock, 'expiry', referenceDate);
  assert.equal(rows.length, 2);
  const metformin = rows.find((item) => item.label === 'Metformin 500 mg');
  assert.equal(metformin.value, 0.3);
  assert.equal(metformin.stockQty, 80);
  assert.equal(metformin.daysLeft, 10);
  assert.equal(metformin.batchNumber, 'B-003');
});

test('filter Hampir Habis menyertakan tanggal kedaluwarsa batch terdekat', () => {
  const rows = getStockDashboardRows(sampleStock, 'low', referenceDate);
  assert.equal(rows.length, 2);
  const amlodipine = rows.find((item) => item.label === 'Amlodipine 5 mg');
  assert.equal(amlodipine.stockQty, 35);
  assert.equal(amlodipine.expiryDate, '2026-12-15');
  assert.equal(amlodipine.batchNumber, 'B-001');
});

test('tanggal kedaluwarsa dapat diformat sebagai tanggal kalender WITA', () => {
  assert.equal(formatStockExpiryDate('2026-12-15'), '15 Desember 2026');
});

test('filter Hampir Kedaluwarsa tidak memasukkan batch yang sudah kedaluwarsa', () => {
  const rows = getStockDashboardRows({
    expired: {
      _id: 'expired',
      name: 'Obat Kedaluwarsa',
      qty: 5,
      batches: [{ batchNumber: 'B-EXPIRED', expiryDate: '2026-11-20', qty: 5 }],
    },
  }, 'expiry', referenceDate);
  assert.equal(rows.length, 0);
});
