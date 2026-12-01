/**
 * Menampilkan grafik stok obat dengan skala kedaluwarsa per bulan dan detail batch pada tooltip.
 */
import { Card } from '../ui/Card';
import { SearchableSelect } from '../ui/Field';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ChartEmptyState } from '../ui/ChartEmptyState';

export function StockAlertBarChart({ stockFilter, setStockFilter, stockSeries, chartRef }) {
  return (
    <Card>
      <div className="section-head">
        <div>
          <h3>Stok Obat</h3>
          <p>Stok yang perlu ditindaklanjuti.</p>
        </div>
        <SearchableSelect
          className="control control-compact"
          wrapperClassName="chart-filter-dropdown"
          value={stockFilter}
          onChange={(event) => setStockFilter(event.target.value)}
        >
          <option value="low">Hampir Habis</option>
          <option value="expiry">Hampir Kedaluwarsa</option>
        </SearchableSelect>
      </div>

      <div className="chart-shell" ref={chartRef}>
        {stockSeries.length === 0 ? (
          <ChartEmptyState
            message={stockFilter === 'expiry'
              ? 'Tidak ada stok obat yang hampir kedaluwarsa.'
              : 'Tidak ada stok obat yang hampir habis.'}
          />
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              data={stockSeries}
              layout="vertical"
              margin={{ top: 8, right: 32, bottom: 8, left: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={stockFilter === 'expiry'}
                tickFormatter={(value) => (stockFilter === 'expiry'
                  ? `${Number(value).toLocaleString('id-ID', { maximumFractionDigits: 1 })} bulan`
                  : value)}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={128}
                tick={{ fontSize: 11 }}
                interval={0}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const item = payload[0]?.payload;
                  if (!item) return null;

                  return (
                    <div style={{
                      background: 'rgba(255, 255, 255, 0.96)',
                      border: '1px solid rgba(148, 163, 184, 0.22)',
                      borderRadius: '12px',
                      padding: '10px 12px',
                      boxShadow: '0 8px 24px rgba(15, 23, 42, 0.10)',
                    }}>
                      <div style={{ fontWeight: 700, color: 'var(--text-primary, #0f172a)', lineHeight: 1.3 }}>
                        {item.label || '-'}
                      </div>
                      {stockFilter === 'expiry' ? (
                        <>
                          <div style={{ marginTop: '8px', fontSize: '0.82rem', color: 'var(--text-primary, #0f172a)' }}>
                            Nomor Batch: {item.batchNumber || '-'}
                          </div>
                          <div style={{ marginTop: '4px', fontSize: '0.82rem', color: 'var(--text-primary, #0f172a)' }}>
                            Sisa Hari: {Number.isFinite(item.daysLeft) ? `${item.daysLeft} hari` : '-'}
                          </div>
                        </>
                      ) : (
                        <>
                          <div style={{ marginTop: '8px', fontSize: '0.82rem', color: 'var(--text-primary, #0f172a)' }}>
                            Nomor Batch: {item.batchNumber || '-'}
                          </div>
                          <div style={{ marginTop: '4px', fontSize: '0.82rem', color: 'var(--text-primary, #0f172a)' }}>
                            Sisa Stok: {item.stockQty} {item.unit || ''}
                          </div>
                        </>
                      )}
                    </div>
                  );
                }}
              />
              <Bar dataKey="value" fill="#176f83" radius={[0, 8, 8, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}
