export function Legend() {
  return (
    <section className="legend-panel" aria-label="Graph legend">
      <h2>Legend</h2>
      <div className="legend-list">
        <div className="legend-item">
          <span className="legend-node" />
          <span>Node color: domain or project</span>
        </div>
        <div className="legend-item">
          <span className="legend-line auto" />
          <span>Auto edge: shared tags</span>
        </div>
        <div className="legend-item">
          <span className="legend-line manual" />
          <span>Manual edge: explicit relation</span>
        </div>
        <div className="legend-item">
          <span className="legend-line contradiction" />
          <span>Contradiction: dashed red</span>
        </div>
        <div className="legend-item thickness">
          <span className="thin" />
          <span className="medium" />
          <span className="strong" />
          <span>Weight controls thickness</span>
        </div>
      </div>
    </section>
  );
}
