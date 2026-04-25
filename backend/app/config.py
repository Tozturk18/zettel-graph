from functools import lru_cache

from typing import Literal

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    notion_token: str = ""
    notion_zettels_database_id: str = ""
    notion_oauth_client_id: str = ""
    notion_oauth_client_secret: str = ""
    notion_oauth_redirect_uri: str = "http://localhost:8000/api/auth/notion/callback"
    notion_auth_url: str = "https://api.notion.com/v1/oauth/authorize"
    frontend_url: str = "http://localhost:5173"
    cache_ttl_seconds: int = 300
    cache_db_path: str = "cache/zettel_cache.sqlite3"
    dense_tag_node_cap: int = 75
    notion_version: str = "2022-06-28"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    notion_tags_database_id: str = ""
    notion_tag_mode: Literal["relation", "multi_select"] = "relation"
    enable_hierarchical_tag_edges: bool = True
    enable_related_tag_edges: bool = True
    enable_exact_tag_edges: bool = True

    prop_title: str = Field("Title", alias="NOTION_PROPERTY_TITLE")
    prop_tags: str = Field("Tags", alias="NOTION_PROPERTY_TAGS")
    prop_confidence: str = Field("Confidence", alias="NOTION_PROPERTY_CONFIDENCE")
    prop_type: str = Field("Type", alias="NOTION_PROPERTY_TYPE")
    prop_domain: str = Field("Domain", alias="NOTION_PROPERTY_DOMAIN")
    prop_status: str = Field("Status", alias="NOTION_PROPERTY_STATUS")
    prop_manual_links: str = Field("Links", alias="NOTION_PROPERTY_MANUAL_LINKS")
    prop_relation_type: str = Field("Relation Type", alias="NOTION_PROPERTY_RELATION_TYPE")
    prop_project: str = Field("Project", alias="NOTION_PROPERTY_PROJECT")
    prop_source: str = Field("Source", alias="NOTION_PROPERTY_SOURCE")
    prop_graph_x: str = Field("Graph X", alias="NOTION_PROPERTY_GRAPH_X")
    prop_graph_y: str = Field("Graph Y", alias="NOTION_PROPERTY_GRAPH_Y")
    prop_cluster: str = Field("Cluster", alias="NOTION_PROPERTY_CLUSTER")

    tag_prop_title: str = Field("Name", alias="NOTION_TAG_PROPERTY_TITLE")
    tag_prop_description: str = Field("Description", alias="NOTION_TAG_PROPERTY_DESCRIPTION")
    tag_prop_category: str = Field("Category", alias="NOTION_TAG_PROPERTY_CATEGORY")
    tag_prop_parent: str = Field("Parent Tag", alias="NOTION_TAG_PROPERTY_PARENT")
    tag_prop_children: str = Field("Child Tags", alias="NOTION_TAG_PROPERTY_CHILDREN")
    tag_prop_related: str = Field("Related Tags", alias="NOTION_TAG_PROPERTY_RELATED")
    tag_prop_weight: str = Field("Weight", alias="NOTION_TAG_PROPERTY_WEIGHT")
    tag_prop_color: str = Field("Color", alias="NOTION_TAG_PROPERTY_COLOR")

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        populate_by_name=True,
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def static_integration_configured(self) -> bool:
        return bool(self.notion_token and self.notion_zettels_database_id)

    @property
    def oauth_configured(self) -> bool:
        return bool(
            self.notion_oauth_client_id
            and self.notion_oauth_client_secret
            and self.notion_oauth_redirect_uri
        )

    @property
    def notion_configured(self) -> bool:
        return self.oauth_configured or self.static_integration_configured


@lru_cache
def get_settings() -> Settings:
    return Settings()
