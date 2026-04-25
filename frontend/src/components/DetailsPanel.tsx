import { ChevronLeft, ExternalLink, Link2, X } from "lucide-react";

import type { GraphEdge, GraphNode, TagNode } from "../types/graph";

interface RelatedView {
  node: GraphNode;
  edge: GraphEdge;
}

interface DetailsPanelProps {
  selectedNode: GraphNode | null;
  selectedTags: TagNode[];
  related: RelatedView[];
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onSelectNode: (id: string) => void;
  onOpenPage: (url: string) => void;
}

export function DetailsPanel({
  selectedNode,
  selectedTags,
  related,
  collapsed,
  onToggleCollapsed,
  onSelectNode,
  onOpenPage,
}: DetailsPanelProps) {
  if (collapsed) {
    return (
      <button
        className="details-floating-tab"
        onClick={onToggleCollapsed}
        title="Show details"
        aria-label="Show details"
      >
        <ChevronLeft size={16} />
        <span>Details</span>
      </button>
    );
  }

  if (!selectedNode) {
    return (
      <aside className="details-panel empty" aria-label="Zettel details">
        <div className="details-header">
          <div>
            <p className="section-label">Details</p>
            <h2>No note selected</h2>
          </div>
          <button
            className="icon-button"
            onClick={onToggleCollapsed}
            title="Collapse details"
            aria-label="Collapse details"
          >
            <X size={16} />
          </button>
        </div>
        <p className="muted-copy">Select a graph node to inspect its metadata and strongest visible relations.</p>
      </aside>
    );
  }

  return (
    <aside className="details-panel" aria-label="Zettel details">
      <div className="details-header">
        <div>
          <p className="section-label">Zettel</p>
          <h2>{selectedNode.label}</h2>
        </div>
        <button
          className="icon-button"
          onClick={onToggleCollapsed}
          title="Collapse details"
          aria-label="Collapse details"
        >
          <X size={16} />
        </button>
      </div>

      <div className="detail-actions">
        {selectedNode.url && (
          <button className="button primary-button" onClick={() => onOpenPage(selectedNode.url)}>
            <ExternalLink size={15} />
            <span>Open in Notion</span>
          </button>
        )}
        <button className="button subtle-button" disabled title="Create Link">
          <Link2 size={15} />
          <span>Create Link</span>
        </button>
      </div>

      <section className="detail-preview">
        <p>{buildPreview(selectedNode)}</p>
      </section>

      <TagList tags={selectedTags} fallbackNames={selectedNode.tag_names.length ? selectedNode.tag_names : selectedNode.tags} />

      <section className="metadata-grid" aria-label="Zettel metadata">
        <MetaValue label="Type" value={selectedNode.type} />
        <MetaValue label="Status" value={selectedNode.status} />
        <MetaValue label="Confidence" value={`${selectedNode.confidence}/5`} />
        <MetaList label="Domain" values={selectedNode.domain} />
        <MetaList label="Project" values={selectedNode.project} />
        <MetaList label="Categories" values={selectedNode.tag_categories} />
      </section>

      <section className="related-section">
        <div className="section-heading">
          <span>Related Zettels</span>
        </div>
        <div className="related-list">
          {related.length === 0 && <p>No visible related notes.</p>}
          {related.slice(0, 18).map(({ node, edge }) => (
            <button
              key={`${edge.id}:${node.id}`}
              className="related-item"
              onClick={() => onSelectNode(node.id)}
              title={edge.shared_tag_names.length ? `Tags: ${edge.shared_tag_names.join(", ")}` : edge.edge_type}
            >
              <span className="related-title">{node.label}</span>
              <span className={`edge-pill ${edge.has_manual ? "manual" : edge.kind}`}>
                {edgeLabel(edge)} {Math.round(edge.weight * 100)}%
              </span>
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
}

function TagList({ tags, fallbackNames }: { tags: TagNode[]; fallbackNames: string[] }) {
  const namesWithoutMetadata = fallbackNames.filter((name) => !tags.some((tag) => tag.name === name));
  if (tags.length === 0 && namesWithoutMetadata.length === 0) {
    return null;
  }

  return (
    <section className="tag-section">
      <div className="section-heading">
        <span>Tags</span>
      </div>
      <div className="chip-list">
        {tags.map((tag) => (
          <span
            className="chip tag-chip"
            key={tag.id}
            title={tag.description || tag.category || tag.name}
          >
            <span>{tag.name}</span>
            {tag.category && <small>{tag.category}</small>}
          </span>
        ))}
        {namesWithoutMetadata.map((name) => (
          <span className="chip" key={name}>
            {name}
          </span>
        ))}
      </div>
    </section>
  );
}

function MetaValue({ label, value }: { label: string; value: string | null }) {
  if (!value) {
    return null;
  }
  return (
    <div className="meta-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function MetaList({ label, values }: { label: string; values: string[] }) {
  if (values.length === 0) {
    return null;
  }
  return <MetaValue label={label} value={values.join(", ")} />;
}

function buildPreview(node: GraphNode) {
  const tag = node.tag_names[0] || node.tags[0];
  const topic = tag ? `Tagged with ${tag}` : "No tag metadata yet";
  const domain = node.domain[0] ? ` in ${node.domain[0]}` : "";
  return `${topic}${domain}. ${node.connection_count} visible relation${node.connection_count === 1 ? "" : "s"}.`;
}

function edgeLabel(edge: GraphEdge) {
  if (edge.kind === "merged") {
    return "merged";
  }
  if (edge.kind === "exact-tag") {
    return "exact";
  }
  if (edge.kind === "hierarchical-tag") {
    return "hierarchy";
  }
  if (edge.kind === "related-tag") {
    return "related";
  }
  return "manual";
}
