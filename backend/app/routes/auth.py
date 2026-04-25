from __future__ import annotations

import secrets
from urllib.parse import urlencode

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import RedirectResponse
from httpx import HTTPError

from app.cache import GraphCache
from app.config import Settings, get_settings
from app.models import (
    NotionAuthStatus,
    NotionAuthUrlResponse,
    NotionDatabaseOption,
    SelectDatabaseRequest,
    SelectDatabaseResult,
)
from app.notion_oauth import NotionOAuthClient, NotionOAuthConfigurationError

router = APIRouter()


@router.get("/auth/notion/status", response_model=NotionAuthStatus)
async def notion_auth_status() -> NotionAuthStatus:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)
    return _build_status(settings, cache)


@router.get("/auth/notion/authorize", response_model=NotionAuthUrlResponse)
async def notion_authorize_url() -> NotionAuthUrlResponse:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)
    state = secrets.token_urlsafe(32)
    cache.set_oauth_state(state)

    try:
        authorization_url = NotionOAuthClient(settings).authorization_url(state)
    except NotionOAuthConfigurationError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    return NotionAuthUrlResponse(authorization_url=authorization_url)


@router.get("/auth/notion/callback")
async def notion_callback(
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
) -> RedirectResponse:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)

    if error:
        return _frontend_redirect(settings, {"notion_error": error})
    if not code or not state:
        return _frontend_redirect(settings, {"notion_error": "missing_oauth_code"})
    if not cache.consume_oauth_state(state):
        return _frontend_redirect(settings, {"notion_error": "invalid_oauth_state"})

    try:
        authorization = await NotionOAuthClient(settings).exchange_code(code)
    except (NotionOAuthConfigurationError, HTTPError) as exc:
        return _frontend_redirect(settings, {"notion_error": str(exc)})

    cache.set_notion_authorization(authorization)
    cache.delete_many(["zettels", "graph"])
    return _frontend_redirect(settings, {"notion_auth": "connected"})


@router.get("/auth/notion/databases", response_model=list[NotionDatabaseOption])
async def notion_databases(query: str = Query(default="")) -> list[NotionDatabaseOption]:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)
    token = _access_token(settings, cache)

    try:
        return await NotionOAuthClient(settings).list_databases(token, query=query)
    except HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Notion database search failed: {exc}") from exc


@router.post("/auth/notion/database", response_model=SelectDatabaseResult)
async def select_notion_database(request: SelectDatabaseRequest) -> SelectDatabaseResult:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)
    authorization = cache.get_notion_authorization()

    if authorization is None:
        if settings.static_integration_configured:
            raise HTTPException(
                status_code=400,
                detail="This app is using static Notion configuration. Set NOTION_ZETTELS_DATABASE_ID in the backend environment instead.",
            )
        raise HTTPException(status_code=401, detail="Connect Notion before choosing a database.")

    authorization.selected_database_id = request.database_id
    authorization.selected_database_title = request.title
    authorization.selected_database_object = request.object
    cache.set_notion_authorization(authorization)
    cache.delete_many(["zettels", "graph"])

    return SelectDatabaseResult(
        selected_database_id=request.database_id,
        selected_database_title=request.title,
        selected_database_object=request.object,
    )


@router.post("/auth/notion/disconnect", response_model=NotionAuthStatus)
async def disconnect_notion() -> NotionAuthStatus:
    settings = get_settings()
    cache = GraphCache(settings.cache_db_path)
    cache.delete_many(["notion_authorization", "notion_oauth_state", "zettels", "graph"])
    return _build_status(settings, cache)


def _build_status(settings: Settings, cache: GraphCache) -> NotionAuthStatus:
    authorization = cache.get_notion_authorization()
    if authorization:
        return NotionAuthStatus(
            oauth_configured=settings.oauth_configured,
            connected=True,
            workspace_id=authorization.workspace_id,
            workspace_name=authorization.workspace_name,
            selected_database_id=authorization.selected_database_id,
            selected_database_title=authorization.selected_database_title,
            selected_database_object=authorization.selected_database_object,
        )

    if settings.static_integration_configured:
        return NotionAuthStatus(
            oauth_configured=settings.oauth_configured,
            connected=True,
            selected_database_id=settings.notion_zettels_database_id,
            selected_database_title="Configured database",
            selected_database_object="database",
            uses_static_token=True,
        )

    return NotionAuthStatus(
        oauth_configured=settings.oauth_configured,
        connected=False,
    )


def _access_token(settings: Settings, cache: GraphCache) -> str:
    authorization = cache.get_notion_authorization()
    if authorization:
        return authorization.access_token
    if settings.static_integration_configured:
        return settings.notion_token
    raise HTTPException(status_code=401, detail="Connect Notion before searching databases.")


def _frontend_redirect(settings: Settings, params: dict[str, str]) -> RedirectResponse:
    separator = "&" if "?" in settings.frontend_url else "?"
    return RedirectResponse(f"{settings.frontend_url}{separator}{urlencode(params)}")
