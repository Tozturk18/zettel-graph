from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.models import HealthResponse
from app.cache import GraphCache
from app.routes import auth, clusters, graph, sync

settings = get_settings()

app = FastAPI(
    title="Zettel Graph API",
    version="0.1.0",
    description="FastAPI backend for building an embeddable Zettelkasten knowledge graph from Notion.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router, prefix="/api", tags=["auth"])
app.include_router(sync.router, prefix="/api", tags=["sync"])
app.include_router(graph.router, prefix="/api", tags=["graph"])
app.include_router(clusters.router, prefix="/api", tags=["clusters"])


@app.get("/api/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    cache = GraphCache(settings.cache_db_path)
    authorization = cache.get_notion_authorization()
    connected = bool(authorization) or settings.static_integration_configured
    selected_database_id = (
        authorization.selected_database_id
        if authorization
        else settings.notion_zettels_database_id or None
    )
    return HealthResponse(
        status="ok",
        notion_configured=settings.notion_configured,
        oauth_configured=settings.oauth_configured,
        connected=connected,
        selected_database_id=selected_database_id,
        cache_ttl_seconds=settings.cache_ttl_seconds,
    )
