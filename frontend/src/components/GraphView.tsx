import { useEffect, useMemo, useRef } from "react";
import cytoscape, { Core, ElementDefinition, LayoutOptions } from "cytoscape";

import type { FilteredGraph, GraphEdge, GraphNode, LayoutName } from "../types/graph";

interface GraphViewProps {
  graph: FilteredGraph;
  layoutName: LayoutName;
  fitSignal: number;
  selectedNodeId: string | null;
  onSelectNode: (id: string | null) => void;
  onOpenPage: (url: string) => void;
}

export function GraphView({
  graph,
  layoutName,
  fitSignal,
  selectedNodeId,
  onSelectNode,
  onOpenPage,
}: GraphViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cyRef = useRef<Core | null>(null);
  const callbacksRef = useRef({ onSelectNode, onOpenPage });

  const elements = useMemo(() => toElements(graph.nodes, graph.edges), [graph]);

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
      wheelSensitivity: 0.18,
      boxSelectionEnabled: false,
      style: [
        {
          selector: "node",
          style: {
            "background-color": "data(color)",
            "border-color": "#ffffff",
            "border-width": 2,
            color: "#152033",
            "font-family": "Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
            "font-size": 12,
            height: "data(size)",
            label: "data(label)",
            "overlay-opacity": 0,
            "text-background-color": "#ffffff",
            "text-background-opacity": 0.86,
            "text-background-padding": "3px",
            "text-margin-y": 8,
            "text-max-width": "115px",
            "text-valign": "bottom",
            "text-wrap": "wrap",
            width: "data(size)",
          },
        },
        {
          selector: "node:selected",
          style: {
            "border-color": "#0f766e",
            "border-width": 4,
            "text-background-opacity": 1,
          },
        },
        {
          selector: "edge",
          style: {
            "curve-style": "bezier",
            "line-color": "#9ca3af",
            "line-style": "solid",
            opacity: 0.78,
            "overlay-opacity": 0,
            width: "data(width)",
          },
        },
        {
          selector: "edge[kind = 'manual']",
          style: {
            "line-color": "#2563eb",
            opacity: 0.92,
          },
        },
        {
          selector: "edge.contradiction",
          style: {
            "line-color": "#dc2626",
            "line-style": "dashed",
          },
        },
      ],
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

    const resizeObserver = new ResizeObserver(() => {
      cy.resize();
      cy.fit(undefined, 40);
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
    const cy = cyRef.current;
    if (!cy) {
      return;
    }
    cy.fit(undefined, 48);
  }, [fitSignal]);

  return <div ref={containerRef} className="graph-canvas" aria-label="Interactive Zettel graph" />;
}

function toElements(nodes: GraphNode[], edges: GraphEdge[]): ElementDefinition[] {
  const nodeElements: ElementDefinition[] = nodes.map((node) => ({
    group: "nodes",
    data: {
      id: node.id,
      label: node.label,
      url: node.url,
      color: node.color,
      size: node.size,
    },
    position: node.position ?? undefined,
  }));

  const edgeElements: ElementDefinition[] = edges.map((edge) => ({
    group: "edges",
    data: {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      kind: edge.kind,
      width: edge.strength === "thin" ? 1.2 : edge.strength === "medium" ? 2.6 : 5,
    },
    classes: edge.is_contradiction ? "contradiction" : undefined,
  }));

  return [...nodeElements, ...edgeElements];
}

function runLayout(cy: Core, layoutName: LayoutName) {
  const common: Partial<LayoutOptions> = {
    animate: true,
    animationDuration: 450,
    fit: true,
    padding: 48,
  };

  if (layoutName === "cose") {
    cy.layout({
      ...common,
      name: "cose",
      nodeRepulsion: 7500,
      idealEdgeLength: 120,
      edgeElasticity: 110,
      gravity: 0.18,
      numIter: 900,
    } as LayoutOptions).run();
    return;
  }

  cy.layout({
    ...common,
    name: layoutName,
  }).run();
}
