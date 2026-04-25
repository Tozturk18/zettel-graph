import { Network, RotateCcw, Search, SlidersHorizontal } from "lucide-react";

import type { FilterOptions, FilterState, NotionAuthStatus, NotionDatabaseOption } from "../types/graph";
import { AuthPanel } from "./AuthPanel";

interface SidebarProps {
  authStatus: NotionAuthStatus | null;
  databases: NotionDatabaseOption[];
  authLoading: boolean;
  filters: FilterState;
  options: FilterOptions;
  loading: boolean;
  syncStatus: string;
  visibleNodeCount: number;
  visibleEdgeCount: number;
  totalNodeCount: number;
  totalEdgeCount: number;
  onConnectNotion: () => void;
  onRefreshDatabases: () => void;
  onSelectDatabase: (databaseId: string) => void;
  onDisconnectNotion: () => void;
  onFilterChange: (filters: FilterState) => void;
  onClearFilters: () => void;
}

export function Sidebar({
  authStatus,
  databases,
  authLoading,
  filters,
  options,
  loading,
  syncStatus,
  visibleNodeCount,
  visibleEdgeCount,
  totalNodeCount,
  totalEdgeCount,
  onConnectNotion,
  onRefreshDatabases,
  onSelectDatabase,
  onDisconnectNotion,
  onFilterChange,
  onClearFilters,
}: SidebarProps) {
  const update = (patch: Partial<FilterState>) => onFilterChange({ ...filters, ...patch });

  return (
    <aside className="sidebar" aria-label="Graph sidebar">
      <div className="sidebar-header">
        <div className="brand-mark">
          <Network size={18} />
        </div>
        <h1>Zettel Graph</h1>
      </div>

      <label className="search-control" aria-label="Search notes">
        <Search size={16} />
        <input
          value={filters.query}
          placeholder="Search notes..."
          onChange={(event) => update({ query: event.target.value })}
        />
      </label>

      <AuthPanel
        status={authStatus}
        databases={databases}
        loading={authLoading}
        onConnect={onConnectNotion}
        onRefreshDatabases={onRefreshDatabases}
        onSelectDatabase={onSelectDatabase}
        onDisconnect={onDisconnectNotion}
      />

      <section className="sidebar-section filters-section">
        <div className="section-heading">
          <span>Filters</span>
          <SlidersHorizontal size={14} />
        </div>

        <FilterSelect
          label="Tag"
          value={filters.tag}
          emptyLabel="All tags"
          values={options.tags}
          onChange={(value) => update({ tag: value })}
        />
        <FilterSelect
          label="Category"
          value={filters.tagCategory}
          emptyLabel="All categories"
          values={options.tagCategories}
          onChange={(value) => update({ tagCategory: value })}
        />
        <FilterSelect
          label="Domain"
          value={filters.domain}
          emptyLabel="All domains"
          values={options.domains}
          onChange={(value) => update({ domain: value })}
        />
        <FilterSelect
          label="Project"
          value={filters.project}
          emptyLabel="All projects"
          values={options.projects}
          onChange={(value) => update({ project: value })}
        />
        <FilterSelect
          label="Type"
          value={filters.type}
          emptyLabel="All types"
          values={options.types}
          onChange={(value) => update({ type: value })}
        />
        <FilterSelect
          label="Status"
          value={filters.status}
          emptyLabel="All statuses"
          values={options.statuses}
          onChange={(value) => update({ status: value })}
        />

        <button className="button subtle-button" onClick={onClearFilters}>
          <RotateCcw size={15} />
          <span>Clear Filters</span>
        </button>
      </section>

      <section className="sidebar-section edge-section">
        <div className="section-heading">
          <span>Edges</span>
        </div>
        <ToggleSwitch
          label="Exact tags"
          checked={filters.showExact}
          onChange={(checked) => update({ showExact: checked })}
        />
        <ToggleSwitch
          label="Hierarchy"
          checked={filters.showHierarchy}
          onChange={(checked) => update({ showHierarchy: checked })}
        />
        <ToggleSwitch
          label="Related"
          checked={filters.showRelated}
          onChange={(checked) => update({ showRelated: checked })}
        />
        <ToggleSwitch
          label="Manual"
          checked={filters.showManual}
          onChange={(checked) => update({ showManual: checked })}
        />
      </section>

      <div className="sidebar-footer">
        <div className="stats-grid">
          <span>{visibleNodeCount} / {totalNodeCount} notes</span>
          <span>{visibleEdgeCount} / {totalEdgeCount} edges</span>
        </div>
        {syncStatus && <p className="sync-status">{loading ? "Working..." : syncStatus}</p>}
      </div>
    </aside>
  );
}

function FilterSelect({
  label,
  value,
  emptyLabel,
  values,
  onChange,
}: {
  label: string;
  value: string;
  emptyLabel: string;
  values: string[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{emptyLabel}</option>
        {values.map((item) => (
          <option key={item} value={item}>
            {item}
          </option>
        ))}
      </select>
    </label>
  );
}

function ToggleSwitch({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="switch-row">
      <span>{label}</span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch-track" aria-hidden="true">
        <span className="switch-thumb" />
      </span>
    </label>
  );
}
