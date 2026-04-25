import { Database, Link2, LogOut, RefreshCw } from "lucide-react";

import type { NotionAuthStatus, NotionDatabaseOption } from "../types/graph";

interface AuthPanelProps {
  status: NotionAuthStatus | null;
  databases: NotionDatabaseOption[];
  loading: boolean;
  onConnect: () => void;
  onRefreshDatabases: () => void;
  onSelectDatabase: (databaseId: string) => void;
  onDisconnect: () => void;
}

export function AuthPanel({
  status,
  databases,
  loading,
  onConnect,
  onRefreshDatabases,
  onSelectDatabase,
  onDisconnect,
}: AuthPanelProps) {
  const selectedDatabaseId = status?.selected_database_id ?? "";

  return (
    <aside className="auth-panel" aria-label="Notion connection">
      <div className="panel-heading">
        <Link2 size={18} />
        <h2>Notion</h2>
      </div>

      {!status?.oauth_configured && !status?.uses_static_token && (
        <p className="panel-note">OAuth settings are missing in the backend environment.</p>
      )}

      {status?.connected ? (
        <>
          <div className="connection-row">
            <span className="status-dot connected" />
            <strong>{status.workspace_name || "Connected workspace"}</strong>
          </div>

          <label className="field">
            <span>Zettels database</span>
            <select
              value={selectedDatabaseId}
              onChange={(event) => onSelectDatabase(event.target.value)}
              disabled={status.uses_static_token}
            >
              <option value="">
                {status.selected_database_title || "Choose database"}
              </option>
              {databases.map((database) => (
                <option key={database.id} value={database.id}>
                  {database.title}
                </option>
              ))}
            </select>
          </label>

          <div className="auth-actions">
            {!status.uses_static_token && (
              <button className="button secondary-button" onClick={onRefreshDatabases} disabled={loading}>
                <RefreshCw size={16} className={loading ? "spin" : ""} />
                <span>Databases</span>
              </button>
            )}
            {!status.uses_static_token && (
              <button className="icon-button danger-button" onClick={onDisconnect} title="Disconnect Notion" aria-label="Disconnect Notion">
                <LogOut size={16} />
              </button>
            )}
          </div>
        </>
      ) : (
        <button className="button primary-button" onClick={onConnect} disabled={loading || !status?.oauth_configured}>
          <Link2 size={16} />
          <span>Connect Notion</span>
        </button>
      )}

      {status?.selected_database_title && (
        <div className="database-pill">
          <Database size={14} />
          <span>{status.selected_database_title}</span>
        </div>
      )}
    </aside>
  );
}
