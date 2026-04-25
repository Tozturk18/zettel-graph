from __future__ import annotations

from dataclasses import dataclass
import hashlib
from typing import Any

import httpx

from app.cache import GraphCache
from app.config import Settings
from app.models import TagNode, Zettel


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
        self._page_title_cache: dict[str, str] = {}

    async def fetch_zettels(self) -> list[Zettel]:
        zettels, _tags = await self.fetch_graph_data()
        return zettels

    async def fetch_graph_data(self) -> tuple[list[Zettel], list[TagNode]]:
        tags_by_id: dict[str, TagNode] = {}
        if self.settings.notion_tag_mode == "relation":
            tags_by_id = await self.fetch_tags()

        pages = await self._query_database(self.database_id)
        zettels: list[Zettel] = []
        async with self._client() as client:
            for page in pages:
                zettels.append(await self._parse_page(client, page, tags_by_id))

        if self.settings.notion_tag_mode == "multi_select":
            for zettel in zettels:
                tags_by_id.update({tag.id: tag for tag in zettel.tags})

        return zettels, sorted(tags_by_id.values(), key=lambda tag: tag.name.lower())

    async def fetch_tags(self) -> dict[str, TagNode]:
        if not self.settings.notion_tags_database_id:
            raise NotionConfigurationError(
                "NOTION_TAGS_DATABASE_ID is required when NOTION_TAG_MODE=relation."
            )

        pages = await self._query_database(self.settings.notion_tags_database_id)
        tags: dict[str, TagNode] = {}
        async with self._client() as client:
            for page in pages:
                tag = await self._parse_tag_page(client, page)
                tags[tag.id] = tag
        return tags

    async def _query_database(self, database_id: str) -> list[dict[str, Any]]:
        pages: list[dict[str, Any]] = []
        cursor: str | None = None

        async with self._client() as client:
            while True:
                payload: dict[str, Any] = {"page_size": 100}
                if cursor:
                    payload["start_cursor"] = cursor
                response = await client.post(
                    f"/databases/{database_id}/query",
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

    async def _parse_page(
        self,
        client: httpx.AsyncClient,
        page: dict[str, Any],
        tags_by_id: dict[str, TagNode],
    ) -> Zettel:
        props = page.get("properties", {})

        manual_prop = props.get(self.settings.prop_manual_links)
        project_prop = props.get(self.settings.prop_project)
        source_prop = props.get(self.settings.prop_source)
        tags = await self._tag_values(client, page["id"], props.get(self.settings.prop_tags), tags_by_id)

        return Zettel(
            id=page["id"],
            title=self._title(props.get(self.settings.prop_title)) or "Untitled",
            url=page.get("url", ""),
            tag_ids=[tag.id for tag in tags],
            tags=tags,
            confidence=self._confidence(props.get(self.settings.prop_confidence)),
            type=self._select(props.get(self.settings.prop_type)),
            domain=self._multi_value(project_or_domain=props.get(self.settings.prop_domain)),
            status=self._select(props.get(self.settings.prop_status)),
            manual_links=await self._relation_ids(client, page["id"], manual_prop),
            relation_type=self._select(props.get(self.settings.prop_relation_type)),
            project=await self._relation_or_multi_values(client, page["id"], project_prop),
            source=await self._relation_or_multi_values(client, page["id"], source_prop),
            cluster=self._multi_value(project_or_domain=props.get(self.settings.prop_cluster)),
            graph_x=self._number(props.get(self.settings.prop_graph_x)),
            graph_y=self._number(props.get(self.settings.prop_graph_y)),
            last_edited_time=page.get("last_edited_time"),
        )

    async def _parse_tag_page(self, client: httpx.AsyncClient, page: dict[str, Any]) -> TagNode:
        props = page.get("properties", {})
        category_prop = props.get(self.settings.tag_prop_category)
        color_prop = props.get(self.settings.tag_prop_color)
        return TagNode(
            id=page["id"],
            name=self._title(props.get(self.settings.tag_prop_title)) or "Untitled tag",
            description=self._text(props.get(self.settings.tag_prop_description)) or "",
            category=self._select(category_prop),
            parent_ids=await self._relation_ids(
                client,
                page["id"],
                props.get(self.settings.tag_prop_parent),
            ),
            child_ids=await self._relation_ids(
                client,
                page["id"],
                props.get(self.settings.tag_prop_children),
            ),
            related_ids=await self._relation_ids(
                client,
                page["id"],
                props.get(self.settings.tag_prop_related),
            ),
            weight=self._number(props.get(self.settings.tag_prop_weight)) or 1,
            color=self._select(color_prop) or self._select_color(category_prop),
        )

    async def _tag_values(
        self,
        client: httpx.AsyncClient,
        page_id: str,
        prop: dict[str, Any] | None,
        tags_by_id: dict[str, TagNode],
    ) -> list[TagNode]:
        if not prop:
            return []

        if prop.get("type") == "relation":
            tag_ids = await self._relation_ids(client, page_id, prop)
            tags: list[TagNode] = []
            for tag_id in tag_ids:
                tags.append(tags_by_id.get(tag_id) or TagNode(id=tag_id, name="Unknown tag"))
            return tags

        if prop.get("type") == "multi_select":
            return [
                TagNode(id=self._synthetic_tag_id(name), name=name)
                for name in self._multi_select(prop)
            ]

        return []

    async def _relation_or_multi_values(
        self,
        client: httpx.AsyncClient,
        page_id: str,
        prop: dict[str, Any] | None,
    ) -> list[str]:
        if prop is None:
            return []
        prop_type = prop.get("type")
        if prop_type == "relation":
            relation_ids = await self._relation_ids(client, page_id, prop)
            values = [await self._page_title(client, relation_id) for relation_id in relation_ids]
            return [value for value in values if value]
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

    async def _page_title(self, client: httpx.AsyncClient, page_id: str) -> str:
        if page_id in self._page_title_cache:
            return self._page_title_cache[page_id]

        response = await client.get(f"/pages/{page_id}")
        response.raise_for_status()
        page = response.json()
        for prop in page.get("properties", {}).values():
            if prop.get("type") == "title":
                title = self._title(prop) or page_id
                self._page_title_cache[page_id] = title
                return title

        self._page_title_cache[page_id] = page_id
        return page_id

    def _title(self, prop: dict[str, Any] | None) -> str | None:
        if not prop:
            return None
        if prop.get("type") == "title":
            return "".join(part.get("plain_text", "") for part in prop.get("title", [])).strip()
        if prop.get("type") == "rich_text":
            return "".join(part.get("plain_text", "") for part in prop.get("rich_text", [])).strip()
        return None

    def _text(self, prop: dict[str, Any] | None) -> str | None:
        if not prop:
            return None
        prop_type = prop.get("type")
        if prop_type == "title":
            return self._title(prop)
        if prop_type == "rich_text":
            return "".join(part.get("plain_text", "") for part in prop.get("rich_text", [])).strip()
        if prop_type == "select":
            return self._select(prop)
        if prop_type == "multi_select":
            return ", ".join(self._multi_select(prop))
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
        if not prop or prop.get("type") not in {"select", "status"}:
            return None
        selected = prop.get(prop.get("type"))
        return selected.get("name") if selected else None

    def _select_color(self, prop: dict[str, Any] | None) -> str | None:
        if not prop or prop.get("type") not in {"select", "status"}:
            return None
        selected = prop.get(prop.get("type"))
        return selected.get("color") if selected else None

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

    def _synthetic_tag_id(self, name: str) -> str:
        digest = hashlib.sha1(name.strip().lower().encode("utf-8")).hexdigest()[:12]
        return f"tag:{digest}"
