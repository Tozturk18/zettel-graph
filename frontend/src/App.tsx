import { useCallback, useEffect, useMemo, useState } from "react";

import { graphApi } from "./api/graph";
import { AuthPanel } from "./components/AuthPanel";
import { FilterBar } from "./components/FilterBar";
import { GraphView } from "./components/GraphView";
import { Legend } from "./components/Legend";
import { SidePanel } from "./components/SidePanel";
import { Toolbar } from "./components/Toolbar";
import type {
  FilterOptions,
  FilterState,
  FilteredGraph,
  GraphEdge,
  GraphNode,
  GraphResponse,
  LayoutName,
  NotionAuthStatus,
  NotionDatabaseOption,
} from "./types/graph";

const defaultFilters: FilterState = {
  query: "",
  tag: "",
  domain: "",
  type: "",
  status: "",
  showAuto: true,
  showManual: true,
};

export default function App() {
  const [graph, setGraph] = useState<GraphResponse | null>(null);
  const [filters, setFilters] = useState<FilterState>(defaultFilters);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [layoutName, setLayoutName] = useState<LayoutName>("cose");
  const [fitSignal, setFitSignal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState("");
  const [authStatus, setAuthStatus] = useState<NotionAuthStatus | null>(null);
  const [databases, setDatabases] = useState<NotionDatabaseOption[]>([]);

  const loadGraph = useCallback(async (showLoading = true) => {
    if (showLoading) {
      setLoading(true);
    }
    setError(null);
    try {
      const response = await graphApi.graph();
      setGraph(response);
      setSyncStatus(`Loaded ${response.nodes.length} zettels`);
    } catch (err) {
      setGraph(null);
      setError(err instanceof Error ? err.message : "Unable to load graph.");
    } finally {
      if (showLoading) {
        setLoading(false);
      }
    }
  }, []);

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
  const related = useMemo(
    () => buildRelatedNodes(graph, selectedNodeId),
    [graph, selectedNodeId],
  );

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
    <div className="app-shell">
      <header className="topbar">
        <div>
          <p className="eyebrow">Notion Zettelkasten</p>
          <h1>Zettel Graph</h1>
        </div>
        <Toolbar
          layoutName={layoutName}
          onLayoutChange={setLayoutName}
          onFit={() => setFitSignal((value) => value + 1)}
        />
      </header>

      <main className="workspace">
        <div className="left-rail">
          <AuthPanel
            status={authStatus}
            databases={databases}
            loading={authLoading}
            onConnect={connectNotion}
            onRefreshDatabases={loadDatabases}
            onSelectDatabase={selectDatabase}
            onDisconnect={disconnectNotion}
          />
          <FilterBar
            filters={filters}
            options={options}
            loading={loading}
            syncStatus={syncStatus}
            visibleNodeCount={filteredGraph.nodes.length}
            visibleEdgeCount={filteredGraph.edges.length}
            totalNodeCount={graph?.nodes.length ?? 0}
            totalEdgeCount={graph?.edges.length ?? 0}
            onChange={setFilters}
            onSync={syncGraph}
          />
        </div>

        <section className="graph-stage" aria-busy={loading}>
          {error && <div className="error-banner">{error}</div>}
          {!graph && !error && <div className="loading-state">Loading graph</div>}
          {graph && (
            <GraphView
              graph={filteredGraph}
              layoutName={layoutName}
              fitSignal={fitSignal}
              selectedNodeId={selectedNodeId}
              onSelectNode={setSelectedNodeId}
              onOpenPage={openPage}
            />
          )}
        </section>

        <div className="right-rail">
          <SidePanel
            selectedNode={selectedNode}
            related={related}
            onSelectNode={setSelectedNodeId}
            onOpenPage={openPage}
          />
          <Legend />
        </div>
      </main>
    </div>
  );
}

function buildFilterOptions(graph: GraphResponse | null): FilterOptions {
  if (!graph) {
    return { tags: [], domains: [], types: [], statuses: [] };
  }

  return {
    tags: uniqueSorted(graph.nodes.flatMap((node) => node.tags)),
    domains: uniqueSorted(graph.nodes.flatMap((node) => node.domain)),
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
    if (edge.kind === "auto" && !filters.showAuto) {
      return false;
    }
    if (edge.kind === "manual" && !filters.showManual) {
      return false;
    }
    return true;
  });

  return { nodes, edges };
}

function nodeMatches(node: GraphNode, filters: FilterState, query: string): boolean {
  if (filters.tag && !node.tags.includes(filters.tag)) {
    return false;
  }
  if (filters.domain && !node.domain.includes(filters.domain)) {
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
    ...node.tags,
    ...node.domain,
    ...node.project,
    ...node.cluster,
  ]
    .join(" ")
    .toLowerCase();
  return searchable.includes(query);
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

function uniqueSorted(values: string[]) {
  return Array.from(new Set(values.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}
