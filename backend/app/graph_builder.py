from __future__ import annotations

import hashlib
import math
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from itertools import combinations

from app.models import GraphEdge, GraphNode, GraphPosition, GraphResponse, TagNode, Zettel


@dataclass
class EdgeEvidence:
    exact_tag_ids: set[str] = field(default_factory=set)
    hierarchy_pairs: set[tuple[str, str]] = field(default_factory=set)
    related_pairs: set[tuple[str, str]] = field(default_factory=set)
    manual: bool = False
    relation_type: str | None = None


def build_graph(
    zettels: list[Zettel],
    tags: list[TagNode] | None = None,
    dense_tag_node_cap: int = 75,
    enable_exact_tag_edges: bool = True,
    enable_hierarchical_tag_edges: bool = True,
    enable_related_tag_edges: bool = True,
) -> GraphResponse:
    """Build a graph from relation-based Tags DB metadata plus explicit links."""

    tags = tags or []
    tags_by_id = {tag.id: tag for tag in tags}
    zettel_by_id = {zettel.id: zettel for zettel in zettels}
    evidence_by_pair: dict[tuple[str, str], EdgeEvidence] = defaultdict(EdgeEvidence)
    tag_index: dict[str, list[str]] = defaultdict(list)
    skipped_dense_tags: list[str] = []

    for zettel in zettels:
        for tag_id in set(zettel.tag_ids):
            tag_index[tag_id].append(zettel.id)

    if enable_exact_tag_edges:
        for tag_id, node_ids in tag_index.items():
            if len(node_ids) > dense_tag_node_cap:
                skipped_dense_tags.append(_tag_name(tag_id, tags_by_id))
                continue
            for source, target in combinations(sorted(node_ids), 2):
                evidence_by_pair[(source, target)].exact_tag_ids.add(tag_id)

    if enable_hierarchical_tag_edges or enable_related_tag_edges:
        for source_zettel, target_zettel in combinations(zettels, 2):
            pair = _pair_key(source_zettel.id, target_zettel.id)
            source_tag_ids = set(source_zettel.tag_ids)
            target_tag_ids = set(target_zettel.tag_ids)
            if not source_tag_ids or not target_tag_ids:
                continue

            for source_tag_id in source_tag_ids:
                source_tag = tags_by_id.get(source_tag_id)
                if source_tag is None:
                    continue
                for target_tag_id in target_tag_ids:
                    target_tag = tags_by_id.get(target_tag_id)
                    if target_tag is None or source_tag_id == target_tag_id:
                        continue
                    tag_pair = _pair_key(source_tag_id, target_tag_id)
                    if enable_hierarchical_tag_edges and tags_are_parent_child(source_tag, target_tag):
                        evidence_by_pair[pair].hierarchy_pairs.add(tag_pair)
                    if enable_related_tag_edges and tags_are_related(source_tag, target_tag):
                        evidence_by_pair[pair].related_pairs.add(tag_pair)

    for zettel in zettels:
        for linked_id in zettel.manual_links:
            if linked_id not in zettel_by_id or linked_id == zettel.id:
                continue
            pair = _pair_key(zettel.id, linked_id)
            evidence = evidence_by_pair[pair]
            evidence.manual = True
            if zettel.relation_type:
                evidence.relation_type = zettel.relation_type

    edges = sorted(
        [
            _make_edge(pair, evidence, zettel_by_id, tags_by_id)
            for pair, evidence in evidence_by_pair.items()
            if _has_evidence(evidence)
        ],
        key=lambda edge: (-edge.weight, edge.id),
    )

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
        tags=sorted(tags, key=lambda tag: tag.name.lower()),
        generated_at=datetime.now(timezone.utc),
        skipped_dense_tags=sorted(set(skipped_dense_tags)),
    )


def get_parent_ids(tag: TagNode) -> set[str]:
    return set(tag.parent_ids)


def get_child_ids(tag: TagNode) -> set[str]:
    return set(tag.child_ids)


def get_related_ids(tag: TagNode) -> set[str]:
    return set(tag.related_ids)


def tags_are_related(tag_a: TagNode, tag_b: TagNode) -> bool:
    return tag_b.id in get_related_ids(tag_a) or tag_a.id in get_related_ids(tag_b)


def tags_are_parent_child(tag_a: TagNode, tag_b: TagNode) -> bool:
    return (
        tag_b.id in get_parent_ids(tag_a)
        or tag_b.id in get_child_ids(tag_a)
        or tag_a.id in get_parent_ids(tag_b)
        or tag_a.id in get_child_ids(tag_b)
    )


def _make_node(zettel: Zettel, degree: int) -> GraphNode:
    color_seed = _node_color_seed(zettel)
    position = None
    if zettel.graph_x is not None and zettel.graph_y is not None:
        position = GraphPosition(x=zettel.graph_x, y=zettel.graph_y)

    tag_names = [tag.name for tag in zettel.tags]
    tag_categories = sorted({tag.category for tag in zettel.tags if tag.category})

    return GraphNode(
        id=zettel.id,
        label=zettel.title,
        url=zettel.url,
        tag_ids=zettel.tag_ids,
        tag_names=tag_names,
        tag_categories=tag_categories,
        tags=tag_names,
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
    pair: tuple[str, str],
    evidence: EdgeEvidence,
    zettel_by_id: dict[str, Zettel],
    tags_by_id: dict[str, TagNode],
) -> GraphEdge:
    source, target = pair
    source_zettel = zettel_by_id[source]
    target_zettel = zettel_by_id[target]
    denom = _tag_score_denominator(source_zettel, target_zettel)

    exact_tag_score = len(evidence.exact_tag_ids) / denom
    hierarchy_score = len(evidence.hierarchy_pairs) / denom
    related_tag_score = len(evidence.related_pairs) / denom
    confidence_boost = ((source_zettel.confidence + target_zettel.confidence) / 2) / 5
    manual_boost = 1.0 if evidence.manual else 0.0
    matched_tag_ids = _matched_tag_ids(evidence)
    tag_weight_boost = _tag_weight_boost(matched_tag_ids, tags_by_id)

    weight = min(
        1.0,
        0.45 * exact_tag_score
        + 0.20 * hierarchy_score
        + 0.15 * related_tag_score
        + 0.15 * confidence_boost
        + 0.20 * tag_weight_boost
        + 0.50 * manual_boost,
    )
    kind = _edge_kind(evidence)
    relation_type = evidence.relation_type
    edge_type = (relation_type or kind).strip() or kind
    is_contradiction = "contradict" in edge_type.lower()
    style = _edge_style(kind, is_contradiction)
    evidence_kinds = _evidence_kinds(evidence)
    shared_tag_ids = sorted(matched_tag_ids)
    shared_tag_names = [_tag_name(tag_id, tags_by_id) for tag_id in shared_tag_ids]

    return GraphEdge(
        id=f"{kind}:{source}:{target}",
        source=source,
        target=target,
        weight=round(weight, 4),
        kind=kind,
        relation_type=relation_type,
        edge_type=edge_type,
        shared_tag_ids=shared_tag_ids,
        shared_tag_names=shared_tag_names,
        shared_tags=shared_tag_names,
        evidence_kinds=evidence_kinds,
        style=style,
        has_manual=evidence.manual,
        strength=_edge_strength(weight),
        is_contradiction=is_contradiction,
    )


def _tag_score_denominator(source_zettel: Zettel, target_zettel: Zettel) -> float:
    source_count = max(1, len(set(source_zettel.tag_ids)))
    target_count = max(1, len(set(target_zettel.tag_ids)))
    return math.sqrt(source_count * target_count)


def _matched_tag_ids(evidence: EdgeEvidence) -> set[str]:
    tag_ids = set(evidence.exact_tag_ids)
    for source_tag_id, target_tag_id in evidence.hierarchy_pairs | evidence.related_pairs:
        tag_ids.add(source_tag_id)
        tag_ids.add(target_tag_id)
    return tag_ids


def _tag_weight_boost(tag_ids: set[str], tags_by_id: dict[str, TagNode]) -> float:
    weights = [
        min(1.0, max(0.0, (tags_by_id[tag_id].weight or 0) / 5))
        for tag_id in tag_ids
        if tag_id in tags_by_id
    ]
    if not weights:
        return 0
    return sum(weights) / len(weights)


def _edge_kind(evidence: EdgeEvidence) -> str:
    sources = _evidence_kinds(evidence)
    if len(sources) > 1:
        return "merged"
    return sources[0]


def _evidence_kinds(evidence: EdgeEvidence) -> list[str]:
    sources: list[str] = []
    if evidence.manual:
        sources.append("manual")
    if evidence.exact_tag_ids:
        sources.append("exact-tag")
    if evidence.hierarchy_pairs:
        sources.append("hierarchical-tag")
    if evidence.related_pairs:
        sources.append("related-tag")
    return sources


def _edge_style(kind: str, is_contradiction: bool) -> str:
    if is_contradiction or kind == "hierarchical-tag":
        return "dashed"
    if kind == "related-tag":
        return "dotted"
    return "solid"


def _has_evidence(evidence: EdgeEvidence) -> bool:
    return bool(
        evidence.manual
        or evidence.exact_tag_ids
        or evidence.hierarchy_pairs
        or evidence.related_pairs
    )


def _edge_strength(weight: float) -> str:
    if weight < 0.25:
        return "thin"
    if weight <= 0.6:
        return "medium"
    return "strong"


def _pair_key(source: str, target: str) -> tuple[str, str]:
    return tuple(sorted((source, target)))


def _tag_name(tag_id: str, tags_by_id: dict[str, TagNode]) -> str:
    return tags_by_id[tag_id].name if tag_id in tags_by_id else tag_id


def _node_color_seed(zettel: Zettel) -> str:
    if zettel.domain:
        return zettel.domain[0]
    if zettel.project:
        return zettel.project[0]
    if zettel.type:
        return zettel.type
    if zettel.tags and zettel.tags[0].category:
        return zettel.tags[0].category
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
