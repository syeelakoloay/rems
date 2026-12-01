/**
 * Menampilkan pemantauan stok ringkas di dashboard Apoteker.
 */
import { useMemo, useState } from 'react';
import { Card } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Field, SearchableSelect, TextInput } from '../ui/Field';
import { TablePagination } from '../ui/TablePagination';
import { usePaginatedItems } from '../ui/usePaginatedItems';
import { formatStockExpiryDate, getStockDashboardRows } from '../../lib/stock';

export function DashboardStockCard({ stock }) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('low');

  const stockRows = useMemo(
    () => getStockDashboardRows(stock, filter),
    [stock, filter],
  );
  const filteredRows = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('id-ID');
    if (!keyword) return stockRows;
    return stockRows.filter((item) => String(item?.label || '').toLocaleLowerCase('id-ID').includes(keyword));
  }, [stockRows, search]);
  const { currentPage, setCurrentPage, totalPages, paginatedItems } = usePaginatedItems(filteredRows);

  return (
    <Card>
      <div className="section-head">
        <div>
          <h3>Stok Obat</h3>
          <p>Pantau jumlah stok dan tanggal kedaluwarsa obat yang perlu ditindaklanjuti.</p>
        </div>
      </div>

      <div className="search-row dashboard-table-filter-row">
        <Field label="Pencarian">
          <TextInput
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari nama obat"
          />
        </Field>
        <Field label="Filter">
          <SearchableSelect
            className="control"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="low">Hampir Habis</option>
            <option value="expiry">Hampir Kedaluwarsa</option>
          </SearchableSelect>
        </Field>
      </div>

      <div className="table-shell">
        <table className="data-table">
          <thead>
            <tr>
              <th>Nama Obat</th>
              <th>Nomor Batch</th>
              <th>Rute Pemberian</th>
              <th>Pabrik</th>
              {filter === 'expiry' ? (
                <>
                  <th>Tanggal Kedaluwarsa</th>
                  <th>Sisa Hari</th>
                </>
              ) : (
                <>
                  <th>Batas Minimum Stok</th>
                  <th>Sisa Stok</th>
                </>
              )}
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {paginatedItems.length ? paginatedItems.map((item) => (
              <tr key={`${item.id}-${item.batchNumber}-${item.expiryDate}`}>
                <td>{item.label}</td>
                <td>{item.batchNumber || '-'}</td>
                <td>{item.administrationRoute || '-'}</td>
                <td>{item.manufacturer || '-'}</td>
                {filter === 'expiry' ? (
                  <>
                    <td>{formatStockExpiryDate(item.expiryDate)}</td>
                    <td>{Number.isFinite(item.daysLeft) ? `${item.daysLeft} hari` : '-'}</td>
                  </>
                ) : (
                  <>
                    <td>{item.minStock} {item.unit}</td>
                    <td>{item.stockQty} {item.unit}</td>
                  </>
                )}
                <td>
                  <Badge tone={item.status === 'Kedaluwarsa' || item.status === 'Habis' ? 'danger' : 'warning'}>
                    {item.status}
                  </Badge>
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan={7}>
                  <div className="empty-table">
                    {search.trim()
                      ? 'Obat dengan nama tersebut tidak ditemukan pada filter ini.'
                      : filter === 'expiry'
                        ? 'Tidak ada stok obat yang hampir kedaluwarsa.'
                        : 'Tidak ada stok obat yang hampir habis.'}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <TablePagination
        currentPage={currentPage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
        ariaLabel="Navigasi tabel stok obat dashboard"
      />
    </Card>
  );
}
