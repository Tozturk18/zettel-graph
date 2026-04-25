import { CircleDot, Grid3X3, Maximize2, Network } from "lucide-react";

import type { LayoutName } from "../types/graph";

interface ToolbarProps {
  layoutName: LayoutName;
  onLayoutChange: (layoutName: LayoutName) => void;
  onFit: () => void;
}

export function Toolbar({ layoutName, onLayoutChange, onFit }: ToolbarProps) {
  return (
    <div className="graph-toolbar" aria-label="Graph controls">
      <div className="segmented-control">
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
      <button className="icon-button" onClick={onFit} title="Fit graph" aria-label="Fit graph">
        <Maximize2 size={16} />
      </button>
    </div>
  );
}
