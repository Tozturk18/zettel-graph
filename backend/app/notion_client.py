from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import httpx

from app.cache import GraphCache
from app.config import Settings
from app.models import Zettel


class NotionConfigurationError(RuntimeError):
    pass


@dataclass(frozen=True)
class NotionConnection:
    access_token: str
    database_id: str


def resolve_notion_connection(settings: Settings, cache: GraphCache) -> NotionConnection:
    authorization = cache.get_notion_authorization()
    if authorization and authorization.selected_database_id:
        return NotionConnection(
            access_token=authorization.access_token,
            database_id=authorization.selected_database_id,
        )

    if settings.static_integration_configured:
        return NotionConnection(
            access_token=settings.notion_token,
            database_id=settings.notion_zettels_database_id,
        )

    if authorization and not authorization.selected_database_id:
        raise NotionConfigurationError("Choose a Notion database before syncing.")

    if settings.oauth_configured:
        raise NotionConfigurationError("Connect Notion and choose a Zettels database before syncing.")

    raise NotionConfigurationError(
        "Configure NOTION_OAUTH_CLIENT_ID, NOTION_OAUTH_CLIENT_SECRET, and NOTION_OAUTH_REDIRECT_URI."
    )


class NotionZettelClient:
    """Minimal Notion API client focused on reading a configurable Zettels database."""

    base_url = "https://api.notion.com/v1"

    def __init__(self, settings: Settings, access_token: str, database_id: str) -> None:
        if not access_token or not database_id:
            raise NotionConfigurationError("A Notion access token and database selection are required.")
        self.settings = settings
        self.access_token = access_token
        self.database_id = database_id

    async def fetch_zettels(self) -> list[Zettel]:
        pages = await self._query_database()
        zettels: list[Zettel] = []
        async with self._client() as client:
            for page in pages:
                zettels.append(await self._parse_page(client, page))
        return zettels

    async def _query_database(self) -> list[dict[str, Any]]:
        pages: list[dict[str, Any]] = []
        cursor: str | None = None

        async with self._client() as client:
            while True:
                payload: dict[str, Any] = {"page_size": 100}
                if cursor:
                    payload["start_cursor"] = cursor
                response = await client.post(
                    f"/databases/{self.database_id}/query",
                    json=payload,
                )
                response.raise_for_status()
                body = response.json()
                pages.extend(body.get("results", []))
                if not body.get("has_more"):
                    break
                cursor = body.get("next_cursor")

        return pages

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            base_url=self.base_url,
            timeout=30,
            headers={
                "Authorization": f"Bearer {self.access_token}",
                "Notion-Version": self.settings.notion_version,
                "Content-Type": "application/json",
            },
        )

    async def _parse_page(self, client: httpx.AsyncClient, page: dict[str, Any]) -> Zettel:
        props = page.get("properties", {})

        manual_prop = props.get(self.settings.prop_manual_links)
        project_prop = props.get(self.settings.prop_project)

        return Zettel(
            id=page["id"],
            title=self._title(props.get(self.settings.prop_title)) or "Untitled",
            url=page.get("url", ""),
            tags=self._multi_select(props.get(self.settings.prop_tags)),
            confidence=self._confidence(props.get(self.settings.prop_confidence)),
            type=self._select(props.get(self.settings.prop_type)),
            domain=self._multi_value(project_or_domain=props.get(self.settings.prop_domain)),
            status=self._select(props.get(self.settings.prop_status)),
            manual_links=await self._relation_ids(client, page["id"], manual_prop),
            relation_type=self._select(props.get(self.settings.prop_relation_type)),
            project=await self._project_values(client, page["id"], project_prop),
            cluster=self._multi_value(project_or_domain=props.get(self.settings.prop_cluster)),
            graph_x=self._number(props.get(self.settings.prop_graph_x)),
            graph_y=self._number(props.get(self.settings.prop_graph_y)),
            last_edited_time=page.get("last_edited_time"),
        )

    async def _project_values(
        self,
        client: httpx.AsyncClient,
        page_id: str,
        prop: dict[str, Any] | None,
    ) -> list[str]:
        if prop is None:
            return []
        prop_type = prop.get("type")
        if prop_type == "relation":
            return await self._relation_ids(client, page_id, prop)
        return self._multi_value(prop)

    async def _relation_ids(
        self,
        client: httpx.AsyncClient,
        page_id: str,
        prop: dict[str, Any] | None,
    ) -> list[str]:
        if not prop or prop.get("type") != "relation":
            return []

        relation = prop.get("relation", [])
        ids = [item["id"] for item in relation if item.get("id")]
        if not prop.get("has_more"):
            return ids

        cursor: str | None = None
        while True:
            params = {"page_size": 100}
            if cursor:
                params["start_cursor"] = cursor
            response = await client.get(
                f"/pages/{page_id}/properties/{prop['id']}",
                params=params,
            )
            response.raise_for_status()
            body = response.json()
            for item in body.get("results", []):
                relation_item = item.get("relation")
                if relation_item and relation_item.get("id"):
                    ids.append(relation_item["id"])
            if not body.get("has_more"):
                break
            cursor = body.get("next_cursor")

        return list(dict.fromkeys(ids))

    def _title(self, prop: dict[str, Any] | None) -> str | None:
        if not prop:
            return None
        if prop.get("type") == "title":
            return "".join(part.get("plain_text", "") for part in prop.get("title", [])).strip()
        if prop.get("type") == "rich_text":
            return "".join(part.get("plain_text", "") for part in prop.get("rich_text", [])).strip()
        return None

    def _multi_select(self, prop: dict[str, Any] | None) -> list[str]:
        if not prop or prop.get("type") != "multi_select":
            return []
        return [item["name"] for item in prop.get("multi_select", []) if item.get("name")]

    def _multi_value(self, project_or_domain: dict[str, Any] | None) -> list[str]:
        prop = project_or_domain
        if not prop:
            return []

        prop_type = prop.get("type")
        if prop_type == "multi_select":
            return self._multi_select(prop)
        if prop_type == "select":
            selected = self._select(prop)
            return [selected] if selected else []
        if prop_type == "rich_text":
            value = "".join(
                part.get("plain_text", "") for part in prop.get("rich_text", [])
            ).strip()
            return [value] if value else []
        if prop_type == "title":
            value = self._title(prop)
            return [value] if value else []
        return []

    def _select(self, prop: dict[str, Any] | None) -> str | None:
        if not prop or prop.get("type") != "select":
            return None
        selected = prop.get("select")
        return selected.get("name") if selected else None

    def _number(self, prop: dict[str, Any] | None) -> float | None:
        if not prop or prop.get("type") != "number":
            return None
        number = prop.get("number")
        return float(number) if number is not None else None

    def _confidence(self, prop: dict[str, Any] | None) -> float:
        value = self._number(prop)
        if value is None:
            return 3
        return min(5, max(1, value))
