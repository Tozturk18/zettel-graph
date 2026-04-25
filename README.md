# Zettel Graph

A local-first, embeddable Zettelkasten knowledge graph for a Notion database.

The app connects to Notion with OAuth, lets you choose an accessible "Zettels" database, caches the results in SQLite, builds graph nodes and edges on the backend, and renders an interactive Cytoscape.js graph in React.

## Features

- Notion OAuth connection flow
- Database picker for accessible Notion databases
- Notion API sync for a configurable Zettels database
- Backend graph generation with tag-indexed automatic edges
- Manual relation edges from a Notion relation property
- SQLite cache with configurable TTL
- Search and filters for tags, domain, type, and status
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

## Notion Database

All property names are configurable through environment variables.

Required defaults:

- `Name`: title
- `Tags`: multi-select
- `Confidence`: number from 1 to 5

Optional defaults:

- `Type`: select
- `Domain`: multi-select
- `Status`: select
- `Manual Links`: relation to the same database
- `Relation Type`: select
- `Project`: select, multi-select, text, or relation
- `Graph X` / `Graph Y`: number
- `Cluster`: multi-select, select, or text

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

The backend stores the OAuth access token, refresh token, workspace metadata, and selected database ID in the local SQLite cache. Secrets never go to the frontend.

The app currently uses Notion API version `2022-06-28` so it can keep using the database query endpoint from the original MVP scope. Newer Notion API versions split databases and data sources; future work can migrate the query layer to data sources.

## Graph Logic

Automatic edges are created when two zettels share at least one tag. The backend indexes nodes by tag and only generates pairs inside each tag bucket. Tags attached to more than `DENSE_TAG_NODE_CAP` nodes are skipped to avoid dense, low-signal edge explosions.

Manual edges come from the configured relation property and override automatic edges for the same pair. If the relation type contains `contradiction`, the edge is marked as red and dashed for the frontend.

Weight formula:

```text
tag_similarity = shared_tags / sqrt(tag_count_a * tag_count_b)
confidence_boost = ((conf_a + conf_b) / 2) / 5
manual_boost = 1 if manual else 0

weight = min(1.0,
  0.55 * tag_similarity +
  0.30 * confidence_boost +
  0.50 * manual_boost
)
```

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
