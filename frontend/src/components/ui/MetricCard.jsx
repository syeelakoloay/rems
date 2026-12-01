/** Menampilkan metrik dashboard dengan ikon, label, dan nilai yang konsisten. */
export function MetricCard({ icon: Icon, label, value }) {
  return (
    <div className="metric-card metric-blue">
      <div className="metric-icon">
        <Icon size={18} />
      </div>
      <div className="metric-content">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}
