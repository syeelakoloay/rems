/**
 * Menampilkan grafik ringkasan Admin dengan isi yang sama seperti dashboard Apoteker.
 */
import { Card } from '../ui/Card';
import { SearchableSelect } from '../ui/Field';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { ChartEmptyState } from '../ui/ChartEmptyState';
import { StockAlertBarChart } from '../overview/StockAlertBarChart';

export function AdminDashboardCharts(props) {
  const {
    period,
    setPeriod,
    redeemedSeries,
    transactionChartRef,
    hasChartData,
    stockFilter,
    setStockFilter,
    stockSeries,
    stockChartRef,
  } = props;

  return (
    <div className="dashboard-chart-grid">
      <Card>
        <div className="section-head">
          <div>
            <h3>Resep Ditebus</h3>
            <p>Tren resep yang ditebus.</p>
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
        <div className="chart-shell" ref={transactionChartRef}>
          {hasChartData(redeemedSeries) ? (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={redeemedSeries} margin={{ right: 60, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="label" />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Line type="monotone" dataKey="value" stroke="#176f83" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <ChartEmptyState message="Belum ada resep yang ditebus pada periode ini." />
          )}
        </div>
      </Card>

      <StockAlertBarChart
        stockFilter={stockFilter}
        setStockFilter={setStockFilter}
        stockSeries={stockSeries}
        chartRef={stockChartRef}
      />
    </div>
  );
}
