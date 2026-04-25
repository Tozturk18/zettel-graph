from __future__ import annotations

import base64
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlencode, urlsplit, urlunsplit

import httpx

from app.config import Settings
from app.models import NotionAuthorization, NotionDatabaseOption


class NotionOAuthConfigurationError(RuntimeError):
    pass


class NotionOAuthClient:
    base_url = "https://api.notion.com/v1"

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    def authorization_url(self, state: str) -> str:
        if not self.settings.oauth_configured:
            raise NotionOAuthConfigurationError(
                "Notion OAuth is not configured. Set NOTION_OAUTH_CLIENT_ID, NOTION_OAUTH_CLIENT_SECRET, and NOTION_OAUTH_REDIRECT_URI."
            )

        params = {
            "owner": "user",
            "client_id": self.settings.notion_oauth_client_id,
            "redirect_uri": self.settings.notion_oauth_redirect_uri,
            "response_type": "code",
            "state": state,
        }
        authorize_base = _without_query(self.settings.notion_auth_url)
        return f"{authorize_base}?{urlencode(params)}"

    async def exchange_code(self, code: str) -> NotionAuthorization:
        if not self.settings.oauth_configured:
            raise NotionOAuthConfigurationError("Notion OAuth is not configured.")

        response = await self._oauth_post(
            {
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": self.settings.notion_oauth_redirect_uri,
            }
        )
        body = response.json()
        return NotionAuthorization(
            access_token=body["access_token"],
            refresh_token=body.get("refresh_token"),
            bot_id=body.get("bot_id"),
            workspace_id=body.get("workspace_id"),
            workspace_name=body.get("workspace_name"),
            workspace_icon=body.get("workspace_icon"),
            owner=body.get("owner"),
            connected_at=datetime.now(timezone.utc),
        )

    async def list_databases(self, access_token: str, query: str = "") -> list[NotionDatabaseOption]:
        databases: list[NotionDatabaseOption] = []
        cursor: str | None = None

        async with self._api_client(access_token) as client:
            while True:
                payload: dict[str, Any] = {
                    "page_size": 100,
                    "filter": {"property": "object", "value": "database"},
                }
                if query:
                    payload["query"] = query
                if cursor:
                    payload["start_cursor"] = cursor

                response = await client.post("/search", json=payload)
                response.raise_for_status()
                body = response.json()
                for item in body.get("results", []):
                    if item.get("object") == "database":
                        databases.append(
                            NotionDatabaseOption(
                                id=item["id"],
                                title=_plain_text(item.get("title", [])) or "Untitled database",
                                url=item.get("url"),
                                object=item.get("object", "database"),
                            )
                        )
                if not body.get("has_more"):
                    break
                cursor = body.get("next_cursor")

        return sorted(databases, key=lambda database: database.title.lower())

    async def _oauth_post(self, payload: dict[str, Any]) -> httpx.Response:
        credentials = (
            f"{self.settings.notion_oauth_client_id}:{self.settings.notion_oauth_client_secret}"
        )
        encoded = base64.b64encode(credentials.encode("utf-8")).decode("ascii")
        async with httpx.AsyncClient(base_url=self.base_url, timeout=30) as client:
            response = await client.post(
                "/oauth/token",
                json=payload,
                headers={
                    "Accept": "application/json",
                    "Authorization": f"Basic {encoded}",
                    "Content-Type": "application/json",
                },
            )
            response.raise_for_status()
            return response

    def _api_client(self, access_token: str) -> httpx.AsyncClient:
        return httpx.AsyncClient(
            base_url=self.base_url,
            timeout=30,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Notion-Version": self.settings.notion_version,
                "Content-Type": "application/json",
            },
        )


def _plain_text(parts: list[dict[str, Any]]) -> str:
    return "".join(part.get("plain_text", "") for part in parts).strip()


def _without_query(url: str) -> str:
    parts = urlsplit(url)
    return urlunsplit((parts.scheme, parts.netloc, parts.path, "", ""))
