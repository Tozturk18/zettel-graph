import { CircleDot, Grid3X3, Maximize2, Network, RefreshCw } from "lucide-react";

import type { LayoutName } from "../types/graph";

interface ToolbarProps {
  layoutName: LayoutName;
  loading: boolean;
  onLayoutChange: (layoutName: LayoutName) => void;
  onFit: () => void;
  onSync: () => void;
}

export function Toolbar({ layoutName, loading, onLayoutChange, onFit, onSync }: ToolbarProps) {
  return (
    <div className="graph-toolbar" aria-label="Graph controls">
      <div className="segmented-control" aria-label="Layout">
        <button
          className={layoutName === "cose" ? "active" : ""}
          onClick={() => onLayoutChange("cose")}
          title="Force layout"
          aria-label="Force layout"
        >
          <Network size={16} />
        </button>
        <button
          className={layoutName === "circle" ? "active" : ""}
          onClick={() => onLayoutChange("circle")}
          title="Circle layout"
          aria-label="Circle layout"
        >
          <CircleDot size={16} />
        </button>
        <button
          className={layoutName === "grid" ? "active" : ""}
          onClick={() => onLayoutChange("grid")}
          title="Grid layout"
          aria-label="Grid layout"
        >
          <Grid3X3 size={16} />
        </button>
      </div>
      <button className="button subtle-button" onClick={onFit}>
        <Maximize2 size={15} />
        <span>Reset View</span>
      </button>
      <button className="button primary-button" onClick={onSync} disabled={loading}>
        <RefreshCw size={15} className={loading ? "spin" : ""} />
        <span>Sync</span>
      </button>
    </div>
  );
}
