"""Rule-based architectural insights. Every insight states its basis; none is a confirmed bug."""
from __future__ import annotations

import posixpath
import re
from typing import Any

LARGE_FILE_LOC = 500
COMPLEX_FUNCTION = 15
VERY_COMPLEX_FUNCTION = 30
HIGH_COUPLING = 15
SOURCE_LANGS = {"Python", "JavaScript", "TypeScript", "Java", "Go", "Rust", "C", "C++"}
_ENTRY_STEMS = {"main", "index", "app", "__main__", "__init__", "cli", "manage", "wsgi", "asgi", "server", "setup", "conftest",
                "config", "settings", "lib", "mod", "build", "gulpfile", "webpack", "rollup", "vite", "jest", "eslint"}
_ENTRY_DIRS = {"scripts", "examples", "example", "docs", "migrations", "alembic", "public", "bin", "cmd", "pages", "app", "routes", "fixtures", "benchmarks", "tools"}


def is_entry_like(path: str) -> bool:
    name = posixpath.basename(path)
    stem = name.split(".")[0].lower()
    if stem in _ENTRY_STEMS or ".config." in name or name.endswith(".d.ts") or name.startswith(("test_", "conftest")):
        return True
    parts = path.split("/")[:-1]
    framework_dirs = {"app", "pages", "routes"}  # file-system routing only applies to JS/TS frameworks
    js_like = path.endswith((".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs", ".mts", ".cts"))
    if any(p in _ENTRY_DIRS and (js_like or p not in framework_dirs) for p in parts):
        return True
    return stem.endswith("application") or stem in {"main"}


def _ins(id_: str, category: str, severity: str, basis: str, title: str, description: str, evidence: list[str] | None = None) -> dict[str, Any]:
    return {"id": id_, "category": category, "severity": severity, "basis": basis, "title": title,
            "description": description, "evidence": (evidence or [])[:25]}


def detect_patterns(paths: list[str]) -> list[dict[str, Any]]:
    dirs = {p for path in paths for p in path.split("/")[:-1]}
    top = {path.split("/")[0] for path in paths if "/" in path}
    out: list[dict[str, Any]] = []

    def add(name: str, why: str) -> None:
        out.append({"name": name, "basis": "heuristic", "evidence": why})

    if {"frontend", "backend"} <= top or {"client", "server"} <= top or {"web", "api"} <= top or {"web", "server"} <= top:
        add("Client / server split", "Top-level directories separate frontend and backend code.")
    if {"models", "views", "controllers"} & dirs and len({"models", "views", "controllers"} & dirs) >= 2:
        add("MVC-style layout", "Directories named " + ", ".join(sorted({"models", "views", "controllers"} & dirs)) + " found.")
    if len({"services", "repositories", "controllers", "routes", "api", "handlers", "models", "schemas"} & dirs) >= 3:
        add("Layered architecture", "Several layer directories (" + ", ".join(sorted({"services", "repositories", "controllers", "routes", "api", "handlers", "models", "schemas"} & dirs)) + ") found.")
    if {"components", "hooks"} <= dirs or ("components" in dirs and "pages" in dirs):
        add("Component-based UI", "components/ together with hooks/ or pages/ directories found.")
    if {"packages", "apps"} & top or sum(1 for p in paths if posixpath.basename(p) == "package.json") >= 3:
        add("Monorepo / multi-package", "Multiple package manifests or packages/ apps/ directories found.")
    if sum(1 for p in paths if posixpath.basename(p).lower().startswith("dockerfile")) >= 2:
        add("Multi-service containers", "Several Dockerfiles found.")
    if {"plugins", "extensions", "adapters"} & dirs:
        add("Plugin / adapter structure", "Directories named plugins, extensions or adapters found.")
    return out


def generate_insights(records: list[dict[str, Any]], cycles: list[list[str]], graph_stats: dict[str, Any]) -> list[dict[str, Any]]:
    out: list[dict[str, Any]] = []
    paths = [r["path"] for r in records]
    code = [r for r in records if r["language"] in SOURCE_LANGS]
    root_names = {posixpath.basename(p).lower() for p in paths if "/" not in p}

    # --- facts about repository files
    if not any(n.startswith("readme") for n in root_names):
        out.append(_ins("missing-readme", "Documentation", "warning", "fact", "No README found",
                        "No README file exists at the repository root."))
    if not any(n.startswith(("license", "copying", "unlicense")) for n in root_names):
        out.append(_ins("missing-license", "Documentation", "warning", "fact", "No license file found",
                        "No LICENSE file exists at the repository root, so reuse terms are unclear."))
    has_tests = any(r["is_test"] and r["language"] in SOURCE_LANGS for r in records)
    if code and not has_tests:
        out.append(_ins("missing-tests", "Testing", "warning", "heuristic", "No test files detected",
                        "No test directories or files matching common naming conventions were found. Tests may exist under unconventional names."))
    docs_present = any(p.lower().startswith(("docs/", "doc/")) for p in paths)
    if code and not docs_present and len(code) > 20:
        out.append(_ins("missing-docs-dir", "Documentation", "info", "fact", "No docs/ directory",
                        "The repository has a sizeable codebase but no docs/ directory."))

    # --- static analysis facts
    if cycles:
        out.append(_ins("circular-dependencies", "Dependencies", "warning", "static-analysis",
                        f"{len(cycles)} circular dependency group(s)",
                        "Files in each group import each other directly or transitively (verified import edges only). "
                        "Cycles are not always bugs but make code harder to change and test.",
                        [" ↔ ".join(c[:4]) + (" …" if len(c) > 4 else "") for c in cycles]))
    large = sorted((r for r in code if r["loc"] > LARGE_FILE_LOC and not r["is_test"]), key=lambda r: -r["loc"])
    if large:
        out.append(_ins("large-files", "Maintainability", "info", "static-analysis", f"{len(large)} large source file(s)",
                        f"Source files above {LARGE_FILE_LOC} lines of code may be doing too much.",
                        [f"{r['path']} ({r['loc']} LOC)" for r in large]))
    complex_fns = []
    for r in code:
        for f in r["functions"]:
            if f["complexity"] >= COMPLEX_FUNCTION:
                complex_fns.append((f["complexity"], r["path"], f["name"], f["line"]))
    if complex_fns:
        complex_fns.sort(reverse=True)
        worst = complex_fns[0][0]
        out.append(_ins("complex-functions", "Maintainability", "warning" if worst >= VERY_COMPLEX_FUNCTION else "info", "static-analysis",
                        f"{len(complex_fns)} function(s) with estimated complexity ≥ {COMPLEX_FUNCTION}",
                        "Cyclomatic complexity is estimated from branching constructs; high values suggest functions that are hard to test.",
                        [f"{p}:{ln} {n}() — {c}" for c, p, n, ln in complex_fns]))

    # --- coupling & unused (heuristics)
    coupled = sorted((r for r in records if r["in_degree"] + r["out_degree"] >= HIGH_COUPLING),
                     key=lambda r: -(r["in_degree"] + r["out_degree"]))
    if coupled:
        out.append(_ins("high-coupling", "Dependencies", "info", "static-analysis", f"{len(coupled)} highly coupled file(s)",
                        f"Files with {HIGH_COUPLING}+ combined incoming and outgoing internal dependencies are change hot-spots.",
                        [f"{r['path']} (in {r['in_degree']}, out {r['out_degree']})" for r in coupled]))
    if graph_stats.get("edges_verified", 0) >= 3:
        unused = [r["path"] for r in code if r["in_degree"] == 0 and not r["is_test"] and not is_entry_like(r["path"])
                  and r["parser_ok"]]
        if unused:
            out.append(_ins("unused-modules", "Dependencies", "info", "heuristic", f"{len(unused)} potentially unused internal module(s)",
                            "These files are not imported by any other analysed file. They may be entry points, dynamically loaded, "
                            "framework-routed or genuinely unused — treat this list as a starting point for review, not as proof.",
                            unused))
    return out
