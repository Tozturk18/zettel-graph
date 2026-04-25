from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException
from httpx import HTTPError

from app.cache import GraphCache
from app.config import get_settings
from app.graph_builder import build_graph
from app.models import SyncResult
from app.notion_client import NotionConfigurationError, NotionZettelClient, resolve_notion_connection

router = APIRouter()


@router.post("/sync", response_model=SyncResult)
async def sync_zettels() -> SyncResult:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)

    try:
        connection = resolve_notion_connection(settings, cache)
        zettels, tags = await NotionZettelClient(
            settings,
            access_token=connection.access_token,
            database_id=connection.database_id,
        ).fetch_graph_data()
    except NotionConfigurationError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Notion API request failed: {exc}") from exc

    graph = build_graph(
        zettels,
        tags,
        dense_tag_node_cap=settings.dense_tag_node_cap,
        enable_exact_tag_edges=settings.enable_exact_tag_edges,
        enable_hierarchical_tag_edges=settings.enable_hierarchical_tag_edges,
        enable_related_tag_edges=settings.enable_related_tag_edges,
    )
    cache.set_zettels(zettels)
    cache.set_tags(tags)
    cache.set_graph(graph)

    return SyncResult(
        synced_at=datetime.now(timezone.utc),
        zettel_count=len(zettels),
        edge_count=len(graph.edges),
        skipped_dense_tags=graph.skipped_dense_tags,
    )
