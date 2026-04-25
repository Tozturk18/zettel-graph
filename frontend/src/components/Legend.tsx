export function Legend() {
  return (
    <section className="legend-panel" aria-label="Graph legend">
      <h2>Legend</h2>
      <div className="legend-list">
        <LegendRow className="exact" label="Exact tag" />
        <LegendRow className="hierarchy" label="Parent/child" />
        <LegendRow className="related" label="Related tag" />
        <LegendRow className="manual" label="Manual link" />
        <LegendRow className="contradiction" label="Contradiction" />
        <div className="legend-item">
          <span className="legend-node" />
          <span>Note size = connections</span>
        </div>
      </div>
    </section>
  );
}

function LegendRow({ className, label }: { className: string; label: string }) {
  return (
    <div className="legend-item">
      <span className={`legend-line ${className}`} />
      <span>{label}</span>
    </div>
  );
}
