import { useEffect, useMemo, useRef, useState } from "react";
import cytoscape, { Core, ElementDefinition, LayoutOptions, StylesheetJson } from "cytoscape";
import { Map as MapIcon, Maximize2, Minus, Plus, X } from "lucide-react";

import type { FilteredGraph, GraphEdge, GraphNode, LayoutName } from "../types/graph";
import { Legend } from "./Legend";

interface GraphCanvasProps {
  graph: FilteredGraph;
  layoutName: LayoutName;
  fitSignal: number;
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
  onOpenPage: (url: string) => void;
}

export function GraphCanvas({
  graph,
  layoutName,
  fitSignal,
  selectedNodeId,
  onSelectNode,
  onOpenPage,
}: GraphCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const callbacksRef = useRef({ onSelectNode, onOpenPage });
  const [miniMapVisible, setMiniMapVisible] = useState(true);
  const elements = useMemo(() => toElements(graph.nodes, graph.edges), [graph.nodes, graph.edges]);

  useEffect(() => {
    callbacksRef.current = { onSelectNode, onOpenPage };
  }, [onSelectNode, onOpenPage]);

  useEffect(() => {
    if (!containerRef.current || cyRef.current) {
      return;
    }

    const cy = cytoscape({
      container: containerRef.current,
      minZoom: 0.12,
      maxZoom: 3,
      wheelSensitivity: 0.16,
      boxSelectionEnabled: false,
      style: graphStyles(),
    });

    let lastTapNodeId = "";
    let lastTapAt = 0;

    cy.on("tap", "node", (event) => {
      const node = event.target;
      const nodeId = node.id();
      const now = Date.now();
      if (nodeId === lastTapNodeId && now - lastTapAt < 320) {
        const url = node.data("url") as string;
        if (url) {
          callbacksRef.current.onOpenPage(url);
        }
      } else {
        callbacksRef.current.onSelectNode(nodeId);
      }
      lastTapNodeId = nodeId;
      lastTapAt = now;
    });

    cy.on("tap", (event) => {
      if (event.target === cy) {
        callbacksRef.current.onSelectNode(null);
      }
    });

    cy.on("mouseover", "node", (event) => {
      const node = event.target;
      cy.batch(() => {
        cy.elements().removeClass("hovered neighbor dimmed");
        cy.elements().addClass("dimmed");
        node.removeClass("dimmed").addClass("hovered");
        node.neighborhood().removeClass("dimmed").addClass("neighbor");
      });
    });

    cy.on("mouseout", "node", () => {
      cy.batch(() => {
        cy.elements().removeClass("hovered neighbor dimmed");
      });
    });

    const resizeObserver = new ResizeObserver(() => {
      cy.resize();
      cy.fit(undefined, 52);
    });
    resizeObserver.observe(containerRef.current);

    cyRef.current = cy;
    return () => {
      resizeObserver.disconnect();
      cy.destroy();
      cyRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) {
      return;
    }

    cy.batch(() => {
      cy.elements().remove();
      cy.add(elements);
      cy.elements().removeClass("hovered neighbor dimmed");
    });
    runLayout(cy, layoutName);
  }, [elements, layoutName]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) {
      return;
    }

    cy.batch(() => {
      cy.nodes().unselect();
      if (selectedNodeId) {
        const selected = cy.getElementById(selectedNodeId);
        if (selected.length > 0) {
          selected.select();
        }
      }
    });
  }, [selectedNodeId]);

  useEffect(() => {
    fitGraph(cyRef.current);
  }, [fitSignal]);

  return (
    <div className="graph-canvas-shell">
      <div ref={containerRef} className="graph-canvas" aria-label="Interactive Zettel graph" />
      <div className="graph-controls" aria-label="Zoom controls">
        <button className="control-button" onClick={() => zoomBy(cyRef.current, 1.16)} title="Zoom in" aria-label="Zoom in">
          <Plus size={14} />
        </button>
        <button className="control-button" onClick={() => zoomBy(cyRef.current, 0.86)} title="Zoom out" aria-label="Zoom out">
          <Minus size={14} />
        </button>
        <button className="control-button" onClick={() => fitGraph(cyRef.current)} title="Fit graph" aria-label="Fit graph">
          <Maximize2 size={14} />
        </button>
      </div>
      <button
        className={`minimap-toggle ${miniMapVisible ? "is-visible" : ""}`}
        onClick={() => setMiniMapVisible((value) => !value)}
        title={miniMapVisible ? "Hide minimap" : "Show minimap"}
        aria-label={miniMapVisible ? "Hide minimap" : "Show minimap"}
        aria-pressed={miniMapVisible}
      >
        {miniMapVisible ? <X size={14} /> : <MapIcon size={14} />}
      </button>
      {miniMapVisible && <MiniMap graph={graph} selectedNodeId={selectedNodeId} />}
      <Legend />
    </div>
  );
}

interface MiniMapPoint {
  id: string;
  label: string;
  x: number;
  y: number;
  size: number;
  selected: boolean;
}

interface MiniMapEdge {
  id: string;
  source: MiniMapPoint;
  target: MiniMapPoint;
  kind: GraphEdge["kind"];
}

function MiniMap({ graph, selectedNodeId }: { graph: FilteredGraph; selectedNodeId: string | null }) {
  const points = useMemo(
    () => buildMiniMapPoints(graph.nodes, selectedNodeId),
    [graph.nodes, selectedNodeId],
  );
  const edges = useMemo(
    () => buildMiniMapEdges(graph.edges, points),
    [graph.edges, points],
  );

  return (
    <aside className="minimap-panel" aria-label="Graph minimap">
      <div className="minimap-canvas">
        <svg className="minimap-edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {edges.map((edge) => (
            <line
              key={edge.id}
              className={`minimap-edge ${edge.kind}`}
              x1={edge.source.x}
              y1={edge.source.y}
              x2={edge.target.x}
              y2={edge.target.y}
            />
          ))}
        </svg>
        <div className="minimap-viewport" aria-hidden="true" />
        {points.map((point) => (
          <span
            key={point.id}
            className={`minimap-node ${point.selected ? "selected" : ""}`}
            style={{
              left: `${point.x}%`,
              top: `${point.y}%`,
              width: point.size,
              height: point.size,
            }}
            title={point.label}
          />
        ))}
      </div>
    </aside>
  );
}

function graphStyles(): StylesheetJson {
  return [
    {
      selector: "node",
      style: {
        "background-color": "#ffffff",
        "border-color": "data(color)",
        "border-opacity": 0.42,
        "border-width": 2.4,
        color: "#222222",
        "font-family": "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        "font-size": "data(fontSize)",
        height: "data(size)",
        label: "data(label)",
        "line-height": 1.22,
        "overlay-opacity": 0,
        "shadow-blur": 8,
        "shadow-color": "#000000",
        "shadow-offset-x": 0,
        "shadow-offset-y": 3,
        "shadow-opacity": 0.13,
        shape: "ellipse",
        "text-halign": "center",
        "text-max-width": "data(textWidth)",
        "text-valign": "center",
        "text-wrap": "wrap",
        "transition-duration": "170ms",
        "transition-property": "height, width, border-color, border-width, opacity, shadow-opacity",
        width: "data(size)",
      },
    },
    {
      selector: "node.hovered",
      style: {
        "border-color": "#12312b",
        "border-opacity": 1,
        "border-width": 3,
        height: "data(hoverSize)",
        "shadow-opacity": 0.18,
        width: "data(hoverSize)",
        "z-index": 20,
      },
    },
    {
      selector: "node.neighbor",
      style: {
        opacity: 1,
      },
    },
    {
      selector: "node:selected",
      style: {
        "border-color": "#12312b",
        "border-opacity": 1,
        "border-width": 4,
        "shadow-opacity": 0.2,
        "z-index": 30,
      },
    },
    {
      selector: "node.dimmed",
      style: {
        opacity: 0.24,
      },
    },
    {
      selector: "edge",
      style: {
        "curve-style": "bezier",
        "line-color": "#c9c9c5",
        "line-style": "solid",
        opacity: 0.68,
        "overlay-opacity": 0,
        "target-arrow-shape": "none",
        "transition-duration": "170ms",
        "transition-property": "line-color, opacity, width",
        width: "data(width)",
      },
    },
    {
      selector: "edge[kind = 'exact-tag']",
      style: {
        "line-color": "#c9c9c5",
      },
    },
    {
      selector: "edge[kind = 'hierarchical-tag']",
      style: {
        "line-color": "#8a6a2f",
        "line-style": "dashed",
      },
    },
    {
      selector: "edge[kind = 'related-tag']",
      style: {
        "line-color": "#7a6f9b",
        "line-style": "dotted",
        opacity: 0.58,
      },
    },
    {
      selector: "edge[kind = 'manual']",
      style: {
        "line-color": "#00693e",
        opacity: 0.92,
      },
    },
    {
      selector: "edge[kind = 'merged']",
      style: {
        "line-color": "#00693e",
        opacity: 0.9,
      },
    },
    {
      selector: "edge.contradiction",
      style: {
        "line-color": "#b42318",
        "line-style": "dashed",
      },
    },
    {
      selector: "edge.dimmed",
      style: {
        opacity: 0.12,
      },
    },
    {
      selector: "edge.neighbor",
      style: {
        opacity: 0.92,
        width: "data(activeWidth)",
      },
    },
  ] as StylesheetJson;
}

function buildMiniMapPoints(nodes: GraphNode[], selectedNodeId: string | null): MiniMapPoint[] {
  if (nodes.length === 0) {
    return [];
  }

  const columns = Math.max(1, Math.ceil(Math.sqrt(nodes.length)));
  const raw = nodes.map((node, index) => {
    const fallback = {
      x: index % columns,
      y: Math.floor(index / columns),
    };
    const position = node.position;
    const hasPosition =
      typeof position?.x === "number" &&
      Number.isFinite(position.x) &&
      typeof position?.y === "number" &&
      Number.isFinite(position.y);
    return {
      node,
      x: hasPosition ? position.x : fallback.x,
      y: hasPosition ? position.y : fallback.y,
    };
  });

  const xs = raw.map((item) => item.x);
  const ys = raw.map((item) => item.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const rangeX = Math.max(1, maxX - minX);
  const rangeY = Math.max(1, maxY - minY);
  const padding = 9;
  const scale = 100 - padding * 2;

  return raw.map(({ node, x, y }) => ({
    id: node.id,
    label: node.label,
    x: padding + ((x - minX) / rangeX) * scale,
    y: padding + ((y - minY) / rangeY) * scale,
    size: Math.max(5, Math.min(14, 6 + node.connection_count * 0.8)),
    selected: node.id === selectedNodeId,
  }));
}

function buildMiniMapEdges(edges: GraphEdge[], points: MiniMapPoint[]): MiniMapEdge[] {
  const pointById = new Map(points.map((point) => [point.id, point]));
  return edges
    .slice(0, 220)
    .flatMap((edge): MiniMapEdge[] => {
      const source = pointById.get(edge.source);
      const target = pointById.get(edge.target);
      if (!source || !target) {
        return [];
      }
      return [{ id: edge.id, source, target, kind: edge.kind }];
    });
}

function toElements(nodes: GraphNode[], edges: GraphEdge[]): ElementDefinition[] {
  const nodeElements: ElementDefinition[] = nodes.map((node) => {
    const size = Math.max(72, Math.min(142, node.size * 2.25));
    return {
      group: "nodes",
      data: {
        id: node.id,
        label: node.label,
        url: node.url,
        color: node.color || "#eaeaea",
        size,
        hoverSize: size + 8,
        fontSize: size > 126 ? 17 : size > 104 ? 15 : 13,
        textWidth: Math.max(54, size - 44),
      },
      position: node.position ?? undefined,
    };
  });

  const edgeElements: ElementDefinition[] = edges.map((edge) => {
    const width = edge.has_manual ? 2.4 : edge.strength === "thin" ? 1.2 : edge.strength === "medium" ? 1.8 : 2.6;
    return {
      group: "edges",
      data: {
        id: edge.id,
        source: edge.source,
        target: edge.target,
        kind: edge.kind,
        width,
        activeWidth: width + 1.4,
      },
      classes: edge.is_contradiction ? "contradiction" : undefined,
    };
  });

  return [...nodeElements, ...edgeElements];
}

function runLayout(cy: Core, layoutName: LayoutName) {
  const common: Partial<LayoutOptions> = {
    animate: true,
    animationDuration: 420,
    fit: true,
    padding: 64,
  };

  if (layoutName === "cose") {
    cy.layout({
      ...common,
      name: "cose",
      nodeRepulsion: 8500,
      idealEdgeLength: 150,
      edgeElasticity: 90,
      gravity: 0.14,
      numIter: 800,
    } as LayoutOptions).run();
    return;
  }

  cy.layout({
    ...common,
    name: layoutName,
  }).run();
}

function fitGraph(cy: Core | null) {
  if (!cy) {
    return;
  }
  cy.fit(undefined, 64);
}

function zoomBy(cy: Core | null, factor: number) {
  if (!cy) {
    return;
  }
  cy.zoom({
    level: cy.zoom() * factor,
    renderedPosition: {
      x: cy.width() / 2,
      y: cy.height() / 2,
    },
  });
}
