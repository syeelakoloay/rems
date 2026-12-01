/** Menampilkan riwayat transaksi batch dengan konfigurasi tampilan Admin atau Apoteker. */
import { useEffect, useMemo, useState } from 'react';

import { Badge } from '../ui/Badge';
import { CompactPagination } from '../ui/CompactPagination';
import { TablePagination } from '../ui/TablePagination';
import { usePaginatedItems } from '../ui/usePaginatedItems';
import { DateFilterBar } from '../prescription/DateFilterBar';
import {
  formatDate as formatCalendarDate,
  formatDateTime as formatDateTimeWita,
  matchesDateFilter,
} from '../../lib/date';

const ADMIN_FILTER_OPTIONS = [
  { value: 'new', label: 'Terbaru' },
  { value: 'old', label: 'Terlama' },
  { value: 'today', label: 'Hari Ini' },
  { value: 'custom', label: 'Waktu/Tanggal' },
];

const PHARMACY_FILTER_OPTIONS = [
  { value: 'all', label: 'Semua' },
  ...ADMIN_FILTER_OPTIONS,
];

const getTransactionTypeLabel = (item) => {
  const rawType = item?.type || item?.action || '-';
  const reference = String(item?.reference || '').trim().toLocaleLowerCase('id-ID');
  const isStockOut = rawType === 'out' || rawType === 'Keluar';

  if (rawType === 'in' || rawType === 'Masuk') return 'Masuk';
  if (!isStockOut) return rawType;
  if (item?.presId) return 'Keluar — Ditebus di Resep';
  if (reference.includes('kedaluwarsa') || reference.includes('expired')) return 'Keluar — Kedaluwarsa';
  if (reference.includes('rusak')) return 'Keluar — Rusak';
  if (
    reference.includes('kesalahan input')
    || reference.includes('data_entry_error')
    || reference.includes('penyesuaian stok')
  ) return 'Keluar — Kesalahan Input Data';
  return 'Keluar';
};

const formatBatchExpiry = (value) => {
  if (!value || Number.isNaN(new Date(value).getTime())) return '-';
  return formatCalendarDate(value);
};

/** Menampilkan riwayat transaksi satu batch. */
export function TransactionHistoryModal({ stock, batch, history, variant = 'pharmacy' }) {
  const isAdmin = variant === 'admin';
  const initialDateFilter = isAdmin ? 'new' : 'all';
  const [filter, setFilter] = useState(initialDateFilter);
  const [customDate, setCustomDate] = useState({ start: '', end: '' });

  const filteredHistory = useMemo(() => {
    const rows = (history || []).filter((item) => matchesDateFilter(
      item?.time || item?.createdAt || item?.date,
      ['today', 'custom'].includes(filter) ? filter : 'all',
      customDate,
    ));

    return rows.sort((a, b) => {
      const aTime = new Date(a?.time || a?.createdAt || a?.date || 0).getTime();
      const bTime = new Date(b?.time || b?.createdAt || b?.date || 0).getTime();
      return filter === 'old' ? aTime - bTime : bTime - aTime;
    });
  }, [history, filter, customDate]);

  const { currentPage, setCurrentPage, totalPages, paginatedItems } = usePaginatedItems(filteredHistory);

  // Tampilan Apoteker mereset halaman ketika batch yang dipilih berubah.
  useEffect(() => {
    if (!isAdmin) setCurrentPage(1);
  }, [batch, isAdmin, setCurrentPage]);

  return (
    <div className="stack">
      <div className={`result-card${isAdmin ? '' : ' detail'}`}>
        <div className="result-meta">
          <span>Nomor Batch: <strong>{batch?.batchNumber || '-'}</strong></span>
          <span>Tanggal Kedaluwarsa: {formatBatchExpiry(batch?.expiryDate)}</span>
          <span>Stok: {batch?.qty ?? 0} {stock?.unit || ''}</span>
        </div>
      </div>

      <DateFilterBar
        value={filter}
        onChange={(nextValue) => {
          setFilter(nextValue);
          if (nextValue !== 'custom') setCustomDate({ start: '', end: '' });
        }}
        dateLabel="Waktu/Tanggal"
        customDate={customDate}
        onCustomDateChange={setCustomDate}
        options={isAdmin ? ADMIN_FILTER_OPTIONS : PHARMACY_FILTER_OPTIONS}
        customValue="custom"
        fallbackValue={initialDateFilter}
      />

      <div className={isAdmin
        ? 'table-shell transaction admin-stock-history-table-shell'
        : 'table-shell batch-table-shell history pharmacy-stock-history-table-shell'}
      >
        <table className={isAdmin ? 'data-table admin-stock-history-table' : 'data-table'}>
          <thead>
            <tr>
              <th style={isAdmin ? { width: '24%' } : undefined}>ID Transaksi</th>
              <th style={isAdmin ? { width: '25%' } : undefined}>Waktu/Tanggal</th>
              <th style={isAdmin ? { width: '15%' } : undefined}>Jenis</th>
              <th style={isAdmin ? { width: '16%' } : undefined}>Jumlah</th>
              <th style={isAdmin ? { width: '20%' } : undefined}>Petugas</th>
            </tr>
          </thead>
          <tbody>
            {filteredHistory.length ? (
              paginatedItems.map((item, index) => {
                const transactionId = item?.transactionId || item?.id || '-';
                const time = item?.time || item?.createdAt || item?.date || null;
                const typeLabel = getTransactionTypeLabel(item);
                const quantity = item?.qty ?? item?.quantity ?? 0;
                const officer = item?.officer || item?.by || '-';

                return (
                  <tr key={transactionId !== '-' ? transactionId : index}>
                    <td style={isAdmin ? { overflowWrap: 'anywhere', wordBreak: 'break-word' } : undefined}>
                      {transactionId}
                    </td>
                    <td style={isAdmin ? { whiteSpace: 'normal', overflowWrap: 'anywhere' } : undefined}>
                      {time ? formatDateTimeWita(time) : '-'}
                    </td>
                    <td><Badge tone={typeLabel === 'Masuk' ? 'green' : 'yellow'}>{typeLabel}</Badge></td>
                    <td>{quantity} {stock?.unit || ''}</td>
                    <td style={isAdmin ? { overflowWrap: 'anywhere', wordBreak: 'break-word' } : undefined}>
                      {officer}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan="5">
                  <div className="empty-table">
                    {isAdmin && !history?.length
                      ? 'Belum ada transaksi untuk batch ini.'
                      : 'Tidak ada transaksi pada tanggal yang dipilih.'}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {isAdmin ? (
        <TablePagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
      ) : totalPages > 1 ? (
        <div className="activity-pagination">
          <button
            type="button"
            className="pagination-btn"
            onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
            disabled={currentPage === 1}
          >Sebelumnya</button>
          <CompactPagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
          <button
            type="button"
            className="pagination-btn"
            onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
            disabled={currentPage === totalPages}
          >Berikutnya</button>
        </div>
      ) : null}
    </div>
  );
}
