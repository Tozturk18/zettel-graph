from __future__ import annotations

import json
import sqlite3
import time
from pathlib import Path
from typing import TypeVar

from pydantic import BaseModel, TypeAdapter, ValidationError

from app.models import GraphResponse, NotionAuthorization, TagNode, Zettel

ModelT = TypeVar("ModelT", bound=BaseModel)


class GraphCache:
    """Small SQLite-backed key/value cache for synced Notion data and graphs."""

    def __init__(self, db_path: str) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._ensure_schema()

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.db_path)

    def _ensure_schema(self) -> None:
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS cache_entries (
                    key TEXT PRIMARY KEY,
                    value TEXT NOT NULL,
                    updated_at REAL NOT NULL
                )
                """
            )

    def set_json(self, key: str, value: object) -> None:
        payload = json.dumps(value, separators=(",", ":"), ensure_ascii=False, default=str)
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO cache_entries (key, value, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    value = excluded.value,
                    updated_at = excluded.updated_at
                """,
                (key, payload, time.time()),
            )

    def delete(self, key: str) -> None:
        with self._connect() as conn:
            conn.execute("DELETE FROM cache_entries WHERE key = ?", (key,))

    def delete_many(self, keys: list[str]) -> None:
        with self._connect() as conn:
            conn.executemany("DELETE FROM cache_entries WHERE key = ?", [(key,) for key in keys])

    def get_json(self, key: str, max_age_seconds: int | None = None) -> object | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT value, updated_at FROM cache_entries WHERE key = ?",
                (key,),
            ).fetchone()

        if row is None:
            return None

        value, updated_at = row
        if max_age_seconds is not None and time.time() - updated_at > max_age_seconds:
            return None
        return json.loads(value)

    def set_zettels(self, zettels: list[Zettel]) -> None:
        self.set_json("zettels", [zettel.model_dump(mode="json") for zettel in zettels])

    def get_zettels(self, max_age_seconds: int | None = None) -> list[Zettel] | None:
        payload = self.get_json("zettels", max_age_seconds)
        if payload is None:
            return None
        try:
            return TypeAdapter(list[Zettel]).validate_python(payload)
        except ValidationError:
            self.delete("zettels")
            return None

    def set_tags(self, tags: list[TagNode]) -> None:
        self.set_json("tags", [tag.model_dump(mode="json") for tag in tags])

    def get_tags(self, max_age_seconds: int | None = None) -> list[TagNode] | None:
        payload = self.get_json("tags", max_age_seconds)
        if payload is None:
            return None
        try:
            return TypeAdapter(list[TagNode]).validate_python(payload)
        except ValidationError:
            self.delete("tags")
            return None

    def set_graph(self, graph: GraphResponse) -> None:
        self.set_json("graph", graph.model_dump(mode="json"))

    def get_graph(self, max_age_seconds: int | None = None) -> GraphResponse | None:
        payload = self.get_json("graph", max_age_seconds)
        if payload is None:
            return None
        try:
            return GraphResponse.model_validate(payload)
        except ValidationError:
            self.delete("graph")
            return None

    def set_oauth_state(self, state: str) -> None:
        self.set_json("notion_oauth_state", {"state": state})

    def consume_oauth_state(self, state: str, max_age_seconds: int = 600) -> bool:
        payload = self.get_json("notion_oauth_state", max_age_seconds=max_age_seconds)
        self.delete("notion_oauth_state")
        return bool(isinstance(payload, dict) and payload.get("state") == state)

    def set_notion_authorization(self, authorization: NotionAuthorization) -> None:
        self.set_json("notion_authorization", authorization.model_dump(mode="json"))

    def get_notion_authorization(self) -> NotionAuthorization | None:
        payload = self.get_json("notion_authorization")
        if payload is None:
            return None
        return NotionAuthorization.model_validate(payload)
