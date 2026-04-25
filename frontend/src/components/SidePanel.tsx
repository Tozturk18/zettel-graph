import { ExternalLink } from "lucide-react";

import type { GraphEdge, GraphNode } from "../types/graph";

interface RelatedView {
  node: GraphNode;
  edge: GraphEdge;
}

interface SidePanelProps {
  selectedNode: GraphNode | null;
  related: RelatedView[];
  onSelectNode: (id: string) => void;
  onOpenPage: (url: string) => void;
}

export function SidePanel({ selectedNode, related, onSelectNode, onOpenPage }: SidePanelProps) {
  if (!selectedNode) {
    return (
      <aside className="detail-panel empty" aria-label="Zettel details">
        <h2>Details</h2>
        <p>Select a node to inspect the Zettel and its strongest links.</p>
      </aside>
    );
  }

  return (
    <aside className="detail-panel" aria-label="Zettel details">
      <div className="detail-heading">
        <h2>{selectedNode.label}</h2>
        {selectedNode.url && (
          <button
            className="icon-button"
            onClick={() => onOpenPage(selectedNode.url)}
            title="Open in Notion"
            aria-label="Open in Notion"
          >
            <ExternalLink size={16} />
          </button>
        )}
      </div>

      <div className="detail-meta">
        <span>Confidence {selectedNode.confidence}/5</span>
        <span>{selectedNode.connection_count} links</span>
      </div>

      <InfoList label="Tags" values={selectedNode.tags} />
      <InfoList label="Domain" values={selectedNode.domain} />
      <InfoList label="Project" values={selectedNode.project} />

      {selectedNode.type && (
        <div className="detail-row">
          <span>Type</span>
          <strong>{selectedNode.type}</strong>
        </div>
      )}

      {selectedNode.status && (
        <div className="detail-row">
          <span>Status</span>
          <strong>{selectedNode.status}</strong>
        </div>
      )}

      <section className="related-section">
        <h3>Related</h3>
        <div className="related-list">
          {related.length === 0 && <p>No visible related nodes.</p>}
          {related.slice(0, 18).map(({ node, edge }) => (
            <button
              key={`${edge.id}:${node.id}`}
              className="related-item"
              onClick={() => onSelectNode(node.id)}
            >
              <span className="related-title">{node.label}</span>
              <span className={`edge-pill ${edge.kind}`}>
                {edge.kind} {Math.round(edge.weight * 100)}%
              </span>
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
}

function InfoList({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) {
    return null;
  }

  return (
    <section className="chip-section">
      <h3>{label}</h3>
      <div className="chip-list">
        {values.map((value) => (
          <span className="chip" key={value}>
            {value}
          </span>
        ))}
      </div>
    </section>
  );
}
