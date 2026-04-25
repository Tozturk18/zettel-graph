from __future__ import annotations

import hashlib
import math
from collections import defaultdict
from datetime import datetime, timezone
from itertools import combinations

from app.models import GraphEdge, GraphNode, GraphPosition, GraphResponse, Zettel


def build_graph(zettels: list[Zettel], dense_tag_node_cap: int = 75) -> GraphResponse:
    """Build a graph using tag indexes plus explicit manual links."""

    zettel_by_id = {zettel.id: zettel for zettel in zettels}
    shared_tags_by_pair: dict[tuple[str, str], set[str]] = defaultdict(set)
    tag_index: dict[str, list[str]] = defaultdict(list)
    skipped_dense_tags: list[str] = []

    for zettel in zettels:
        for tag in set(zettel.tags):
            tag_index[tag].append(zettel.id)

    for tag, node_ids in tag_index.items():
        if len(node_ids) > dense_tag_node_cap:
            skipped_dense_tags.append(tag)
            continue
        for source, target in combinations(sorted(node_ids), 2):
            shared_tags_by_pair[(source, target)].add(tag)

    edges_by_pair: dict[tuple[str, str], GraphEdge] = {}

    for pair, shared_tags in shared_tags_by_pair.items():
        source, target = pair
        edge = _make_edge(
            source=source,
            target=target,
            source_zettel=zettel_by_id[source],
            target_zettel=zettel_by_id[target],
            shared_tags=sorted(shared_tags),
            manual=False,
            relation_type=None,
        )
        edges_by_pair[pair] = edge

    for zettel in zettels:
        for linked_id in zettel.manual_links:
            if linked_id not in zettel_by_id or linked_id == zettel.id:
                continue
            pair = _pair_key(zettel.id, linked_id)
            shared_tags = sorted(shared_tags_by_pair.get(pair, set()))
            edges_by_pair[pair] = _make_edge(
                source=zettel.id,
                target=linked_id,
                source_zettel=zettel,
                target_zettel=zettel_by_id[linked_id],
                shared_tags=shared_tags,
                manual=True,
                relation_type=zettel.relation_type,
            )

    edges = sorted(edges_by_pair.values(), key=lambda edge: (-edge.weight, edge.id))
    degree_by_id: dict[str, int] = defaultdict(int)
    for edge in edges:
        degree_by_id[edge.source] += 1
        degree_by_id[edge.target] += 1

    nodes = [
        _make_node(zettel, degree_by_id.get(zettel.id, 0))
        for zettel in sorted(zettels, key=lambda item: item.title.lower())
    ]

    return GraphResponse(
        nodes=nodes,
        edges=edges,
        generated_at=datetime.now(timezone.utc),
        skipped_dense_tags=sorted(skipped_dense_tags),
    )


def _make_node(zettel: Zettel, degree: int) -> GraphNode:
    color_seed = _node_color_seed(zettel)
    position = None
    if zettel.graph_x is not None and zettel.graph_y is not None:
        position = GraphPosition(x=zettel.graph_x, y=zettel.graph_y)

    return GraphNode(
        id=zettel.id,
        label=zettel.title,
        url=zettel.url,
        tags=zettel.tags,
        confidence=zettel.confidence,
        type=zettel.type,
        domain=zettel.domain,
        status=zettel.status,
        project=zettel.project,
        cluster=zettel.cluster,
        color=_stable_color(color_seed),
        size=min(58, 24 + degree * 3.5),
        connection_count=degree,
        position=position,
    )


def _make_edge(
    source: str,
    target: str,
    source_zettel: Zettel,
    target_zettel: Zettel,
    shared_tags: list[str],
    manual: bool,
    relation_type: str | None,
) -> GraphEdge:
    tag_similarity = _tag_similarity(source_zettel.tags, target_zettel.tags, len(shared_tags))
    confidence_boost = ((source_zettel.confidence + target_zettel.confidence) / 2) / 5
    manual_boost = 1 if manual else 0
    weight = min(
        1.0,
        0.55 * tag_similarity + 0.30 * confidence_boost + 0.50 * manual_boost,
    )
    edge_type = (relation_type or ("manual" if manual else "auto")).strip() or "auto"
    is_contradiction = "contradiction" in edge_type.lower()

    return GraphEdge(
        id=f"{'manual' if manual else 'auto'}:{source}:{target}",
        source=source,
        target=target,
        weight=round(weight, 4),
        kind="manual" if manual else "auto",
        edge_type=edge_type,
        shared_tags=shared_tags,
        strength=_edge_strength(weight),
        is_contradiction=is_contradiction,
    )


def _tag_similarity(tags_a: list[str], tags_b: list[str], shared_count: int) -> float:
    if not tags_a or not tags_b or shared_count == 0:
        return 0
    return shared_count / math.sqrt(len(set(tags_a)) * len(set(tags_b)))


def _edge_strength(weight: float) -> str:
    if weight < 0.25:
        return "thin"
    if weight <= 0.6:
        return "medium"
    return "strong"


def _pair_key(source: str, target: str) -> tuple[str, str]:
    return tuple(sorted((source, target)))


def _node_color_seed(zettel: Zettel) -> str:
    if zettel.domain:
        return zettel.domain[0]
    if zettel.project:
        return zettel.project[0]
    if zettel.type:
        return zettel.type
    return "Uncategorized"


def _stable_color(seed: str) -> str:
    digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
    hue = int(digest[:8], 16) % 360
    saturation = 58 + int(digest[8:10], 16) % 12
    lightness = 42 + int(digest[10:12], 16) % 12
    return _hsl_to_hex(hue / 360, saturation / 100, lightness / 100)


def _hsl_to_hex(hue: float, saturation: float, lightness: float) -> str:
    def hue_to_rgb(p: float, q: float, t: float) -> float:
        if t < 0:
            t += 1
        if t > 1:
            t -= 1
        if t < 1 / 6:
            return p + (q - p) * 6 * t
        if t < 1 / 2:
            return q
        if t < 2 / 3:
            return p + (q - p) * (2 / 3 - t) * 6
        return p

    if saturation == 0:
        r = g = b = lightness
    else:
        q = lightness * (1 + saturation) if lightness < 0.5 else lightness + saturation - lightness * saturation
        p = 2 * lightness - q
        r = hue_to_rgb(p, q, hue + 1 / 3)
        g = hue_to_rgb(p, q, hue)
        b = hue_to_rgb(p, q, hue - 1 / 3)
    return f"#{round(r * 255):02x}{round(g * 255):02x}{round(b * 255):02x}"
