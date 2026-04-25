import type {
  GraphResponse,
  HealthResponse,
  NotionAuthStatus,
  NotionAuthUrlResponse,
  NotionDatabaseOption,
  SelectDatabaseRequest,
  SelectDatabaseResult,
  SyncResult,
  ZettelDetail,
} from "../types/graph";

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
const API_BASE_URL = configuredBaseUrl === undefined ? "http://localhost:8000" : configuredBaseUrl;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed with ${response.status}`;
    try {
      const body = await response.json();
      message = body.detail || message;
    } catch {
      message = response.statusText || message;
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export const graphApi = {
  health: () => request<HealthResponse>("/api/health"),
  authStatus: () => request<NotionAuthStatus>("/api/auth/notion/status"),
  notionAuthUrl: () => request<NotionAuthUrlResponse>("/api/auth/notion/authorize"),
  notionDatabases: (query = "") =>
    request<NotionDatabaseOption[]>(
      `/api/auth/notion/databases${query ? `?query=${encodeURIComponent(query)}` : ""}`,
    ),
  selectNotionDatabase: (payload: SelectDatabaseRequest) =>
    request<SelectDatabaseResult>("/api/auth/notion/database", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  disconnectNotion: () =>
    request<NotionAuthStatus>("/api/auth/notion/disconnect", { method: "POST" }),
  graph: () => request<GraphResponse>("/api/graph"),
  sync: () => request<SyncResult>("/api/sync", { method: "POST" }),
  zettel: (id: string) => request<ZettelDetail>(`/api/zettels/${id}`),
};
