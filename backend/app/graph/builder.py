"""Builds the repository dependency graph (NetworkX) from parsed files."""
from __future__ import annotations

import posixpath
import re
from collections import Counter
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import networkx as nx

from ..parsers.base import ParseResult
from .resolvers import RESOLVERS, ResolverContext

MODULE_MARKERS = {"__init__.py", "package.json", "go.mod", "Cargo.toml", "pom.xml", "build.gradle"}
SOURCE_LANGS = {"Python", "JavaScript", "TypeScript", "Java", "Go", "Rust", "C", "C++"}


@dataclass
class FileEntry:
    path: str
    language: str | None
    parse: ParseResult | None
    is_test: bool = False


@dataclass
class GraphResult:
    graph: nx.DiGraph
    edges: list[dict[str, Any]]
    external: Counter
    stdlib: Counter
    resolved_imports: dict[str, list[dict[str, Any]]]
    modules: dict[str, str]
    cycles: list[list[str]] = field(default_factory=list)


def detect_modules(paths: list[str]) -> dict[str, str]:
    """Map each file to a module: its nearest ancestor directory that looks like a package root,
    otherwise its own directory."""
    marker_dirs: set[str] = set()
    index_dirs: set[str] = set()
    for p in paths:
        name = posixpath.basename(p)
        if name in MODULE_MARKERS:
            marker_dirs.add(posixpath.dirname(p))
        if re.match(r"^index\.(t|j)sx?$", name):
            index_dirs.add(posixpath.dirname(p))
    roots = marker_dirs | index_dirs
    out: dict[str, str] = {}
    for p in paths:
        d = posixpath.dirname(p)
        cur = d
        found = None
        while True:
            if cur in roots and cur != "":
                found = cur
                break
            if not cur:
                break
            cur = posixpath.dirname(cur)
        out[p] = found or d or "(root)"
    return out


def _test_stem(path: str) -> str:
    name = posixpath.basename(path)
    stem = name.split(".")[0]
    stem = re.sub(r"^test_", "", stem)
    stem = re.sub(r"(_test|_spec|Test|Tests|\.test|\.spec)$", "", stem)
    return stem


def build_graph(entries: list[FileEntry], root: Path) -> GraphResult:
    paths = [e.path for e in entries]
    ctx = ResolverContext(root, paths)
    g = nx.DiGraph()
    ext_counter: Counter = Counter()
    std_counter: Counter = Counter()
    edge_map: dict[tuple[str, str], dict[str, Any]] = {}
    resolved: dict[str, list[dict[str, Any]]] = {}
    by_path = {e.path: e for e in entries}

    for e in entries:
        if e.parse is None or not e.language:
            continue
        resolver = RESOLVERS.get(e.language)
        if resolver is None:
            continue
        rows: list[dict[str, Any]] = []
        seen_ext: set[str] = set()
        for ref in e.parse.imports:
            res = resolver(ctx, e.path, ref)
            row = {"raw": ref.raw if not ref.names or ref.level else ref.raw, "line": ref.line, "kind": ref.kind,
                   "resolved": res.targets[0] if res.targets else None, "targets": res.targets,
                   "external": res.external, "stdlib": res.stdlib, "edge": res.kind if res.targets else None}
            if ref.level:
                row["raw"] = "." * ref.level + ref.raw
            rows.append(row)
            if res.external and res.external not in seen_ext:
                seen_ext.add(res.external)
                (std_counter if res.stdlib else ext_counter)[res.external] += 1
            for t in res.targets:
                if t == e.path:
                    continue
                key = (e.path, t)
                cur = edge_map.get(key)
                if cur is None:
                    edge_map[key] = {"source": e.path, "target": t, "kind": res.kind, "reason": res.reason,
                                     "weight": 1, "lines": [ref.line]}
                else:
                    cur["weight"] += 1
                    cur["lines"].append(ref.line)
                    if res.kind == "verified":
                        cur["kind"], cur["reason"] = "verified", None
        resolved[e.path] = rows

    # Inferred relationship: test file -> source file by naming convention.
    sources_by_stem: dict[str, list[str]] = {}
    for e in entries:
        if e.language in SOURCE_LANGS and not e.is_test:
            sources_by_stem.setdefault(posixpath.basename(e.path).split(".")[0], []).append(e.path)
    for e in entries:
        if not (e.is_test and e.language in SOURCE_LANGS):
            continue
        cands = [c for c in sources_by_stem.get(_test_stem(e.path), []) if by_path[c].language == e.language]
        if len(cands) == 1 and (e.path, cands[0]) not in edge_map:
            edge_map[(e.path, cands[0])] = {"source": e.path, "target": cands[0], "kind": "inferred", "weight": 1,
                                            "reason": "Naming convention: test file appears to cover this module.", "lines": []}

    edges = sorted(edge_map.values(), key=lambda x: (x["source"], x["target"]))
    endpoints = {x for ed in edges for x in (ed["source"], ed["target"])}
    for e in entries:
        if (e.language in SOURCE_LANGS and e.parse is not None) or e.path in endpoints:
            g.add_node(e.path)
    for ed in edges:
        g.add_edge(ed["source"], ed["target"], kind=ed["kind"])

    modules = detect_modules(list(g.nodes))
    verified = nx.DiGraph([(s, t) for s, t, d in g.edges(data=True) if d["kind"] == "verified"])
    cycles: list[list[str]] = []
    for comp in nx.strongly_connected_components(verified):
        if len(comp) > 1:
            cycles.append(sorted(comp))
    for n in verified.nodes:
        if verified.has_edge(n, n):
            cycles.append([n])
    cycles.sort(key=lambda c: (-len(c), c))
    return GraphResult(graph=g, edges=edges, external=ext_counter, stdlib=std_counter,
                       resolved_imports=resolved, modules=modules, cycles=cycles)
