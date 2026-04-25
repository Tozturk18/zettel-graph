import { useCallback, useEffect, useMemo, useState } from "react";

import { graphApi } from "./api/graph";
import { DetailsPanel } from "./components/DetailsPanel";
import { GraphCanvas } from "./components/GraphCanvas";
import { Sidebar } from "./components/Sidebar";
import { Toolbar } from "./components/Toolbar";
import type {
  EdgeKind,
  FilterOptions,
  FilterState,
  FilteredGraph,
  GraphEdge,
  GraphNode,
  GraphResponse,
  LayoutName,
  NotionAuthStatus,
  NotionDatabaseOption,
  TagNode,
} from "./types/graph";

const defaultFilters: FilterState = {
  query: "",
  tag: "",
  tagCategory: "",
  domain: "",
  project: "",
  type: "",
  status: "",
  showAuto: true,
  showManual: true,
  showExact: true,
  showHierarchy: true,
  showRelated: true,
};

export default function App() {
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [detailsCollapsed, setDetailsCollapsed] = useState(true);
  const [layoutName, setLayoutName] = useState<LayoutName>("cose");
  const [fitSignal, setFitSignal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState("");
  const [authStatus, setAuthStatus] = useState<NotionAuthStatus | null>(null);
  const [databases, setDatabases] = useState<NotionDatabaseOption[]>([]);

  const loadDatabases = useCallback(async () => {
    setAuthLoading(true);
    setError(null);
    try {
      const response = await graphApi.notionDatabases();
      setDatabases(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load Notion databases.");
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const initialize = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = await graphApi.authStatus();
      setAuthStatus(status);
      if (status.connected) {
        void loadDatabases();
      }
      if (status.connected && status.selected_database_id) {
        const response = await graphApi.graph();
        setGraph(response);
        setSyncStatus(`Loaded ${response.nodes.length} zettels`);
      } else {
        setGraph(null);
        setSyncStatus(status.connected ? "Choose a database" : "Connect Notion");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to initialize app.");
    } finally {
      setLoading(false);
    }
  }, [loadDatabases]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const authResult = params.get("notion_auth");
    const authError = params.get("notion_error");
    if (authResult || authError) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
    void initialize().then(() => {
      if (authResult === "connected") {
        setSyncStatus("Notion connected. Choose a database.");
      }
      if (authError) {
        setError(`Notion authorization failed: ${authError}`);
      }
    });
  }, [initialize]);

  const connectNotion = useCallback(async () => {
    setAuthLoading(true);
    setError(null);
    try {
      const response = await graphApi.notionAuthUrl();
      window.location.assign(response.authorization_url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start Notion authorization.");
      setAuthLoading(false);
    }
  }, []);

  const selectDatabase = useCallback(
    async (databaseId: string) => {
      if (!databaseId) {
        return;
      }
      const database = databases.find((item) => item.id === databaseId);
      setAuthLoading(true);
      setError(null);
      try {
        const result = await graphApi.selectNotionDatabase({
          database_id: databaseId,
          title: database?.title,
          object: database?.object ?? "database",
        });
        const status = await graphApi.authStatus();
        setAuthStatus(status);
        setGraph(null);
        setSelectedNodeId(null);
        setSyncStatus(`${result.selected_database_title || "Database"} selected. Sync Notion.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unable to select database.");
      } finally {
        setAuthLoading(false);
      }
    },
    [databases],
  );

  const disconnectNotion = useCallback(async () => {
    setAuthLoading(true);
    setError(null);
    try {
      const status = await graphApi.disconnectNotion();
      setAuthStatus(status);
      setDatabases([]);
      setGraph(null);
      setSelectedNodeId(null);
      setSyncStatus("Notion disconnected");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to disconnect Notion.");
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const syncGraph = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSyncStatus("Syncing Notion");
    try {
      const result = await graphApi.sync();
      const response = await graphApi.graph();
      setGraph(response);
      setSyncStatus(`Synced ${result.zettel_count} zettels and ${result.edge_count} edges`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed.");
      setSyncStatus("");
    } finally {
      setLoading(false);
    }
  }, []);

  const options = useMemo(() => buildFilterOptions(graph), [graph]);
  const filteredGraph = useMemo(() => filterGraph(graph, filters), [graph, filters]);
  const selectedNode = useMemo(
    () => graph?.nodes.find((node) => node.id === selectedNodeId) ?? null,
    [graph, selectedNodeId],
  );
  const selectedTags = useMemo(
    () => buildSelectedTags(graph, selectedNode),
    [graph, selectedNode],
  );
  const related = useMemo(
    () => buildRelatedNodes(graph, selectedNodeId),
    [graph, selectedNodeId],
  );

  useEffect(() => {
    if (selectedNodeId) {
      setDetailsCollapsed(false);
    }
  }, [selectedNodeId]);

  useEffect(() => {
    if (!selectedNodeId) {
      return;
    }
    const stillVisible = filteredGraph.nodes.some((node) => node.id === selectedNodeId);
    if (!stillVisible) {
      setSelectedNodeId(null);
    }
  }, [filteredGraph.nodes, selectedNodeId]);

  const openPage = useCallback((url: string) => {
    window.open(url, "_blank", "noopener,noreferrer");
  }, []);

  return (
    <div className={`app-shell ${detailsCollapsed ? "details-is-collapsed" : ""}`}>
      <Sidebar
        authStatus={authStatus}
        databases={databases}
        authLoading={authLoading}
        filters={filters}
        options={options}
        loading={loading}
        syncStatus={syncStatus}
        visibleNodeCount={filteredGraph.nodes.length}
        visibleEdgeCount={filteredGraph.edges.length}
        totalNodeCount={graph?.nodes.length ?? 0}
        totalEdgeCount={graph?.edges.length ?? 0}
        onConnectNotion={connectNotion}
        onRefreshDatabases={loadDatabases}
        onSelectDatabase={selectDatabase}
        onDisconnectNotion={disconnectNotion}
        onFilterChange={setFilters}
        onClearFilters={() => setFilters(defaultFilters)}
      />

      <main className="graph-workspace" aria-busy={loading}>
        <Toolbar
          layoutName={layoutName}
          loading={loading}
          onLayoutChange={setLayoutName}
          onFit={() => setFitSignal((value) => value + 1)}
          onSync={syncGraph}
        />
        {error && <div className="error-banner">{error}</div>}
        {!graph && !error && <div className="loading-state">Loading graph</div>}
        {graph && (
          <GraphCanvas
            graph={filteredGraph}
            layoutName={layoutName}
            fitSignal={fitSignal}
            selectedNodeId={selectedNodeId}
            onSelectNode={setSelectedNodeId}
            onOpenPage={openPage}
          />
        )}
      </main>

      <DetailsPanel
        selectedNode={selectedNode}
        selectedTags={selectedTags}
        related={related}
        collapsed={detailsCollapsed}
        onToggleCollapsed={() => setDetailsCollapsed((value) => !value)}
        onSelectNode={setSelectedNodeId}
        onOpenPage={openPage}
      />
    </div>
  );
}

function buildFilterOptions(graph: GraphResponse | null): FilterOptions {
  if (!graph) {
    return { tags: [], tagCategories: [], domains: [], projects: [], types: [], statuses: [] };
  }

  return {
    tags: uniqueSorted(graph.nodes.flatMap((node) => node.tag_names.length ? node.tag_names : node.tags)),
    tagCategories: uniqueSorted(graph.nodes.flatMap((node) => node.tag_categories)),
    domains: uniqueSorted(graph.nodes.flatMap((node) => node.domain)),
    projects: uniqueSorted(graph.nodes.flatMap((node) => node.project)),
    types: uniqueSorted(graph.nodes.flatMap((node) => (node.type ? [node.type] : []))),
    statuses: uniqueSorted(graph.nodes.flatMap((node) => (node.status ? [node.status] : []))),
  };
}

function filterGraph(graph: GraphResponse | null, filters: FilterState): FilteredGraph {
  if (!graph) {
    return { nodes: [], edges: [] };
  }

  const query = filters.query.trim().toLowerCase();
  const nodes = graph.nodes.filter((node) => nodeMatches(node, filters, query));
  const visibleIds = new Set(nodes.map((node) => node.id));
  const edges = graph.edges.filter((edge) => {
    if (!visibleIds.has(edge.source) || !visibleIds.has(edge.target)) {
      return false;
    }
    return edgeVisible(edge, filters);
  });

  return { nodes, edges };
}

function nodeMatches(node: GraphNode, filters: FilterState, query: string): boolean {
  const tagNames = node.tag_names.length ? node.tag_names : node.tags;
  if (filters.tag && !tagNames.includes(filters.tag)) {
    return false;
  }
  if (filters.tagCategory && !node.tag_categories.includes(filters.tagCategory)) {
    return false;
  }
  if (filters.domain && !node.domain.includes(filters.domain)) {
    return false;
  }
  if (filters.project && !node.project.includes(filters.project)) {
    return false;
  }
  if (filters.type && node.type !== filters.type) {
    return false;
  }
  if (filters.status && node.status !== filters.status) {
    return false;
  }
  if (!query) {
    return true;
  }

  const searchable = [
    node.label,
    node.type ?? "",
    node.status ?? "",
    ...tagNames,
    ...node.tag_categories,
    ...node.domain,
    ...node.project,
    ...node.cluster,
  ];
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => searchable.some((value) => fuzzyIncludes(value, term)));
}

function edgeVisible(edge: GraphEdge, filters: FilterState): boolean {
  const evidence = (edge.evidence_kinds.length ? edge.evidence_kinds : [edge.kind]) as EdgeKind[];
  const hasManual = edge.has_manual || evidence.includes("manual");
  const hasExact = evidence.includes("exact-tag");
  const hasHierarchy = evidence.includes("hierarchical-tag");
  const hasRelated = evidence.includes("related-tag");

  if (hasManual && !filters.showManual) {
    return false;
  }
  if (hasExact && !filters.showExact) {
    return false;
  }
  if (hasHierarchy && !filters.showHierarchy) {
    return false;
  }
  if (hasRelated && !filters.showRelated) {
    return false;
  }
  if (!hasManual && !hasExact && !hasHierarchy && !hasRelated) {
    return filters.showAuto;
  }
  return true;
}

function buildRelatedNodes(graph: GraphResponse | null, selectedNodeId: string | null) {
  if (!graph || !selectedNodeId) {
    return [];
  }

  const nodeById = new Map(graph.nodes.map((node) => [node.id, node]));
  return graph.edges
    .flatMap((edge): { node: GraphNode; edge: GraphEdge }[] => {
      const relatedId = edge.source === selectedNodeId ? edge.target : edge.target === selectedNodeId ? edge.source : null;
      if (!relatedId) {
        return [];
      }
      const node = nodeById.get(relatedId);
      return node ? [{ node, edge }] : [];
    })
    .sort((a, b) => b.edge.weight - a.edge.weight || a.node.label.localeCompare(b.node.label));
}

function buildSelectedTags(graph: GraphResponse | null, selectedNode: GraphNode | null): TagNode[] {
  if (!graph || !selectedNode) {
    return [];
  }
  const tagById = new Map(graph.tags.map((tag) => [tag.id, tag]));
  return selectedNode.tag_ids
    .map((tagId) => tagById.get(tagId))
    .filter((tag): tag is TagNode => Boolean(tag));
}

function fuzzyIncludes(value: string, query: string) {
  const text = value.toLowerCase();
  if (text.includes(query)) {
    return true;
  }
  let index = 0;
  for (const char of text) {
    if (char === query[index]) {
      index += 1;
    }
    if (index === query.length) {
      return true;
    }
  }
  return false;
}

function uniqueSorted(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}
