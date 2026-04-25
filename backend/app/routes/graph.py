from fastapi import APIRouter, HTTPException
from httpx import HTTPError

from app.cache import GraphCache
from app.config import get_settings
from app.graph_builder import build_graph
from app.models import GraphResponse, RelatedNode, Zettel, ZettelDetail
from app.notion_client import NotionConfigurationError, NotionZettelClient, resolve_notion_connection

router = APIRouter()


@router.get("/graph", response_model=GraphResponse)
async def get_graph() -> GraphResponse:
    return await _load_or_refresh_graph()


@router.get("/zettels/{zettel_id}", response_model=ZettelDetail)
async def get_zettel(zettel_id: str) -> ZettelDetail:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)
    zettels = cache.get_zettels()
    if zettels is None:
        await _load_or_refresh_graph()
        zettels = cache.get_zettels()

    if not zettels:
        raise HTTPException(status_code=404, detail="No zettels are cached yet. Run /api/sync first.")

    zettel_by_id = {zettel.id: zettel for zettel in zettels}
    zettel = zettel_by_id.get(zettel_id)
    if zettel is None:
        raise HTTPException(status_code=404, detail="Zettel not found.")

    graph = cache.get_graph() or build_graph(zettels, dense_tag_node_cap=settings.dense_tag_node_cap)
    labels = {node.id: node.label for node in graph.nodes}
    related: list[RelatedNode] = []
    for edge in graph.edges:
        other_id = None
        if edge.source == zettel_id:
            other_id = edge.target
        elif edge.target == zettel_id:
            other_id = edge.source
        if other_id:
            related.append(
                RelatedNode(
                    id=other_id,
                    label=labels.get(other_id, other_id),
                    weight=edge.weight,
                    kind=edge.kind,
                    edge_type=edge.edge_type,
                )
            )

    related.sort(key=lambda item: (-item.weight, item.label.lower()))
    return ZettelDetail(**zettel.model_dump(), related=related)


async def _load_or_refresh_graph() -> GraphResponse:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)

    cached_graph = cache.get_graph(max_age_seconds=settings.cache_ttl_seconds)
    if cached_graph is not None:
        return cached_graph

    zettels = cache.get_zettels(max_age_seconds=settings.cache_ttl_seconds)
    if zettels is None:
        zettels = await _fetch_zettels_from_notion(settings, cache)
        cache.set_zettels(zettels)

    graph = build_graph(zettels, dense_tag_node_cap=settings.dense_tag_node_cap)
    cache.set_graph(graph)
    return graph


async def _fetch_zettels_from_notion(settings, cache: GraphCache) -> list[Zettel]:
    try:
        connection = resolve_notion_connection(settings, cache)
        return await NotionZettelClient(
            settings,
            access_token=connection.access_token,
            database_id=connection.database_id,
        ).fetch_zettels()
    except NotionConfigurationError as exc:
        raise HTTPException(
            status_code=404,
            detail=f"No fresh graph is cached. {exc}",
        ) from exc
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Notion API request failed: {exc}") from exc
