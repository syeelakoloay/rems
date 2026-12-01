/**
 * Menampilkan grafik ringkasan pada dashboard sesuai data dan peran pengguna.
 */
import { Card } from '../ui/Card';
import { SearchableSelect } from '../ui/Field';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ChartEmptyState } from '../ui/ChartEmptyState';
import { StockAlertBarChart } from './StockAlertBarChart';

/** Merender grafik dashboard dan menghubungkan data serta filter periode dengan tampilannya. */
export function DashboardCharts(props) {
  const {
    role,
    period,
    setPeriod,
    hasChartData,
    redeemedSeries,
    series,
    medicineSeries,
    stockFilter,
    setStockFilter,
    stockSeries,
  } = props;
  const lineSeries = role === 'pharmacy' ? redeemedSeries : series;

  return (
    <div className="dashboard-chart-grid">
      <Card>
        <div className="section-head">
          <div>
            <h3>{role === 'pharmacy' ? 'Resep Ditebus' : 'Resep Dibuat'}</h3>
            <p>{role === 'pharmacy' ? 'Tren resep yang ditebus.' : 'Tren resep yang dibuat.'}</p>
          </div>
          <SearchableSelect
            className="control control-compact"
            wrapperClassName="chart-filter-dropdown"
            value={period}
            onChange={(event) => setPeriod(event.target.value)}
          >
            <option value="day">Hari</option>
            <option value="week">Minggu</option>
            <option value="month">Bulan</option>
            <option value="year">Tahun</option>
          </SearchableSelect>
        </div>

        <div className="chart-shell">
          {hasChartData(lineSeries) ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={lineSeries} margin={{ right: 60, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="value" stroke="#176f83" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <ChartEmptyState message={role === 'pharmacy'
              ? 'Belum ada resep yang ditebus pada periode ini.'
              : 'Belum ada resep yang dibuat pada periode ini.'} />
          )}
        </div>
      </Card>

      {role === 'doctor' ? (
        <Card>
          <div className="section-head">
            <div>
              <h3>Tren Obat</h3>
              <p>Obat yang paling sering diresepkan.</p>
            </div>
          </div>
          <div className="chart-shell">
            {hasChartData(medicineSeries) ? (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={medicineSeries} margin={{ right: 40, left: 0, top: 10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" interval={0} angle={-15} textAnchor="end" height={60} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#176f83" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ChartEmptyState message="Belum ada data obat yang diresepkan." />
            )}
          </div>
        </Card>
      ) : null}

      {role === 'pharmacy' ? (
        <StockAlertBarChart
          stockFilter={stockFilter}
          setStockFilter={setStockFilter}
          stockSeries={stockSeries}
        />
      ) : null}
    </div>
  );
}
