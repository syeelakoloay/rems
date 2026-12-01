/** Mengelola detail obat, batch, riwayat, dan pengeluaran stok pada panel stok. */
import { useMemo, useRef, useState } from 'react';
import { Camera, Eye, Package2, PackageMinus, Plus } from 'lucide-react';

import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { DateFilterBar } from '../prescription/DateFilterBar';
import { Field, SearchableSelect, TextInput } from '../ui/Field';
import { Modal } from '../ui/Modal';
import { TablePagination } from '../ui/TablePagination';
import { usePaginatedItems } from '../ui/usePaginatedItems';
import { STOCK_ALERT_THRESHOLD } from '../../data/constants';
import { formatDate as formatCalendarDate, matchesDateFilter } from '../../lib/date';

/**
 * Merender komponen obat gambar editor dan menghubungkan data serta callback yang diterima dengan tampilan dan interaksi bagiannya.
 */
function MedicationImageEditor({ image, name, onSelectImageFile }) {
  const inputRef = useRef(null);
  const [isHovering, setIsHovering] = useState(false);
    /**
   * Membuka pemilih berkas untuk mengganti gambar obat dan meneruskan berkas yang dipilih ke validasi form.
   */
  const chooseFile = (file) => {
    if (file) onSelectImageFile?.(file);
  };

  return (
    <div
      className={`detail-medication-image ${onSelectImageFile ? 'medication-image-editable' : ''}`}
      aria-label={`Gambar obat ${name}`}
      onMouseEnter={() => setIsHovering(true)}
      onMouseLeave={() => setIsHovering(false)}
      onClick={() => onSelectImageFile && inputRef.current?.click()}
      onKeyDown={(event) => {
        if (onSelectImageFile && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          inputRef.current?.click();
        }
      }}
      role={onSelectImageFile ? 'button' : undefined}
      tabIndex={onSelectImageFile ? 0 : undefined}
    >
      {image ? (
        <img src={image} alt={`Gambar ${name}`} />
      ) : (
        <div className="detail-medication-image-placeholder">
          <Package2 size={42} aria-hidden="true" />
          <span>Gambar obat belum tersedia</span>
        </div>
      )}
      {onSelectImageFile ? (
        <>
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="account-edit-hidden-file-input"
            aria-label="Pilih gambar obat baru"
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => {
              chooseFile(event.target.files?.[0] || null);
              event.target.value = '';
            }}
          />
          <div className={`medication-image-edit-overlay ${isHovering ? 'is-visible' : ''}`} aria-hidden="true">
            <Camera size={24} />
            <span>Ganti Foto</span>
          </div>
        </>
      ) : null}
    </div>
  );
}

/*
 * =====================================================
 * DETAIL OBAT
 * =====================================================
 */

/**
 * Merender komponen obat detail dan menghubungkan data serta callback yang diterima dengan tampilan dan interaksi bagiannya.
 */
export function MedicationDetail({
  stockName,
  data,
  batches,
  onAddStock,
  onDeleteStock,
  onDeleteBatch,
  onWithdrawBatch,
  notify,
  onViewHistory,
  onSelectImageFile,
  onClose,
  isPastExpiryDate,
}) {
  const stock =
    data.stock?.[
      stockName
    ];
  const [withdrawBatch, setWithdrawBatch] = useState(null);
  const [withdrawReason, setWithdrawReason] = useState('damaged');
  const [withdrawQuantity, setWithdrawQuantity] = useState('');
  const [isWithdrawing, setIsWithdrawing] = useState(false);

    /**
   * Menetapkan batch yang akan ditarik dan membuka form agar jumlah serta alasan penarikan diperiksa sebelum stok berubah.
   */
  const openWithdrawBatch = (batch) => {
    setWithdrawBatch(batch);
    setWithdrawReason('damaged');
    setWithdrawQuantity('');
  };

  /**
   * Menjalankan tindakan withdraw batch setelah keputusan atau konfirmasi yang diperlukan diterima.
   */
  const confirmWithdrawBatch = async () => {
    if (!withdrawBatch || isWithdrawing) return;
    const maxQuantity = Number(withdrawBatch.qty ?? withdrawBatch.quantity ?? 0);
    const quantity = withdrawReason === 'expired' ? maxQuantity : Number(withdrawQuantity);
    if (withdrawReason !== 'expired' && (!Number.isInteger(quantity) || quantity < 1 || quantity > maxQuantity)) {
      notify?.(`Jumlah pengeluaran harus antara 1 dan ${maxQuantity}.`, 'warning');
      return;
    }
    setIsWithdrawing(true);
    try {
      const result = await onWithdrawBatch?.(stockName, withdrawBatch, { reason: withdrawReason, quantity });
      if (result?.ok) {
        notify?.(
          withdrawReason === 'data_entry_error'
            ? `Jumlah stok batch ${withdrawBatch.batchNumber || '-'} berhasil dikoreksi.`
            : `Stok batch ${withdrawBatch.batchNumber || '-'} berhasil dikeluarkan dari stok layak pakai.`,
          'success',
        );
        setWithdrawBatch(null);
      } else {
        notify?.(result?.message || 'Stok batch gagal dikeluarkan.', 'warning');
      }
    } finally {
      setIsWithdrawing(false);
    }
  };

  /*
   * =====================================================
   * STATE PENCARIAN + FILTER BATCH
   * =====================================================
   */

  const [
    batchSearch,
    setBatchSearch,
  ] = useState('');

  const [
    batchSort,
    setBatchSort,
  ] = useState('expiry-near');

  const [batchDateFilter, setBatchDateFilter] = useState({ start: '', end: '' });


  /*
   * =====================================================
   * FILTER + SORT BATCH
   * =====================================================
   */

  const filteredBatches =
    useMemo(() => {
      const keyword =
        batchSearch
          .trim()
          .toLowerCase();

      const result =
        (batches || [])
          .filter(
            (batch) =>
              String(
                batch.batchNumber ||
                  ''
              )
                .toLowerCase()
                .includes(
                  keyword
                )
          )
          .filter((batch) => batchSort !== 'date' || matchesDateFilter(batch?.expiryDate, 'custom', batchDateFilter))
          .sort(
            (a, b) => {
              const batchA =
                String(
                  a.batchNumber ||
                    ''
                );

              const batchB =
                String(
                  b.batchNumber ||
                    ''
                );

              const expiryA =
                a.expiryDate
                  ? new Date(
                      a.expiryDate
                    ).getTime()
                  : Infinity;

              const expiryB =
                b.expiryDate
                  ? new Date(
                      b.expiryDate
                    ).getTime()
                  : Infinity;

              const addedA =
                new Date(
                  a.receivedAt ||
                    a.createdAt ||
                    0
                ).getTime();

              const addedB =
                new Date(
                  b.receivedAt ||
                    b.createdAt ||
                    0
                ).getTime();

              switch (
                batchSort
              ) {
                case 'az':
                  return batchA.localeCompare(
                    batchB,
                    'id',
                    {
                      sensitivity:
                        'base',
                    }
                  );

                case 'za':
                  return batchB.localeCompare(
                    batchA,
                    'id',
                    {
                      sensitivity:
                        'base',
                    }
                  );

                case 'date':
                case 'expiry-near':
                  return (
                    expiryA -
                    expiryB
                  );

                case 'expiry-far':
                  return (
                    expiryB -
                    expiryA
                  );

                case 'new':
                  return (
                    addedB -
                    addedA
                  );

                case 'old':
                  return (
                    addedA -
                    addedB
                  );

                default:
                  return 0;
              }
            }
          );

      return result;
    }, [
      batches,
      batchSearch,
      batchSort,
      batchDateFilter,
    ]);

  const { currentPage: batchPage, setCurrentPage: setBatchPage, totalPages: batchTotalPages, paginatedItems: paginatedBatches } = usePaginatedItems(filteredBatches);

  return (
    <div className="stack">

      <div className="document-split-layout stock-detail-layout">
        <MedicationImageEditor
          image={stock?.image}
          name={stock?.name || stockName || 'obat'}
          onSelectImageFile={onSelectImageFile}
        />

        <div className="document-info-pane stock-detail-info-pane">
          <div className="preview-grid stock-detail-info-grid">
            <div className="preview-item">
              <span>Nama Obat</span>
              <strong>{stock?.name || stockName || '-'}</strong>
            </div>
            <div className="preview-item">
              <span>ID</span>
              <strong>{stock?.id || '-'}</strong>
            </div>
            <div className="preview-item">
              <span>Pabrik</span>
              <strong>{stock?.distributor || stock?.manufacturer || stock?.pabrik || '-'}</strong>
            </div>
            <div className="preview-item">
              <span>Rute Pemberian</span>
              <strong>{stock?.administrationRoute || '-'}</strong>
            </div>
            <div className="preview-item">
              <span>Stok</span>
              <strong className="stock-quantity-value prescription-status-value">
                {stock?.qty ?? 0} {stock?.unit || ''}
                {Number(stock?.qty ?? 0) <= Number(stock?.minStock ?? STOCK_ALERT_THRESHOLD) * 1.25 ? (
                  <Badge tone="warning">
                    {Number(stock?.qty ?? 0) < Number(stock?.minStock ?? STOCK_ALERT_THRESHOLD)
                      ? 'Di bawah batas minimum'
                      : Number(stock?.qty ?? 0) <= Number(stock?.minStock ?? STOCK_ALERT_THRESHOLD)
                        ? 'Mencapai batas minimum'
                        : 'Hampir habis'}
                  </Badge>
                ) : null}
              </strong>
            </div>
            <div className="preview-item">
              <span>Batas Minimum Stok</span>
              <strong>{Number(stock?.minStock ?? STOCK_ALERT_THRESHOLD)} {stock?.unit || ''}</strong>
            </div>
          </div>

          <div className="preview-actions stock-detail-actions">
            <Button
              type="button"
              variant="danger"
              title="Hapus obat dari daftar stok aktif beserta seluruh batch"
              onClick={async () => {
                const result = await onDeleteStock?.(stockName);
                if (result?.ok) onClose?.();
              }}
            >
              Hapus Obat
            </Button>
            <Button type="button" onClick={onAddStock}>
              <Plus size={16} />
              Tambah Batch
            </Button>
          </div>
        </div>
      </div>

      {/* =================================================
          PENCARIAN + FILTER
      ================================================= */}
<div className="edit-account-form-card">

      <div className="search-row">

        <Field label="Pencarian">
          <TextInput
            value={
              batchSearch
            }
            onChange={(e) =>
              setBatchSearch(
                e.target.value
              )
            }
            placeholder="Cari nomor batch"
          debounceMs={400}
/>
        </Field>


<DateFilterBar
          className="date-filter-inline"
          controlClassName="control control-compact"
          value={batchSort}
          customValue="date"
          fallbackValue="expiry-near"
          options={[
            { value: 'expiry-near', label: 'Kedaluwarsa Terdekat' },
            { value: 'expiry-far', label: 'Kedaluwarsa Terjauh' },
            { value: 'new', label: 'Terakhir Ditambahkan' },
            { value: 'old', label: 'Pertama Ditambahkan' },
            { value: 'date', label: 'Tanggal Kedaluwarsa' },
          ]}
          onChange={(nextValue) => {
            setBatchSort(nextValue);
            if (nextValue !== 'date') setBatchDateFilter({ start: '', end: '' });
          }}
          customDate={batchDateFilter}
          onCustomDateChange={setBatchDateFilter}
        />

      </div>
    </div>


{/* TABEL BATCH */}
<div className="table-shell batch-table-shell pharmacy-batch-detail-table-shell">

  <table className="data-table">

    <thead>
      <tr>
        <th>
          Nomor Batch
        </th>

        <th>
          Tanggal Kedaluwarsa
        </th>

        <th>
          Stok
        </th>

        <th>
          Aksi
        </th>
      </tr>
    </thead>

    <tbody>
      {filteredBatches.length ? (
        paginatedBatches.map(
          (batch, index) => (
            <tr
              key={
                `${
                  batch.batchNumber ||
                  '-'
                }-${
                  batch.expiryDate ||
                  '-'
                }-${
                  batch.receivedAt ||
                  batch.createdAt ||
                  ''
                }-${index}`
              }
            >

              {/* Nomor Batch */}
              <td>
                {
                  batch.batchNumber ||
                  '-'
                }
              </td>

              {/* Tanggal Kedaluwarsa */}
              <td>
                {
                  batch.expiryDate
                    ? formatCalendarDate(batch.expiryDate)
                    : '-'
                }
              </td>

              {/* Stok */}
              <td>
                <span>
                  {
                    batch.qty ??
                    batch.quantity ??
                    0
                  }{' '}
                  {
                    stock?.unit ||
                    ''
                  }
                </span>
              </td>

              {/* Aksi */}
              <td>
                <div className="action-group batch-row-actions">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={`Lihat riwayat batch ${batch.batchNumber || ''}`}
                    title="Selengkapnya"
                    onClick={() => onViewHistory?.(batch)}
                  >
                    <Eye size={15} aria-hidden="true" />
                    <span className="sr-only">Selengkapnya</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    aria-label={`Keluarkan stok batch ${batch.batchNumber || ''}`}
                    title="Keluarkan Stok (Kedaluwarsa/Rusak)"
                    onClick={() => openWithdrawBatch(batch)}
                  >
                    <PackageMinus size={16} aria-hidden="true" />
                    <span className="sr-only">Keluarkan Stok</span>
                  </Button>
                </div>
              </td>

            </tr>
          )
        )
      ) : (
        <tr>
          <td colSpan="4">
            <div className="empty-table">
              {
                batchSearch.trim()
                  ? 'Nomor batch tidak ditemukan.'
                  : 'Belum ada batch stok.'
              }
            </div>
          </td>
        </tr>
      )}
    </tbody>

  </table>

</div>
<TablePagination currentPage={batchPage} totalPages={batchTotalPages} onPageChange={setBatchPage} />

      <Modal
        open={Boolean(withdrawBatch)}
        onClose={() => { if (!isWithdrawing) setWithdrawBatch(null); }}
        size="md"
        title={<div className="section-head medication-modal-head"><div><h3>Keluarkan Stok Batch</h3><p>Catat obat yang tidak lagi layak digunakan.</p></div></div>}
      >
        {withdrawBatch ? <div className="stack stock-withdrawal-form">
          <div className="preview-grid stock-withdrawal-info-grid">
            <div className="preview-item"><span>Nama Obat</span><strong>{stock?.name || stockName}</strong></div>
            <div className="preview-item"><span>Nomor Batch</span><strong>{withdrawBatch.batchNumber || '-'}</strong></div>
            <div className="preview-item"><span>Tanggal Kedaluwarsa</span><strong>{formatCalendarDate(withdrawBatch.expiryDate)}</strong></div>
            <div className="preview-item"><span>Stok Batch</span><strong>{withdrawBatch.qty ?? withdrawBatch.quantity ?? 0} {stock?.unit || ''}</strong></div>
          </div>
          <Field label="Alasan Pengeluaran" required>
            <SearchableSelect value={withdrawReason} onChange={(event) => { const next = event.target.value; setWithdrawReason(next); setWithdrawQuantity(next === 'expired' ? String(withdrawBatch.qty ?? withdrawBatch.quantity ?? 0) : ''); }}>
              <option value="expired" disabled={!isPastExpiryDate(withdrawBatch.expiryDate)}>Kedaluwarsa</option>
              <option value="damaged">Rusak</option>
              <option value="data_entry_error">Kesalahan Input Data</option>
            </SearchableSelect>
          </Field>
          <Field label="Jumlah yang Dikeluarkan" required>
            <TextInput type="number" min="1" max={withdrawBatch.qty ?? withdrawBatch.quantity ?? 0} value={withdrawQuantity} onChange={(event) => setWithdrawQuantity(event.target.value)} placeholder="Masukkan jumlah yang dikeluarkan" disabled={withdrawReason === 'expired' || isWithdrawing} />
            <span className="field-hint">{withdrawReason === 'expired' ? 'Seluruh sisa stok pada batch kedaluwarsa akan dikeluarkan.' : `Jumlah maksimal ${withdrawBatch.qty ?? withdrawBatch.quantity ?? 0} ${stock?.unit || ''}.`}</span>
          </Field>
          {withdrawReason === 'expired' && !isPastExpiryDate(withdrawBatch.expiryDate) ? <div className="form-validation-hint" role="status">Tanggal batch ini belum terlewati. Pilih alasan Rusak jika stok memang tidak layak digunakan.</div> : null}
          <div className="preview-actions stock-withdrawal-actions">
            <Button type="button" onClick={confirmWithdrawBatch} disabled={isWithdrawing || Number(withdrawBatch.qty ?? withdrawBatch.quantity ?? 0) < 1 || (withdrawReason === 'expired' && !isPastExpiryDate(withdrawBatch.expiryDate))}>{isWithdrawing ? 'Memproses...' : 'Konfirmasi Pengeluaran'}</Button>
          </div>
        </div> : null}
      </Modal>

    </div>
  );
}
