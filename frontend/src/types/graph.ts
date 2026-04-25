export type EdgeKind = "exact-tag" | "hierarchical-tag" | "related-tag" | "manual" | "merged";
export type EdgeStrength = "thin" | "medium" | "strong";
export type EdgeStyle = "solid" | "dashed" | "dotted";
export type LayoutName = "cose" | "circle" | "grid";

export interface TagNode {
  id: string;
  name: string;
  description: string;
  category: string | null;
  parent_ids: string[];
  child_ids: string[];
  related_ids: string[];
  weight: number;
  color: string | null;
}

export interface GraphPosition {
  x: number;
  y: number;
}

export interface GraphNode {
  id: string;
  label: string;
  url: string;
  tag_ids: string[];
  tag_names: string[];
  tag_categories: string[];
  tags: string[];
  confidence: number;
  type: string | null;
  domain: string[];
  status: string | null;
  project: string[];
  cluster: string[];
  color: string;
  size: number;
  connection_count: number;
  position: GraphPosition | null;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  weight: number;
  kind: EdgeKind;
  relation_type: string | null;
  edge_type: string;
  shared_tag_ids: string[];
  shared_tag_names: string[];
  shared_tags: string[];
  evidence_kinds: EdgeKind[];
  style: EdgeStyle;
  has_manual: boolean;
  strength: EdgeStrength;
  is_contradiction: boolean;
}

export interface GraphResponse {
  nodes: GraphNode[];
  edges: GraphEdge[];
  tags: TagNode[];
  generated_at: string;
  skipped_dense_tags: string[];
}

export interface RelatedNode {
  id: string;
  label: string;
  weight: number;
  kind: EdgeKind;
  edge_type: string;
}

export interface ZettelDetail {
  id: string;
  title: string;
  url: string;
  tag_ids: string[];
  tags: TagNode[];
  confidence: number;
  type: string | null;
  domain: string[];
  status: string | null;
  manual_links: string[];
  relation_type: string | null;
  project: string[];
  source: string[];
  cluster: string[];
  graph_x: number | null;
  graph_y: number | null;
  last_edited_time: string | null;
  related: RelatedNode[];
}

export interface SyncResult {
  synced_at: string;
  zettel_count: number;
  edge_count: number;
  skipped_dense_tags: string[];
}

export interface HealthResponse {
  status: string;
  notion_configured: boolean;
  oauth_configured: boolean;
  connected: boolean;
  selected_database_id: string | null;
  cache_ttl_seconds: number;
}

export interface NotionAuthStatus {
  oauth_configured: boolean;
  connected: boolean;
  workspace_id: string | null;
  workspace_name: string | null;
  selected_database_id: string | null;
  selected_database_title: string | null;
  selected_database_object: string | null;
  uses_static_token: boolean;
}

export interface NotionAuthUrlResponse {
  authorization_url: string;
}

export interface NotionDatabaseOption {
  id: string;
  title: string;
  url: string | null;
  object: string;
}

export interface SelectDatabaseRequest {
  database_id: string;
  title?: string | null;
  object?: string;
}

export interface SelectDatabaseResult {
  selected_database_id: string;
  selected_database_title: string | null;
  selected_database_object: string | null;
}

export interface FilterState {
  query: string;
  tag: string;
  tagCategory: string;
  domain: string;
  project: string;
  type: string;
  status: string;
  showAuto: boolean;
  showManual: boolean;
  showExact: boolean;
  showHierarchy: boolean;
  showRelated: boolean;
}

export interface FilterOptions {
  tags: string[];
  tagCategories: string[];
  domains: string[];
  projects: string[];
  types: string[];
  statuses: string[];
}

export interface FilteredGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}
