"""The analysis pipeline: scan -> parse -> graph -> analytics -> insights -> health."""
from __future__ import annotations

import posixpath
import time
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

import networkx as nx

from .. import parsers
from ..config import VERSION, Settings
from ..graph.builder import SOURCE_LANGS, FileEntry, build_graph
from ..parsers import all_parsers, get_parser
from ..security import is_sensitive_filename, redact
from .health import compute_health
from .insights import detect_patterns, generate_insights
from .languages import count_lines, detect_language, is_test_path
from .scanner import AnalysisLimitError, scan_repository
from .tech import detect_technologies

_ = parsers  # ensure adapters are registered


class AnalysisTimeout(AnalysisLimitError):
    pass


class Progress:
    """Progress reporting plus cooperative timeout checks."""

    def __init__(self, callback: Callable[[str, int], None] | None, timeout: int) -> None:
        self.callback = callback
        self.deadline = time.monotonic() + timeout
        self._last = -1

    def check(self) -> None:
        if time.monotonic() > self.deadline:
            raise AnalysisTimeout("The analysis exceeded the configured time limit.")

    def update(self, stage: str, pct: int) -> None:
        self.check()
        if self.callback and pct != self._last:
            self._last = pct
            self.callback(stage, pct)


def language_support() -> list[dict[str, Any]]:
    rows = [{"language": p.language, "level": p.support, "features": list(p.features), "extensions": list(p.extensions), "notes": p.notes}
            for p in all_parsers().values()]
    order = {"full": 0, "basic": 1}
    rows.sort(key=lambda r: (order.get(r["level"], 2), r["language"]))
    rows.append({"language": "Everything else", "level": "stats-only", "features": ["files", "lines of code", "comments/blank lines (where syntax known)"],
                 "extensions": [], "notes": "Unsupported languages still receive file and line statistics."})
    return rows


def _bucket(c: int) -> str:
    return "1-5" if c <= 5 else "6-10" if c <= 10 else "11-20" if c <= 20 else "21-50" if c <= 50 else ">50"


def analyze_directory(root: Path, settings: Settings, progress: Progress, name: str,
                      source: dict[str, Any]) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    progress.update("scanning", 25)
    scan = scan_repository(root, max_files=settings.max_files, max_bytes=settings.max_repo_mb * 1024 * 1024)
    records: list[dict[str, Any]] = []
    entries: list[FileEntry] = []
    max_parse = settings.max_file_kb * 1024
    max_store = settings.max_stored_file_kb * 1024
    secret_files: list[str] = []
    total = max(len(scan.files), 1)
    skipped_large = 0

    for i, sf in enumerate(scan.files):
        if i % 25 == 0:
            progress.update("parsing", 30 + int(40 * i / total))
        language, category = detect_language(sf.path)
        sensitive = is_sensitive_filename(posixpath.basename(sf.path))
        text = ""
        too_large = sf.size > max_parse
        if too_large:
            skipped_large += 1
        elif not sensitive:
            try:
                text = sf.abs_path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                text = ""
        parse = None
        parser = get_parser(language)
        if parser and text:
            try:
                parse = parser.parse(text, sf.path)
            except Exception as exc:  # a parser bug must never abort the whole analysis
                from ..parsers.base import ParseResult
                parse = ParseResult(parser=parser.__class__.__name__, ok=False, error=f"Parser error: {type(exc).__name__}")
        code, comment, blank = count_lines(text, language, parse.comment_lines if parse else None) if text else (0, 0, 0)
        total_lines = code + comment + blank
        content = None
        hidden = None
        truncated = False
        redactions = 0
        if sensitive:
            hidden = "Content hidden: file name suggests it may contain credentials."
            secret_files.append(sf.path)
        elif too_large:
            hidden = "Content not stored: file exceeds the per-file size limit."
        elif text:
            truncated = len(text.encode("utf-8", "replace")) > max_store
            content, redactions = redact(text[:max_store])
            if redactions:
                secret_files.append(sf.path)
        is_test = is_test_path(sf.path)
        funcs = [{"name": f.name, "line": f.line, "end_line": f.end_line, "complexity": f.complexity, "kind": f.kind,
                  "parent": f.parent} for f in (parse.functions if parse else [])][:1000]
        classes = [{"name": c.name, "line": c.line, "kind": c.kind, "methods": c.methods} for c in (parse.classes if parse else [])][:500]
        rec = {
            "path": sf.path, "name": posixpath.basename(sf.path), "ext": posixpath.splitext(sf.path)[1].lower(),
            "language": language, "category": category, "size": sf.size, "total_lines": total_lines, "loc": code,
            "comment_lines": comment, "blank_lines": blank, "functions": funcs, "classes": classes,
            "n_functions": len(funcs), "n_classes": sum(1 for c in classes if c["kind"] in ("class", "struct")),
            "imports": [], "in_deps": [], "out_deps": [], "in_degree": 0, "out_degree": 0, "module": None,
            "parser": parse.parser if parse else None, "parser_ok": bool(parse and parse.ok),
            "parse_error": parse.error if parse else None, "is_test": is_test,
            "content": content, "content_truncated": truncated, "content_hidden": hidden, "redactions": redactions,
            "max_complexity": max((f["complexity"] for f in funcs), default=0),
        }
        records.append(rec)
        entries.append(FileEntry(path=sf.path, language=language, parse=parse, is_test=is_test))

    progress.update("graph", 72)
    gr = build_graph(entries, root)
    by_path = {r["path"]: r for r in records}
    for e in gr.edges:
        s, t = by_path[e["source"]], by_path[e["target"]]
        s["out_deps"].append({"path": t["path"], "kind": e["kind"], "reason": e["reason"]})
        t["in_deps"].append({"path": s["path"], "kind": e["kind"], "reason": e["reason"]})
    for r in records:
        r["out_degree"], r["in_degree"] = len(r["out_deps"]), len(r["in_deps"])
        r["imports"] = gr.resolved_imports.get(r["path"], [])
        r["module"] = gr.modules.get(r["path"])

    progress.update("analytics", 82)
    g = gr.graph
    n_ver = sum(1 for e in gr.edges if e["kind"] == "verified")
    n_inf = len(gr.edges) - n_ver
    n = g.number_of_nodes()
    graph_stats = {
        "nodes": n, "edges_verified": n_ver, "edges_inferred": n_inf,
        "density": round(nx.density(g), 5) if n > 1 else 0.0,
        "avg_degree": round(2 * g.number_of_edges() / n, 2) if n else 0.0,
        "weak_components": nx.number_weakly_connected_components(g) if n else 0,
        "circular_dependency_groups": len(gr.cycles),
        "external_packages": [{"name": k, "files": v} for k, v in gr.external.most_common(25)],
        "external_package_total": len(gr.external),
        "stdlib_or_builtin_modules": [{"name": k, "files": v} for k, v in gr.stdlib.most_common(10)],
    }
    code_recs = [r for r in records if r["category"] in ("code", "markup") and r["language"]]
    lang_agg: dict[str, dict[str, int]] = defaultdict(lambda: {"files": 0, "code": 0, "comment": 0, "blank": 0})
    for r in code_recs:
        a = lang_agg[r["language"]]
        a["files"] += 1; a["code"] += r["loc"]; a["comment"] += r["comment_lines"]; a["blank"] += r["blank_lines"]
    total_code = sum(a["code"] for a in lang_agg.values()) or 1
    langs = sorted(({"language": k, **v, "pct_code": round(v["code"] / total_code * 100, 1)} for k, v in lang_agg.items()),
                   key=lambda x: -x["code"])
    ext_agg: dict[str, dict[str, int]] = defaultdict(lambda: {"files": 0, "size": 0})
    for r in records:
        key = r["ext"] or (r["name"] if r["name"] else "(none)")
        ext_agg[key]["files"] += 1; ext_agg[key]["size"] += r["size"]
    file_types = sorted(({"ext": k, **v} for k, v in ext_agg.items()), key=lambda x: -x["files"])[:20]
    all_fns = [(f["complexity"], r["path"], f) for r in records for f in r["functions"] if r["language"] in SOURCE_LANGS]
    dist = Counter(_bucket(c) for c, _, _ in all_fns)
    complexity = {
        "measured_functions": len(all_fns),
        "average": round(sum(c for c, _, _ in all_fns) / len(all_fns), 2) if all_fns else None,
        "max": max((c for c, _, _ in all_fns), default=None),
        "distribution": [{"bucket": b, "functions": dist.get(b, 0)} for b in ("1-5", "6-10", "11-20", "21-50", ">50")],
        "top": [{"path": p, "name": f["name"], "line": f["line"], "complexity": c}
                for c, p, f in sorted(all_fns, key=lambda x: -x[0])[:15]],
        "note": "Estimated cyclomatic complexity (1 + branching constructs). Exact for Python/JS/TS parsing; approximate for regex-based adapters.",
    }
    analytics = {
        "totals": {
            "files": len(records), "directories": len(scan.directories), "size_bytes": sum(r["size"] for r in records),
            "lines_of_code": sum(r["loc"] for r in code_recs), "comment_lines": sum(r["comment_lines"] for r in code_recs),
            "blank_lines": sum(r["blank_lines"] for r in code_recs), "total_lines_all_text": sum(r["total_lines"] for r in records),
            "functions": sum(r["n_functions"] for r in records), "classes": sum(r["n_classes"] for r in records),
            "source_files": sum(1 for r in records if r["language"] in SOURCE_LANGS),
            "test_files": sum(1 for r in records if r["is_test"] and r["language"] in SOURCE_LANGS),
        },
        "languages": langs, "file_types": file_types,
        "largest_files": [{"path": r["path"], "loc": r["loc"], "size": r["size"], "language": r["language"]}
                          for r in sorted(records, key=lambda r: (-r["loc"], -r["size"]))[:10]],
        "most_connected": [{"path": r["path"], "in": r["in_degree"], "out": r["out_degree"], "total": r["in_degree"] + r["out_degree"]}
                           for r in sorted(records, key=lambda r: -(r["in_degree"] + r["out_degree"])) if r["in_degree"] + r["out_degree"] > 0][:10],
        "complexity": complexity, "graph": graph_stats, "circular_dependencies": gr.cycles[:50],
    }

    progress.update("insights", 90)
    lang_files = {k: v["files"] for k, v in lang_agg.items()}
    technologies = detect_technologies(root, [r["path"] for r in records], lang_files, gr.external, gr.stdlib)
    insights = generate_insights(records, gr.cycles, graph_stats)
    if secret_files:
        insights.append({"id": "secret-like-content", "category": "Security", "severity": "info", "basis": "heuristic",
                         "title": f"{len(secret_files)} file(s) contain credential-like content (hidden)",
                         "description": "Possible secrets were redacted and are not stored or displayed by RepoLens. Review these files and rotate any real credentials.",
                         "evidence": secret_files[:25]})
    health = compute_health(records, gr.cycles, graph_stats)

    nodes = []
    for node in g.nodes:
        r = by_path[node]
        nodes.append({"id": node, "label": r["name"], "folder": posixpath.dirname(node), "language": r["language"], "loc": r["loc"],
                      "size": r["size"], "functions": r["n_functions"], "classes": r["n_classes"], "max_complexity": r["max_complexity"],
                      "in_degree": r["in_degree"], "out_degree": r["out_degree"], "module": r["module"], "is_test": r["is_test"]})
    edges = [{"source": e["source"], "target": e["target"], "kind": e["kind"], "reason": e["reason"], "weight": e["weight"]} for e in gr.edges]
    truncated = False
    if len(nodes) > settings.max_graph_nodes:
        nodes.sort(key=lambda x: -(x["in_degree"] + x["out_degree"]))
        nodes = nodes[: settings.max_graph_nodes]
        keep = {x["id"] for x in nodes}
        edges = [e for e in edges if e["source"] in keep and e["target"] in keep]
        truncated = True

    meta = {
        "name": name, "source": source, "analyzed_at": datetime.now(timezone.utc).isoformat(), "repolens_version": VERSION,
        "skipped": {**scan.skipped, "over_size_limit": skipped_large}, "file_limit_reached": scan.truncated,
        "warnings": ([f"Only the first {settings.max_files} files were analysed."] if scan.truncated else [])
                    + ([f"Graph limited to the {settings.max_graph_nodes} most connected files."] if truncated else [])
                    + ([f"{sum(1 for r in records if r['parse_error'])} file(s) had parse errors (partial results)."] if any(r["parse_error"] for r in records) else []),
    }
    result = {
        "meta": meta, "analytics": analytics, "technologies": technologies, "patterns": detect_patterns([r["path"] for r in records]),
        "insights": insights, "health": health, "graph": {"nodes": nodes, "edges": edges, "truncated": truncated},
        "external_dependencies": graph_stats["external_packages"], "language_support": language_support(),
    }
    return records, result
