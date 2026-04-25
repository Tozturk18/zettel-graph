from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field


class TagNode(BaseModel):
    id: str
    name: str
    description: str = ""
    category: str | None = None
    parent_ids: list[str] = Field(default_factory=list)
    child_ids: list[str] = Field(default_factory=list)
    related_ids: list[str] = Field(default_factory=list)
    weight: float = 1
    color: str | None = None


class ZettelNode(BaseModel):
    id: str
    title: str
    url: str
    tag_ids: list[str] = Field(default_factory=list)
    tags: list[TagNode] = Field(default_factory=list)
    confidence: float = 3
    type: str | None = None
    domain: list[str] = Field(default_factory=list)
    status: str | None = None
    manual_links: list[str] = Field(default_factory=list)
    relation_type: str | None = None
    project: list[str] = Field(default_factory=list)
    source: list[str] = Field(default_factory=list)
    cluster: list[str] = Field(default_factory=list)
    graph_x: float | None = None
    graph_y: float | None = None
    last_edited_time: str | None = None


class Zettel(ZettelNode):
    pass


class GraphPosition(BaseModel):
    x: float
    y: float


class GraphNode(BaseModel):
    id: str
    label: str
    url: str
    tag_ids: list[str] = Field(default_factory=list)
    tag_names: list[str] = Field(default_factory=list)
    tag_categories: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    confidence: float
    type: str | None = None
    domain: list[str] = Field(default_factory=list)
    status: str | None = None
    project: list[str] = Field(default_factory=list)
    cluster: list[str] = Field(default_factory=list)
    color: str
    size: float
    connection_count: int
    position: GraphPosition | None = None


class GraphEdge(BaseModel):
    id: str
    source: str
    target: str
    weight: float
    kind: Literal["exact-tag", "hierarchical-tag", "related-tag", "manual", "merged"]
    relation_type: str | None = None
    edge_type: str
    shared_tag_ids: list[str] = Field(default_factory=list)
    shared_tag_names: list[str] = Field(default_factory=list)
    shared_tags: list[str] = Field(default_factory=list)
    evidence_kinds: list[str] = Field(default_factory=list)
    style: Literal["solid", "dashed", "dotted"] = "solid"
    has_manual: bool = False
    strength: Literal["thin", "medium", "strong"]
    is_contradiction: bool = False


class GraphResponse(BaseModel):
    nodes: list[GraphNode]
    edges: list[GraphEdge]
    tags: list[TagNode] = Field(default_factory=list)
    generated_at: datetime
    skipped_dense_tags: list[str] = Field(default_factory=list)


class RelatedNode(BaseModel):
    id: str
    label: str
    weight: float
    kind: Literal["exact-tag", "hierarchical-tag", "related-tag", "manual", "merged"]
    edge_type: str


class ZettelDetail(Zettel):
    related: list[RelatedNode] = Field(default_factory=list)


class SyncResult(BaseModel):
    synced_at: datetime
    zettel_count: int
    edge_count: int
    skipped_dense_tags: list[str] = Field(default_factory=list)


class NotionAuthorization(BaseModel):
    access_token: str
    refresh_token: str | None = None
    bot_id: str | None = None
    workspace_id: str | None = None
    workspace_name: str | None = None
    workspace_icon: str | None = None
    owner: dict[str, Any] | None = None
    connected_at: datetime
    selected_database_id: str | None = None
    selected_database_title: str | None = None
    selected_database_object: str | None = None


class NotionAuthStatus(BaseModel):
    oauth_configured: bool
    connected: bool
    workspace_id: str | None = None
    workspace_name: str | None = None
    selected_database_id: str | None = None
    selected_database_title: str | None = None
    selected_database_object: str | None = None
    uses_static_token: bool = False


class NotionAuthUrlResponse(BaseModel):
    authorization_url: str


class NotionDatabaseOption(BaseModel):
    id: str
    title: str
    url: str | None = None
    object: str = "database"


class SelectDatabaseRequest(BaseModel):
    database_id: str
    title: str | None = None
    object: str = "database"


class SelectDatabaseResult(BaseModel):
    selected_database_id: str
    selected_database_title: str | None = None
    selected_database_object: str | None = None


class HealthResponse(BaseModel):
    status: str
    notion_configured: bool
    oauth_configured: bool
    connected: bool
    selected_database_id: str | None = None
    cache_ttl_seconds: int
