# Zettel Graph

A local-first, embeddable Zettelkasten knowledge graph for a Notion database.

The app connects to Notion with OAuth, lets you choose an accessible "Zettels" database, caches the results in SQLite, builds graph nodes and edges on the backend, and renders an interactive Cytoscape.js graph in React.

## Features

- Notion OAuth connection flow
- Database picker for accessible Notion databases
- Notion API sync for a configurable Zettels database
- Backend graph generation from a relation-based Tags DB
- Manual relation edges from a Notion relation property
- SQLite cache with configurable TTL
- Search and filters for tags, tag categories, domain, project, type, and status
- Toggle automatic and manual edges
- Click nodes for details, double-click nodes to open Notion
- Responsive UI that can be embedded in Notion as a public URL

## Project Layout

```text
backend/
  app/
    main.py
    config.py
    notion_client.py
    notion_oauth.py
    graph_builder.py
    cache.py
    models.py
    routes/
      auth.py
      graph.py
      sync.py
      clusters.py
frontend/
  src/
    App.tsx
    main.tsx
    api/
    components/
    types/
    styles/
```

## Notion Databases

The graph expects Zettel tags to live in a dedicated Tags DB. Zettels, Projects, and Papers should all relate to the same Tags DB through a `Tags` relation property. This uses normal Notion databases and relation properties; a paid Notion account is not required.

All property and database names are configurable through environment variables.

Zettels DB defaults:

- `Title`: title
- `Tags`: relation to Tags DB
- `Confidence`: number from 1 to 5
- `Type`: select
- `Domain`: multi-select
- `Status`: select
- `Links`: relation to the same Zettels DB for manual links
- `Relation Type`: select
- `Project`: relation to Projects
- `Source`: relation to Research Papers
- `Graph X` / `Graph Y`: number
- `Cluster`: multi-select, select, or text

Tags DB defaults:

- `Name`: title
- `Description`: text
- `Category`: select
- `Parent Tag`: relation to Tags DB
- `Child Tags`: relation to Tags DB
- `Related Tags`: relation to Tags DB
- `Weight`: number from 1 to 5
- `Color`: select

Projects and Papers can also use a `Tags` relation to the Tags DB. The current workspace has reciprocal `Zettels` and `Papers` relations in Tags DB; Projects has a `Tags` relation to Tags DB but no visible reciprocal `Projects` property in Tags DB.

## Backend Setup

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Create a public Notion connection in the [Notion Creator dashboard](https://www.notion.so/profile/integrations/oauth) and add this redirect URI:

```text
http://localhost:8000/api/auth/notion/callback
```

Edit `backend/.env`:

```env
NOTION_OAUTH_CLIENT_ID=your-client-id
NOTION_OAUTH_CLIENT_SECRET=your-client-secret
NOTION_OAUTH_REDIRECT_URI=http://localhost:8000/api/auth/notion/callback
FRONTEND_URL=http://localhost:5173
CACHE_TTL_SECONDS=300
NOTION_TAG_MODE=relation
NOTION_TAGS_DATABASE_ID=your-tags-database-id
DENSE_TAG_NODE_CAP=75
ENABLE_EXACT_TAG_EDGES=true
ENABLE_HIERARCHICAL_TAG_EDGES=true
ENABLE_RELATED_TAG_EDGES=true
```

Run the API:

```bash
uvicorn app.main:app --reload --port 8000
```

Useful endpoints:

- `GET /api/health`
- `GET /api/auth/notion/status`
- `GET /api/auth/notion/authorize`
- `GET /api/auth/notion/callback`
- `GET /api/auth/notion/databases`
- `POST /api/auth/notion/database`
- `POST /api/auth/notion/disconnect`
- `POST /api/sync`
- `GET /api/graph`
- `GET /api/zettels/{id}`
- `POST /api/clusters` returns `501` until clustering writeback is implemented

## Frontend Setup

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

For same-origin deployment, set `VITE_API_BASE_URL` to an empty string. For local development, keep it as `http://localhost:8000`.

## Relaunch Locally

After changing `.env` or frontend code, restart both dev servers from the repo root:

```bash
./scripts/dev.sh
```

The script frees ports `8000` and `5173`, starts FastAPI and Vite, and stops both when you press `Ctrl-C`.

## OAuth Flow

1. Start the backend and frontend.
2. Open the frontend and click `Connect Notion`.
3. In Notion, select the pages or databases to share with the connection.
4. After redirect, choose the Zettels database from the app's Notion panel.
5. Click `Sync`.

The backend stores the OAuth access token, refresh token, workspace metadata, and selected Zettels database ID in the local SQLite cache. Secrets never go to the frontend. `NOTION_TAGS_DATABASE_ID` still needs to be set in the backend environment so tag relation IDs can be resolved to Tags DB metadata.

The app currently uses Notion API version `2022-06-28` so it can keep using the database query endpoint from the original MVP scope. Newer Notion API versions split databases and data sources; future work can migrate the query layer to data sources.

## Graph Logic

Automatic edges are created from structured Tags DB relations:

- Exact shared tags create the strongest automatic discovery links.
- Parent/child tag matches create weaker semantic hints.
- Related tag matches create weaker semantic hints.
- Manual links remain the strongest explicit reasoning links and merge with automatic evidence for the same pair.

Tags attached to more than `DENSE_TAG_NODE_CAP` zettels are skipped for exact tag edges to avoid dense, low-signal edge explosions.

If the manual relation type contains `contradiction`, the edge is marked as red and dashed for the frontend.

Weight formula:

```text
exact_tag_score = shared_exact_tags / sqrt(tag_count_a * tag_count_b)
hierarchy_score = parent_child_matches / sqrt(tag_count_a * tag_count_b)
related_tag_score = related_tag_matches / sqrt(tag_count_a * tag_count_b)
confidence_boost = ((conf_a + conf_b) / 2) / 5
manual_boost = 1 if manual else 0
tag_weight_boost = average matched tag weight normalized to 0-1

weight = min(1.0,
  0.45 * exact_tag_score +
  0.20 * hierarchy_score +
  0.15 * related_tag_score +
  0.15 * confidence_boost +
  0.20 * tag_weight_boost +
  0.50 * manual_boost
)
```

Set `NOTION_TAG_MODE=multi_select` only for legacy databases that still store tags as a Zettel multi-select property.

## Embed In Notion

Notion does not run custom plugins or allow direct DOM control from an embed. Deploy the frontend and backend to public URLs, then paste the frontend URL into Notion and choose "Embed".

Local-first public URL options:

- Cloudflare Tunnel pointed at the Vite preview or a production frontend server
- Render or Railway for the FastAPI backend
- Static frontend hosting with `VITE_API_BASE_URL` set to the public backend URL

## Deployment Notes

Build the frontend:

```bash
cd frontend
npm run build
```

Run the backend in production:

```bash
cd backend
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Set `NOTION_OAUTH_REDIRECT_URI`, `FRONTEND_URL`, `VITE_API_BASE_URL`, and `CORS_ORIGINS` to public HTTPS URLs for deployed use. Keep `NOTION_OAUTH_CLIENT_SECRET` server-side only.
