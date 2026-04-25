import { RefreshCw, Search, SlidersHorizontal } from "lucide-react";

import type { FilterOptions, FilterState } from "../types/graph";

interface FilterBarProps {
  filters: FilterState;
  options: FilterOptions;
  loading: boolean;
  syncStatus: string;
  visibleNodeCount: number;
  visibleEdgeCount: number;
  totalNodeCount: number;
  totalEdgeCount: number;
  onChange: (filters: FilterState) => void;
  onSync: () => void;
}

export function FilterBar({
  filters,
  options,
  loading,
  syncStatus,
  visibleNodeCount,
  visibleEdgeCount,
  totalNodeCount,
  totalEdgeCount,
  onChange,
  onSync,
}: FilterBarProps) {
  const update = (patch: Partial<FilterState>) => onChange({ ...filters, ...patch });

  return (
    <aside className="filter-panel" aria-label="Graph filters">
      <div className="panel-heading">
        <SlidersHorizontal size={18} />
        <h2>Filters</h2>
      </div>

      <label className="field search-field">
        <span>Search</span>
        <div className="input-with-icon">
          <Search size={16} />
          <input
            value={filters.query}
            placeholder="Title, tag, type, domain"
            onChange={(event) => update({ query: event.target.value })}
          />
        </div>
      </label>

      <label className="field">
        <span>Tag</span>
        <select value={filters.tag} onChange={(event) => update({ tag: event.target.value })}>
          <option value="">All tags</option>
          {options.tags.map((tag) => (
            <option key={tag} value={tag}>
              {tag}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Domain</span>
        <select value={filters.domain} onChange={(event) => update({ domain: event.target.value })}>
          <option value="">All domains</option>
          {options.domains.map((domain) => (
            <option key={domain} value={domain}>
              {domain}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Type</span>
        <select value={filters.type} onChange={(event) => update({ type: event.target.value })}>
          <option value="">All types</option>
          {options.types.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Status</span>
        <select value={filters.status} onChange={(event) => update({ status: event.target.value })}>
          <option value="">All statuses</option>
          {options.statuses.map((status) => (
            <option key={status} value={status}>
              {status}
            </option>
          ))}
        </select>
      </label>

      <div className="toggle-row" aria-label="Edge visibility">
        <label className="toggle">
          <input
            type="checkbox"
            checked={filters.showAuto}
            onChange={(event) => update({ showAuto: event.target.checked })}
          />
          <span>Auto</span>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={filters.showManual}
            onChange={(event) => update({ showManual: event.target.checked })}
          />
          <span>Manual</span>
        </label>
      </div>

      <div className="stats-strip">
        <span>{visibleNodeCount} / {totalNodeCount} nodes</span>
        <span>{visibleEdgeCount} / {totalEdgeCount} edges</span>
      </div>

      <button className="button primary-button" onClick={onSync} disabled={loading}>
        <RefreshCw size={16} className={loading ? "spin" : ""} />
        <span>Sync</span>
      </button>

      {syncStatus && <p className="sync-status">{syncStatus}</p>}
    </aside>
  );
}
