/**
 * Mengelola stok obat, batch, kedaluwarsa, transaksi, dan tindakan penyesuaian stok.
 */
import { useEffect, useMemo, useState } from 'react';

import { Plus, Package2 } from 'lucide-react';

import { Card } from '../ui/Card';
import { Button } from '../ui/Button';

import { Field, SearchableSelect, TextInput } from '../ui/Field';

import { Badge } from '../ui/Badge';

import { Modal } from '../ui/Modal';
import { MedicationDetail } from '../stock/MedicationDetail';
import { TransactionHistoryModal } from '../stock/TransactionHistoryModal';
import { usePaginatedItems } from '../ui/usePaginatedItems';
import { TablePagination } from '../ui/TablePagination';
import { MEDICATION_ADMINISTRATION_ROUTES } from '../../data/constants.js';
import { fileToDataUrl } from '../../lib/files';
import { formatDate as formatCalendarDate } from '../../lib/date';
import { getStockCardTone, getNearestExpiryLabel, isSimilarMedicationName } from '../../lib/stock';



/*
 * =====================================================
 * CEK OBAT HAMPIR KEDALUWARSA
 * =====================================================
 */

/**
 * Membentuk tanggal hari ini menurut zona waktu Asia/Makassar agar perbandingan tanggal batch sesuai kalender operasional.
 */
const getTodayInMakassar = () => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${String(values.month).padStart(2, '0')}-${String(values.day).padStart(2, '0')}`;
};

/**
 * Memeriksa apakah tanggal kedaluwarsa yang valid lebih awal daripada tanggal hari ini menurut Asia/Makassar.
 */
const isPastExpiryDate = (value) => Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(String(value)) && String(value) < getTodayInMakassar());


/*
 * =====================================================
 * FORMAT PETUGAS
 * =====================================================
 */

/**
 * Mengambil identitas petugas dari username atau nama tampilan yang tersedia untuk dicatat pada transaksi stok.
 */
const getOfficerName = (
  user
) => {
  if (!user) {
    return '-';
  }

  if (
    typeof user === 'string'
  ) {
    return user;
  }

  return (
    user.username ||
    user.name ||
    user.fullName ||
    user.displayName ||
    user.email ||
    user.nik ||
    '-'
  );
};


/*
 * =====================================================
 * FORMAT TANGGAL
 * =====================================================
 */

/**
 * Memformat tanggal untuk tampilan pengguna atau keluaran laporan tanpa mengubah nilai sumber.
 */
const formatDate = (
  date
) => {
  if (!date) {
    return '-';
  }

  const parsed =
    new Date(date);

  if (
    Number.isNaN(
      parsed.getTime()
    )
  ) {
    return '-';
  }

  return formatCalendarDate(date);
};


/*
 * =====================================================
 * SORT BATCH FEFO + FIFO
 * =====================================================
 */

/**
 * Mengurutkan batch berdasarkan FEFO (kedaluwarsa terdekat lebih dahulu) dan FIFO sebagai pemecah urutan bila tanggal kedaluwarsa sama.
 */
const sortBatchesForDispense = (
  batches
) =>
  [...batches].sort(
    (a, b) => {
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

      /*
       * FEFO
       */
      if (
        expiryA !== expiryB
      ) {
        return (
          expiryA -
          expiryB
        );
      }

      /*
       * FIFO fallback
       */
      const receivedA =
        new Date(
          a.receivedAt ||
            a.createdAt ||
            0
        ).getTime();

      const receivedB =
        new Date(
          b.receivedAt ||
            b.createdAt ||
            0
        ).getTime();

      return (
        receivedA -
        receivedB
      );
    }
  );


/*
 * =====================================================
 * STOCK MANAGER
 * =====================================================
 */

/**
 * Merender komponen stok manager dan menghubungkan data serta callback yang diterima dengan tampilan dan interaksi bagiannya.
 */
export function StockManager({
  data,
  currentUser,
  onAddStock,
  onDeleteStock,
  onDeleteStockBatch,
  onWithdrawStockBatch,
  onUpdateStockImage,
  notify,
}) {
  const [
    search,
    setSearch,
  ] = useState('');

  const [
    sort,
    setSort,
  ] = useState('az');


  /*
   * ===================================================
   * FORM TAMBAH OBAT
   * ===================================================
   */

  const [
    form,
    setForm,
  ] = useState({
    medicationId: '',
    batchNumber: '',
    name: '',
    distributor: '',
    qty: '',
    unit: '',
    administrationRoute: '',
    expiryDate: '',
    minStock: '50',
    file: null,
  });


  /*
   * ===================================================
   * OBAT AKTIF
   * ===================================================
   */

  const [
    active,
    setActive,
  ] = useState(null);


  /*
   * ===================================================
   * MODAL TAMBAH STOK
   * ===================================================
   */

  const [
    showAddStockModal,
    setShowAddStockModal,
  ] = useState(false);

  const [
    showAddSummaryModal,
    setShowAddSummaryModal,
  ] = useState(false);

  const [
    pendingNewStock,
    setPendingNewStock,
  ] = useState(null);

  const [imageReplacementFile, setImageReplacementFile] = useState(null);
  const [imageReplacementUrl, setImageReplacementUrl] = useState('');
  const [isUpdatingImage, setIsUpdatingImage] = useState(false);

  useEffect(() => {
    if (!imageReplacementFile) {
      setImageReplacementUrl('');
      return undefined;
    }
    const url = URL.createObjectURL(imageReplacementFile);
    setImageReplacementUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageReplacementFile]);


  /*
   * ===================================================
   * MODAL RIWAYAT TRANSAKSI
   * ===================================================
   */

  const [
    transactionModalOpen,
    setTransactionModalOpen,
  ] = useState(false);


  /*
   * ===================================================
   * BATCH TERPILIH UNTUK RIWAYAT
   * ===================================================
   */

  const [
    selectedBatch,
    setSelectedBatch,
  ] = useState(null);


  /*
   * ===================================================
   * FORM TAMBAH STOK
   * ===================================================
   */

  const [
    additionalQty,
    setAdditionalQty,
  ] = useState('');

  const [
    additionalBatchNumber,
    setAdditionalBatchNumber,
  ] = useState('');

  const [
    additionalExpiryDate,
    setAdditionalExpiryDate,
  ] = useState('');

  const medicationNameOptions = useMemo(
    () => Object.values(data.stock || {})
      .filter((item) => String(item?.name || '').trim())
      .sort((a, b) => {
        const byName = String(a.name).localeCompare(String(b.name), 'id', { sensitivity: 'base' });
        return byName || String(a.distributor || '').localeCompare(String(b.distributor || ''), 'id', { sensitivity: 'base' });
      }),
    [data.stock],
  );

  const findMedicationById = (id) => {
    const normalizedId = String(id || '').trim();
    if (!normalizedId) return null;
    return medicationNameOptions.find((item) => String(item?._id || '') === normalizedId) || null;
  };

  // Hanya pilihan eksplisit dari dropdown yang menggunakan master obat lama.
  // Nama yang diketik tanpa memilih opsi diperlakukan sebagai master baru.
  const existingMedicationForForm = findMedicationById(form.medicationId);

  const handleStockMedicationNameChange = (event) => {
    const nextValue = String(event?.target?.value || '');
    const matchedMedication = findMedicationById(nextValue);
    setForm((current) => {
      const previousMedication = findMedicationById(current.medicationId);
      if (matchedMedication) {
        return {
          ...current,
          medicationId: matchedMedication._id,
          name: matchedMedication.name,
          distributor: matchedMedication.distributor || matchedMedication.manufacturer || matchedMedication.pabrik || '',
          unit: matchedMedication.unit || '',
          administrationRoute: matchedMedication.administrationRoute || '',
          minStock: String(matchedMedication.minStock ?? 50),
          batchNumber: '',
          expiryDate: '',
          qty: '',
          file: null,
        };
      }

      if (previousMedication) {
        return {
          ...current,
          medicationId: '',
          name: nextValue,
          distributor: '',
          unit: '',
          administrationRoute: '',
          minStock: '50',
          batchNumber: '',
          expiryDate: '',
          qty: '',
          file: null,
        };
      }

      return { ...current, medicationId: '', name: nextValue };
    });
  };

  const handleStockManufacturerChange = (event) => {
    const nextDistributor = String(event?.target?.value || '');
    setForm((current) => ({ ...current, distributor: nextDistributor }));
  };


  /*
   * =====================================================
   * VALIDASI TAMBAH OBAT
   * =====================================================
   */

  const isFormValid =
    form.batchNumber.trim() !== '' &&
    form.name.trim() !== '' &&
    form.distributor.trim() !== '' &&
    Number.isInteger(
      Number(form.qty)
    ) &&
    Number(form.qty) > 0 &&
    form.unit.trim() !== '' &&
    String(form.administrationRoute || '').trim() !== '' &&
    form.expiryDate !== '' &&
    String(form.minStock ?? '').trim() !== '' &&
    Number.isInteger(Number(form.minStock)) &&
    Number(form.minStock) >= 0 &&
    (Boolean(existingMedicationForForm) || Boolean(form.file));


  /*
   * =====================================================
   * DATA STOK
   * =====================================================
   */

  const stock = useMemo(() => {
    const list =
      Object.values(
        data.stock || {}
      ).filter(
        (item) =>
          String(
            item.name || ''
          )
            .toLowerCase()
            .includes(
              search.toLowerCase()
            )
      );

    return [...list].sort(
      (a, b) => {
        const nameA =
          String(
            a.name || ''
          ).trim();

        const nameB =
          String(
            b.name || ''
          ).trim();

        const dateA =
          new Date(
            a.createdAt || 0
          ).getTime();

        const dateB =
          new Date(
            b.createdAt || 0
          ).getTime();

        switch (
          sort
        ) {
          case 'az':
            return nameA.localeCompare(
              nameB,
              'id',
              {
                sensitivity:
                  'base',
              }
            );

          case 'za':
            return nameB.localeCompare(
              nameA,
              'id',
              {
                sensitivity:
                  'base',
              }
            );

          case 'new':
            return (
              dateB -
              dateA
            );

          case 'old':
            return (
              dateA -
              dateB
            );

          default:
            return 0;
        }
      }
    );
  }, [
    data.stock,
    search,
    sort,
  ]);

  const { currentPage: stockPage, setCurrentPage: setStockPage, totalPages: stockTotalPages, paginatedItems: paginatedStockCards } = usePaginatedItems(stock);

  const hasAnyStock = Object.keys(data.stock || {}).length > 0;


  /*
   * =====================================================
   * SIMPAN OBAT BARU
   * =====================================================
   */

    /**
   * Memvalidasi data pada form penerimaan stok sebelum memanggil handler simpan dan memperbarui status proses pada antarmuka.
   */
  const submit = async () => {
    // Report missing fields separately from an invalid quantity value.
    const existingMedication = existingMedicationForForm;
    const requiredFieldsPresent = Boolean(
      form.batchNumber.trim() &&
      form.name.trim() &&
      form.distributor.trim() &&
      String(form.qty ?? '').trim() !== '' &&
      form.unit.trim() &&
      String(form.administrationRoute || '').trim() &&
      form.expiryDate &&
      String(form.minStock ?? '').trim() !== '' &&
      Number.isInteger(Number(form.minStock)) &&
      Number(form.minStock) >= 0 &&
      (existingMedication || form.file)
    );
    if (!requiredFieldsPresent) {
      notify?.(
        'Lengkapi semua field yang wajib diisi sebelum menambahkan obat.',
        'warning'
      );
      return;
    }

    if (!Number.isInteger(Number(form.qty)) || Number(form.qty) <= 0) {
      notify?.(
        'Jumlah harus berupa bilangan bulat minimal 1.',
        'warning'
      );
      return;
    }

    if (!isFormValid) {
      notify?.(
        'Periksa kembali data obat yang dimasukkan.',
        'warning'
      );
      return;
    }

    if (isPastExpiryDate(form.expiryDate)) {
      notify?.(
        'Tanggal kedaluwarsa sudah lewat. Obat tidak dapat ditambahkan ke dalam sistem.',
        'warning'
      );
      return;
    }

    if (existingMedication) {
      const normalizedBatchNumber = String(form.batchNumber || '').trim().toLocaleUpperCase('id-ID');
      const knownBatchIdentities = Array.isArray(existingMedication.batchIdentityHistory)
        ? existingMedication.batchIdentityHistory
        : (Array.isArray(existingMedication.batches) ? existingMedication.batches : []);
      const conflictingBatch = knownBatchIdentities.find((batch) =>
        String(batch.batchNumberNormalized || batch.batchNumber || '').trim().toLocaleUpperCase('id-ID') === normalizedBatchNumber
        && String(batch.expiryDate || '').slice(0, 10) !== String(form.expiryDate || '').slice(0, 10)
      );
      if (conflictingBatch) {
        notify?.(
          'Nomor batch atau tanggal kedaluwarsa tidak sesuai dengan data yang sudah ada di sistem. Untuk obat yang sama, satu nomor batch harus memiliki satu tanggal kedaluwarsa yang sama.',
          'warning',
        );
        return;
      }
    }

    if (
      existingMedication &&
      String(form.unit || '').trim() !== String(existingMedication.unit || '').trim() &&
      Number(existingMedication.qty || 0) > 0
    ) {
      notify?.(
        `Satuan obat tidak dapat diubah selama masih terdapat stok tersedia (${existingMedication.qty} ${existingMedication.unit || ''}). Keluarkan atau habiskan stok terlebih dahulu agar satuan batch tetap konsisten.`,
        'warning'
      );
      return;
    }

    const masterChanges = [];
    if (existingMedication) {
      const previousDistributor = String(existingMedication.distributor || existingMedication.manufacturer || existingMedication.pabrik || '-').trim();
      const nextDistributor = String(form.distributor || '-').trim();
      const previousUnit = String(existingMedication.unit || '-').trim();
      const nextUnit = String(form.unit || '-').trim();
      const previousAdministrationRoute = String(existingMedication.administrationRoute || '-').trim();
      const nextAdministrationRoute = String(form.administrationRoute || '-').trim();
      const previousMinStock = Number(existingMedication.minStock ?? 50);
      const nextMinStock = Number(form.minStock);

      if (previousDistributor !== nextDistributor) {
        masterChanges.push({ key: 'distributor', label: 'Pabrik', before: previousDistributor, after: nextDistributor });
      }
      if (previousUnit !== nextUnit) {
        masterChanges.push({ key: 'unit', label: 'Satuan', before: previousUnit, after: nextUnit });
      }
      if (previousAdministrationRoute !== nextAdministrationRoute) {
        masterChanges.push({ key: 'administrationRoute', label: 'Rute Pemberian', before: previousAdministrationRoute, after: nextAdministrationRoute });
      }
      if (previousMinStock !== nextMinStock) {
        masterChanges.push({ key: 'minStock', label: 'Batas Minimum Stok', before: String(previousMinStock), after: String(nextMinStock) });
      }
      if (form.file) {
        masterChanges.push({
          key: 'image',
          label: 'Gambar',
          before: existingMedication.image ? 'Gambar saat ini' : 'Belum ada gambar',
          after: form.file.name,
        });
      }
    }

    let image = existingMedication?.image || null;

    if (form.file) {
      try {
        image =
          await fileToDataUrl(
            form.file
          );
      } catch {
        notify?.(
          'Gambar gagal dibaca.',
          'warning'
        );

        return;
      }
    }

    const officer =
      getOfficerName(
        currentUser
      );

    setPendingNewStock({
      ...form,
      minStock: Number(form.minStock),
      image,
      officer,
      currentUser,
      existingMedicationId: existingMedication?._id || null,
      masterChanges,
    });

    setShowAddSummaryModal(true);
  };


  /**
   * Menutup tampilan add summary dan membersihkan state antarmuka yang hanya berlaku selama tampilan terbuka.
   */
  const closeAddSummary = () => {
    setShowAddSummaryModal(false);
  };


  /**
   * Menjalankan tindakan add stok setelah keputusan atau konfirmasi yang diperlukan diterima.
   */
  const confirmAddStock = async () => {
    if (!pendingNewStock) {
      return;
    }

    if (isPastExpiryDate(pendingNewStock.expiryDate)) {
      notify?.(
        'Tanggal kedaluwarsa sudah lewat. Obat tidak dapat ditambahkan ke dalam sistem.',
        'warning'
      );
      setPendingNewStock(null);
      setShowAddSummaryModal(false);
      return;
    }

    const result = await onAddStock?.(
      pendingNewStock
    );

    if (result?.ok) {
      notify?.(
        'Obat berhasil disimpan',
        'success'
      );

      setPendingNewStock(null);
      setShowAddSummaryModal(false);
      setForm({
        medicationId: '',
        batchNumber: '',
        name: '',
        distributor: '',
        qty: '',
        unit: '',
        administrationRoute: '',
        expiryDate: '',
        minStock: '50',
        file: null,
      });
    } else {
      if (result?.code === 'BATCH_EXPIRY_MISMATCH') {
        setPendingNewStock(null);
        setShowAddSummaryModal(false);
      }
      notify?.(
        result?.message ||
          'Gagal menyimpan obat.',
        'warning'
      );
    }
  };


  /*
   * =====================================================
   * TAMBAH STOK BATCH BARU
   * =====================================================
   */

    /**
   * Mengirim penambahan jumlah ke obat yang sudah terdaftar setelah satuan dan data batch diperiksa.
   */
  const submitAdditionalStock = async () => {
    if (!additionalBatchNumber.trim()) {
      notify?.(
        'Nomor batch wajib diisi.',
        'warning'
      );
      return;
    }

    if (!additionalExpiryDate) {
      notify?.(
        'Tanggal kedaluwarsa wajib diisi.',
        'warning'
      );
      return;
    }

    if (additionalQty === '') {
      notify?.(
        'Jumlah wajib diisi.',
        'warning'
      );
      return;
    }

    if (isPastExpiryDate(additionalExpiryDate)) {
      notify?.(
        'Tanggal kedaluwarsa sudah lewat. Obat tidak dapat ditambahkan ke dalam sistem.',
        'warning'
      );
      return;
    }

    const qty = Number(additionalQty);
    if (!Number.isInteger(qty) || qty < 1) {
      notify?.(
        'Jumlah obat harus minimal 1.',
        'warning'
      );
      return;
    }

    if (!active) {
      notify?.(
        'Obat belum dipilih.',
        'warning'
      );

      return;
    }

    const stockItem =
      data.stock?.[
        active
      ];

    if (!stockItem) {
      notify?.(
        'Data obat tidak ditemukan.',
        'warning'
      );

      return;
    }

    const transactionId =
      Date.now().toString();

    const officer =
      getOfficerName(
        currentUser
      );

    const payload = {
      type: 'in',
      transactionId,
      medicationId: stockItem._id,
      existingMedicationId: stockItem._id,
      name: stockItem.name,
      stockName: stockItem.name,
      distributor: stockItem.distributor || '-',
      minStock: stockItem.minStock ?? 50,
      qty,
      unit: stockItem.unit || 'tablet',
      administrationRoute: stockItem.administrationRoute || '',
      batchNumber: additionalBatchNumber.trim(),

      expiryDate:
        additionalExpiryDate,

      reference:
        transactionId,

      officer,

      currentUser,
    };

    const result = await onAddStock?.(payload);

    if (result?.ok) {
      notify?.(
        'Stok obat berhasil ditambahkan.',
        'success'
      );

      setAdditionalQty(
        ''
      );

      setAdditionalBatchNumber(
        ''
      );

      setAdditionalExpiryDate(
        ''
      );

      setShowAddStockModal(
        false
      );
    } else {
      notify?.(
        result?.message ||
          'Gagal menambahkan stok obat.',
        'warning'
      );
    }
  };


  /*
   * =====================================================
   * HAPUS OBAT
   * =====================================================
   */

  /**
   * Menangani aksi delete stok dari pengguna dan menjalankan validasi serta pembaruan state yang diperlukan alur ini.
   */
  const handleDeleteStock = async () => {
    if (!active) {
      notify?.(
        'Obat belum dipilih.',
        'warning'
      );

      return;
    }

    const stockItem =
      data.stock?.[
        active
      ];

    if (!stockItem) {
      notify?.(
        'Data obat tidak ditemukan.',
        'warning'
      );

      return;
    }

    const result = await onDeleteStock?.(active);

    if (result?.ok) {
      notify?.(
        'Obat berhasil dihapus atau dinonaktifkan.',
        'success'
      );

      setShowAddStockModal(
        false
      );

      setTransactionModalOpen(
        false
      );

      setAdditionalQty(
        ''
      );

      setAdditionalBatchNumber(
        ''
      );

      setAdditionalExpiryDate(
        ''
      );

      setSelectedBatch(
        null
      );

      setActive(
        null
      );
    } else if (
      !result?.cancelled
    ) {
      notify?.(
        result?.message ||
          'Gagal menghapus obat.',
        'warning'
      );
    }
  };


  /*
   * =====================================================
   * DATA BATCH UNTUK OBAT AKTIF
   * =====================================================
   */

  const activeStock =
    active
      ? data.stock?.[
          active
        ]
      : null;


  const activeBatches =
    useMemo(() => {
      if (!activeStock) {
        return [];
      }

      if (
        Array.isArray(
          activeStock.batches
        )
      ) {
        return sortBatchesForDispense(
          activeStock.batches
            .map(
              (batch) => ({
                ...batch,

                batchNumber:
                  batch.batchNumber ||
                  '-',

                expiryDate:
                  batch.expiryDate ||
                  '',
              })
            )
        );
      }

      /*
       * Fallback untuk data lama.
       */
      return [
        {
          batchNumber:
            activeStock.batchNumber ||
            '-',

          expiryDate:
            activeStock.expiryDate ||
            '',

          qty:
            Number(
              activeStock.qty
            ) || 0,

          receivedAt:
            activeStock.createdAt ||
            '',
        },
      ];
    }, [
      activeStock,
    ]);


  /**
   * Menangani aksi delete selected batch dari pengguna dan menjalankan validasi serta pembaruan state yang diperlukan alur ini.
   */
  const handleDeleteSelectedBatch = async (stockName, batch) => {
    const result = await onDeleteStockBatch?.(stockName, batch);

    if (result?.ok) {
      notify?.(
        'Batch obat berhasil dihapus.',
        'success'
      );
      closeTransactionModal();
    } else if (!result?.cancelled) {
      notify?.(
        result?.message ||
          'Obat tidak ditemukan atau penghapusan tidak dapat diproses.',
        'warning'
      );
    }

    return result;
  };


  /*
   * =====================================================
   * HISTORY UNTUK BATCH TERPILIH
   * =====================================================
   */

  const transactionHistory =
    useMemo(() => {
      if (
        !active ||
        !selectedBatch
      ) {
        return [];
      }

      const history =
        Array.isArray(
          data.stockHistory?.[
            active
          ]
        )
          ? [
              ...data.stockHistory[
                active
              ],
            ]
          : [];

      return history
        .filter(
          (item) =>
            (
              item.batchNumber ||
              item.batch ||
              '-'
            ) ===
              (
                selectedBatch.batchNumber ||
                '-'
              ) &&
            (
              item.expiryDate ||
              ''
            ) ===
              (
                selectedBatch.expiryDate ||
                ''
              )
        )
        .sort(
          (a, b) =>
            new Date(
              b.time ||
                b.date ||
                b.createdAt ||
                0
            ) -
            new Date(
              a.time ||
                a.date ||
                a.createdAt ||
                0
            )
        );
    }, [
      active,
      selectedBatch,
      data.stockHistory,
    ]);


  /*
   * =====================================================
   * BUKA DETAIL TRANSAKSI
   * =====================================================
   */

    /**
   * Memilih item/batch stok sebagai konteks lalu membuka modal riwayat transaksi terkait.
   */
  const openTransactionHistory = (
    batch
  ) => {
    setSelectedBatch(
      batch
    );

    setTransactionModalOpen(
      true
    );
  };


  /*
   * =====================================================
   * RESET MODAL TRANSAKSI
   * =====================================================
   */

  /**
   * Menutup tampilan transaksi modal dan membersihkan state antarmuka yang hanya berlaku selama tampilan terbuka.
   */
  const closeTransactionModal = () => {
    setTransactionModalOpen(
      false
    );

    setSelectedBatch(
      null
    );
  };


  /**
   * Menyimpan atau memperbarui gambar replacement dengan mengikuti validasi dan aturan bisnis pada modul.
   */
  const saveImageReplacement = async () => {
    if (!active || !imageReplacementFile || isUpdatingImage) return;
    if (!imageReplacementFile.type.startsWith('image/')) {
      notify?.('Pilih file gambar yang valid.', 'warning');
      return;
    }
    if (imageReplacementFile.size > 5 * 1024 * 1024) {
      notify?.('Ukuran gambar maksimal 5 MB.', 'warning');
      return;
    }
    const activeItem = data.stock?.[active];
    if (!activeItem?._id || typeof onUpdateStockImage !== 'function') {
      notify?.('Fungsi ubah gambar obat belum tersedia.', 'warning');
      return;
    }
    setIsUpdatingImage(true);
    try {
      const result = await onUpdateStockImage(activeItem._id, imageReplacementFile);
      if (result?.ok) {
        notify?.('Gambar obat berhasil diperbarui.', 'success');
        setImageReplacementFile(null);
      } else {
        notify?.(result?.message || 'Gagal memperbarui gambar obat.', 'warning');
      }
    } catch (error) {
      notify?.(error?.message || 'Gagal memperbarui gambar obat.', 'warning');
    } finally {
      setIsUpdatingImage(false);
    }
  };

  /*
   * =====================================================
   * RENDER
   * =====================================================
   */

  return (
    <div className="workspace-stack">

      {/* =================================================
          TAMBAH OBAT
      ================================================= */}

      <Card>

        <div className="section-head">
          <div>
            <h3>
              Tambah Obat
            </h3>

            <p>
              Tambah obat baru atau batch pada obat yang sudah terdaftar.
            </p>
          </div>
        </div>


        <div className="form-grid three-cols stock-add-form-grid">

          {/* Urutan master obat: Nama Obat, Satuan, Rute Pemberian Obat, Pabrik */}
          <Field label="Nama Obat" required>
            <SearchableSelect
              searchable
              allowCustom
              allowSpaceInput
              placeholder="Cari atau pilih nama obat"
              className="control control-compact"
              value={form.medicationId || form.name}
              onChange={handleStockMedicationNameChange}
              filterOption={(option, query) => {
                const medication = findMedicationById(option.value);
                return String(option.label || '').toLocaleLowerCase('id-ID').includes(String(query).toLocaleLowerCase('id-ID'))
                  || Boolean(medication && isSimilarMedicationName(query, medication.name));
              }}
            >
              <option value="">Pilih nama obat</option>
              {medicationNameOptions.map((item) => (
                <option key={item._id} value={item._id}>
                  {`${item.name} - ${item.unit || '-'} - ${item.distributor || item.manufacturer || item.pabrik || '-'}`}
                </option>
              ))}
            </SearchableSelect>
          </Field>

          <Field label="Satuan" required>
            <SearchableSelect
              className={`control control-compact${existingMedicationForForm ? ' stock-master-locked-control' : ''}`}
              placeholder="Pilih satuan"
              value={form.unit}
              disabled={Boolean(existingMedicationForForm)}
              onChange={(event) => setForm((current) => ({ ...current, unit: event.target.value }))}
            >
              <option value="">Pilih satuan</option>
              <option value="botol">Botol</option>
              <option value="tube">Tube</option>
              <option value="tablet">Tablet</option>
              <option value="kapsul">Kapsul</option>
              <option value="pen">Pen</option>
              {existingMedicationForForm?.unit
                && !['botol', 'tube', 'tablet', 'kapsul', 'pen'].includes(String(existingMedicationForForm.unit).trim()) ? (
                  <option value={existingMedicationForForm.unit}>{existingMedicationForForm.unit}</option>
                ) : null}
            </SearchableSelect>
          </Field>

          <Field label="Rute Pemberian" required>
            <SearchableSelect
              searchable
              allowSpaceInput
              placeholder="Cari atau pilih rute pemberian"
              className="control control-compact"
              value={form.administrationRoute}
              onChange={(event) => setForm((current) => ({ ...current, administrationRoute: event.target.value }))}
            >
              <option value="">Pilih rute pemberian</option>
              {MEDICATION_ADMINISTRATION_ROUTES.map((route) => (
                <option key={route} value={route}>{route}</option>
              ))}
              {existingMedicationForForm?.administrationRoute
                && !MEDICATION_ADMINISTRATION_ROUTES.includes(existingMedicationForForm.administrationRoute) ? (
                  <option value={existingMedicationForForm.administrationRoute}>{existingMedicationForForm.administrationRoute}</option>
                ) : null}
            </SearchableSelect>
          </Field>

          <Field label="Pabrik" required className="stock-add-manufacturer-field">
            <TextInput
              className={`control stock-add-manufacturer-control${existingMedicationForForm ? ' stock-master-locked-control' : ''}`}
              value={form.distributor}
              onChange={handleStockManufacturerChange}
              placeholder="Masukkan pabrik"
              disabled={Boolean(existingMedicationForForm)}
            />
          </Field>

          {/* Baris 2: batas minimum stok dan gambar */}
          <Field label="Batas Minimum Stok" required>
            <TextInput
              type="number"
              min="0"
              step="1"
              value={form.minStock}
              onChange={(event) => setForm((current) => ({ ...current, minStock: event.target.value }))}
              placeholder="Contoh: 50"
            />
          </Field>

          <Field label="Gambar" required={!existingMedicationForForm} className="stock-image-field">
            <label className="file-control">
              <span className={form.file ? 'file-name active' : 'file-name'}>
                {form.file
                  ? form.file.name
                  : existingMedicationForForm?.image ? 'Ganti gambar' : 'Pilih gambar'}
              </span>
              <span className="file-button">Pilih</span>
              <input
                type="file"
                accept="image/*"
                onChange={(event) => setForm((current) => ({ ...current, file: event.target.files?.[0] || null }))}
              />
            </label>
          </Field>
        </div>

        {/* Baris 3: informasi batch pertama di dalam kotak internal, mengikuti form resep Dokter FKTP. */}
        <div className="form-section stock-first-batch-section">
          <div className="result-card detail prescription-form-input-card stock-first-batch-card">
            <div className="form-grid three-cols">
              <Field label="Nomor Batch" required>
                <TextInput
                  value={form.batchNumber}
                  onChange={(event) => setForm((current) => ({ ...current, batchNumber: event.target.value }))}
                  placeholder="Masukkan nomor batch"
                />
              </Field>
              <Field label="Tanggal Kedaluwarsa" required>
                <TextInput
                  type="date"
                  value={form.expiryDate}
                  onChange={(event) => setForm((current) => ({ ...current, expiryDate: event.target.value }))}
                />
              </Field>
              <Field label="Jumlah" required>
                <TextInput
                  type="number"
                  min="1"
                  step="1"
                  value={form.qty}
                  onChange={(event) => setForm((current) => ({ ...current, qty: event.target.value }))}
                  placeholder="Masukkan jumlah"
                />
              </Field>
            </div>
          </div>
        </div>

        <Button
          className="add-account-btn"
          onClick={
            submit
          }
        >
          <Plus size={16} />
          {existingMedicationForForm ? 'Tambah Batch' : 'Tambah Obat'}
        </Button>

      </Card>


      {/* =================================================
          MODAL RINGKASAN OBAT
      ================================================= */}
      <Modal
        open={showAddSummaryModal}
        scrollable={false}
        size={pendingNewStock?.masterChanges?.length ? 'lg' : undefined}
        title={
          <div className="section-head medication-modal-head">
            <div>
              <h3>
                {pendingNewStock?.masterChanges?.length ? 'Konfirmasi Perubahan Data Obat' : 'Ringkasan Obat'}
              </h3>

              <p>
                {pendingNewStock?.masterChanges?.length
                  ? 'Bandingkan data master obat sebelum perubahan disimpan dan batch baru ditambahkan.'
                  : 'Periksa data obat sebelum ditambahkan.'}
              </p>
            </div>
          </div>
        }
        onClose={closeAddSummary}
      >
        {pendingNewStock ? (
          <div className="account-preview-scroll">
            <div className="account-preview">

              {pendingNewStock.masterChanges?.length ? (
                <div className="stack stock-master-change-confirmation">
                  <div className="result-card detail">
                    <div className="section-head tight"><div><h3>Data Sebelumnya</h3></div></div>
                    <div className="preview-grid">
                      {pendingNewStock.masterChanges.map((item) => (
                        <div className="preview-item" key={`stock-before-${item.key}`}>
                          <span>{item.label}</span>
                          <strong>{item.before || '-'}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="result-card detail">
                    <div className="section-head tight"><div><h3>Data Setelah Perubahan</h3></div></div>
                    <div className="preview-grid">
                      {pendingNewStock.masterChanges.map((item) => (
                        <div className="preview-item" key={`stock-after-${item.key}`}>
                          <span>{item.label}</span>
                          <strong>{item.after || '-'}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="document-split-layout medication-summary-layout">
                <div className="document-info-pane medication-summary-info-pane">
                  <div className="preview-grid medication-summary-grid">
                    <div className="preview-item"><span>Nomor Batch</span><strong>{pendingNewStock.batchNumber || '-'}</strong></div>
                    <div className="preview-item"><span>Nama Obat</span><strong>{pendingNewStock.name || '-'}</strong></div>
                    <div className="preview-item"><span>Pabrik</span><strong>{pendingNewStock.distributor || '-'}</strong></div>
                    <div className="preview-item"><span>Tanggal Kedaluwarsa</span><strong>{formatDate(pendingNewStock.expiryDate)}</strong></div>
                    <div className="preview-item"><span>Satuan</span><strong>{pendingNewStock.unit || '-'}</strong></div>
                    <div className="preview-item"><span>Rute Pemberian</span><strong>{pendingNewStock.administrationRoute || '-'}</strong></div>
                    <div className="preview-item"><span>Jumlah</span><strong>{pendingNewStock.qty || 0}</strong></div>
                    <div className="preview-item"><span>Batas Minimum Stok</span><strong>{pendingNewStock.minStock ?? 50}</strong></div>
                    <div className="preview-item"><span>Petugas</span><strong>{pendingNewStock.officer || '-'}</strong></div>
                  </div>
                </div>
                <div className="document-viewer-pane medication-summary-image-pane">
                  <div className="preview-section">
                    <div className="preview-document-head">
                      <div><span>Gambar</span><strong>Preview obat</strong></div>
                    </div>
                    {pendingNewStock.image ? (
                      <img
                        src={pendingNewStock.image}
                        alt={pendingNewStock.name || 'Obat'}
                        className="medication-summary-image"
                      />
                    ) : (
                      <div className="document-empty medication-summary-image-empty">Belum ada gambar obat.</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="preview-actions">
                <Button
                  onClick={confirmAddStock}
                >
                  {pendingNewStock.masterChanges?.length ? 'Konfirmasi Perubahan & Tambah Stok' : 'Konfirmasi'}
                </Button>
              </div>

            </div>
          </div>
        ) : null}
      </Modal>


      {/* =================================================
          STOK OBAT
      ================================================= */}

      <Card>

        <div className="section-head">
          <div>
            <h3>
              Daftar Obat
            </h3>

            <p>
              Pantau stok obat di apotek.
            </p>
          </div>
        </div>


        <div className="search-row">

          <Field label="Pencarian">
            <TextInput
              value={
                search
              }
              onChange={(e) =>
                setSearch(
                  e.target.value
                )
              }
              placeholder="Cari nama obat"
            debounceMs={400}
/>
          </Field>


          <Field label="Filter">
            <SearchableSelect
              className="control control-compact"
              value={
                sort
              }
              onChange={(e) =>
                setSort(
                  e.target.value
                )
              }
            >
              <option value="az">
                A-Z
              </option>

              <option value="za">
                Z-A
              </option>

              <option value="new">
                Terbaru
              </option>

              <option value="old">
                Terlama
              </option>
            </SearchableSelect>
          </Field>

        </div>


        <div className="stock-grid">

          {stock.length ? (
            paginatedStockCards.map(
              (item) => (
                <button
                  type="button"
                  className="stock-card"
                  key={item._id || item.id}
                  onClick={() => setActive(item._id || item.id)}
                >

                  {/* Gambar */}
                  <div className="stock-image">

                    {item.image ? (
                      <img
                        src={
                          item.image
                        }
                        alt={
                          item.name
                        }
                      />
                    ) : (
                      <Package2
                        size={
                          26
                        }
                      />
                    )}

                  </div>


                  <div className="stock-card-information stock-card-information-admin stock-card-information-pharmacy">
                    <div className="stock-card-admin-row">
                      <div className="stock-card-admin-left">
                        <span className="stock-card-admin-name">{item.name}</span>
                      </div>
                      <div className="stock-card-admin-right">
                        <Badge className="stock-card-quantity" tone={getStockCardTone(item)}>
                          {item.qty ?? 0} {item.unit || ''}
                        </Badge>
                      </div>
                    </div>
                    <div className="stock-card-admin-row">
                      <div className="stock-card-admin-left">
                        <span className="stock-card-admin-manufacturer">{item.distributor || item.manufacturer || item.pabrik || '-'}</span>
                      </div>
                      <div className="stock-card-admin-right stock-card-admin-expiry">
                        <span>{getNearestExpiryLabel(item)}</span>
                      </div>
                    </div>
                  </div>

                </button>
              )
            )
          ) : (
            <div className="empty-inline">
              {hasAnyStock
                ? 'Tidak ada obat yang ditemukan.'
                : 'Belum ada stok obat yang tersedia.'}
            </div>
          )}

        </div>
        <TablePagination currentPage={stockPage} totalPages={stockTotalPages} onPageChange={setStockPage} />

      </Card>


{/* =================================================
    MODAL DETAIL OBAT
================================================= */}

<Modal
  open={Boolean(active)}
  scrollable={false}
  title={
    <div className="section-head medication-modal-head">
      <div>
        <h3>
          Detail Obat
        </h3>

        <p>
          Informasi obat dan daftar batch.
        </p>
      </div>
    </div>
  }
  onClose={() =>
    setActive(null)
  }
>
  {active ? (
    <div className="account-preview-scroll">

      <div className="account-preview">

        <MedicationDetail
          stockName={
            active
          }

          data={
            data
          }

          batches={
            activeBatches
          }

          onAddStock={() =>
            setShowAddStockModal(
              true
            )
          }

          onDeleteStock={
            handleDeleteStock
          }

          onDeleteBatch={handleDeleteSelectedBatch}
          onWithdrawBatch={onWithdrawStockBatch}
          notify={notify}

          onViewHistory={
            openTransactionHistory
          }
          onSelectImageFile={(file) => {
            if (!file.type.startsWith('image/')) {
              notify?.('Pilih file gambar yang valid.', 'warning');
              return;
            }
            if (file.size > 5 * 1024 * 1024) {
              notify?.('Ukuran gambar maksimal 5 MB.', 'warning');
              return;
            }
            setImageReplacementFile(file);
          }}
          onClose={() => setActive(null)}
          isPastExpiryDate={isPastExpiryDate}
        />

      </div>

    </div>
  ) : null}
</Modal>

      <Modal
        open={Boolean(imageReplacementFile)}
        scrollable={false}
        title={
          <div className="section-head medication-modal-head">
            <div>
              <h3>Preview Gambar</h3>
              <p>Gambar obat yang akan diperbarui.</p>
            </div>
          </div>
        }
        onClose={() => {
          if (!isUpdatingImage) setImageReplacementFile(null);
        }}
        size="lg"
      >
        {imageReplacementFile && imageReplacementUrl ? (
          <div className="account-preview-scroll">
            <div className="account-preview">
              <div className="preview-section">
                <div className="detail-medication-image medication-image-preview-stage">
                  <img src={imageReplacementUrl} alt="Preview gambar obat baru" />
                </div>
                <div className="preview-actions">
                  <Button type="button" onClick={saveImageReplacement} disabled={isUpdatingImage}>
                    {isUpdatingImage ? 'Menyimpan...' : 'Simpan Perubahan'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* =================================================
          MODAL TAMBAH STOK
      ================================================= */}

      <Modal
        open={
          showAddStockModal
        }
        title={
          <div className="section-head medication-modal-head">
            <div>
              <h3>
                Tambah Stok
              </h3>

              <p>
                Tambah stok dengan batch baru.</p>
            </div>
          </div>
        }
        onClose={() => {
          setAdditionalQty(
            ''
          );

          setAdditionalBatchNumber(
            ''
          );

          setAdditionalExpiryDate(
            ''
          );

          setShowAddStockModal(
            false
          );
        }}
      >

        <div className="stack">

          <div className="result-card">

            <strong>
              {
                activeStock?.name ||
                '-'
              }
            </strong>

            <div className="result-meta">
              <span>
                Stok saat ini:{' '}
                {
                  activeStock?.qty ||
                  0
                }{' '}
                {
                  activeStock?.unit ||
                  ''
                }
              </span>
            </div>

          </div>


          {/* Satu baris */}
          <div className="form-grid three-cols">

            <Field label="Nomor Batch" required>
              <TextInput
                value={
                  additionalBatchNumber
                }
                onChange={(e) =>
                  setAdditionalBatchNumber(
                    e.target.value
                  )
                }
                placeholder="Masukkan nomor batch"
              />
            </Field>


            <Field label="Tanggal Kedaluwarsa" required>
              <TextInput
                type="date"
                value={
                  additionalExpiryDate
                }
                onChange={(e) =>
                  setAdditionalExpiryDate(
                    e.target.value
                  )
                }
              />
            </Field>


            <Field label="Jumlah" required>
              <TextInput
                type="number"
                min="1"
                step="1"
                value={
                  additionalQty
                }
                onChange={(e) =>
                  setAdditionalQty(
                    e.target.value
                  )
                }
                placeholder="Masukkan jumlah"
              />
            </Field>

          </div>


          <div className="preview-actions">

            <Button
              onClick={
                submitAdditionalStock
              }
            >
              <Plus size={16} />
              Konfirmasi
            </Button>

          </div>

        </div>

      </Modal>

      {/* =================================================
          MODAL RIWAYAT STOK
      ================================================= */}

      <Modal
        open={
          transactionModalOpen
        }
        scrollable={false}
        title={
          <div className="section-head medication-modal-head">
            <div>
              <h3>
                Riwayat Stok
              </h3>

              <p>
                Catatan stok masuk dan keluar.
              </p>
            </div>
          </div>
        }
        onClose={
          closeTransactionModal
        }
      >
        {active ? (
          <div className="account-preview-scroll">

            <div className="account-preview">

              <TransactionHistoryModal
                stock={
                  activeStock
                }

                batch={
                  selectedBatch
                }

                history={
                  transactionHistory
                }

                notify={notify}
              />

            </div>

          </div>
        ) : null}

      </Modal>

    </div>
  );
}
