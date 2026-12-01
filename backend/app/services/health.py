"""Transparent repository health assessment.

The score is a weighted checklist of *indicators*. It does not measure correctness, security
or overall code quality, and it should not be used as a quality guarantee.
"""
from __future__ import annotations

import posixpath
from typing import Any

from .insights import HIGH_COUPLING, LARGE_FILE_LOC, SOURCE_LANGS

DISCLAIMER = ("This score summarises a fixed set of static indicators (documentation, tests, dependency structure, "
              "maintainability metrics, organisation). It does not guarantee code quality, correctness or security.")


def _crit(key: str, category: str, name: str, max_points: float, points: float | None, detail: str) -> dict[str, Any]:
    return {"key": key, "category": category, "name": name, "max": max_points,
            "points": None if points is None else round(points, 1), "measured": points is not None, "detail": detail}


def compute_health(records: list[dict[str, Any]], cycles: list[list[str]], graph_stats: dict[str, Any]) -> dict[str, Any]:
    paths = [r["path"] for r in records]
    root = {posixpath.basename(p).lower(): r for p, r in ((r["path"], r) for r in records) if "/" not in p}
    code = [r for r in records if r["language"] in SOURCE_LANGS]
    src = [r for r in code if not r["is_test"]]
    tests = [r for r in code if r["is_test"]]
    crit: list[dict[str, Any]] = []

    # Documentation (25)
    readme = next((r for n, r in root.items() if n.startswith("readme")), None)
    crit.append(_crit("readme", "Documentation", "README present", 8, 8 if readme else 0,
                      "A README exists at the repository root." if readme else "No README at the repository root."))
    n_lines = (readme["loc"] + readme["comment_lines"]) if readme else 0
    crit.append(_crit("readme-depth", "Documentation", "README has substance (≥ 30 non-blank lines)", 5,
                      5 if n_lines >= 30 else (n_lines / 30 * 5 if readme else 0),
                      f"README has {n_lines} non-blank lines." if readme else "No README to assess."))
    extra = any(p.lower().startswith(("docs/", "doc/")) for p in paths) or any(
        n.startswith(("contributing", "changelog", "architecture")) for n in root)
    crit.append(_crit("extra-docs", "Documentation", "Additional documentation", 4, 4 if extra else 0,
                      "Found docs/ or CONTRIBUTING / CHANGELOG / ARCHITECTURE files." if extra else "No docs/ folder or CONTRIBUTING / CHANGELOG / ARCHITECTURE files."))
    code_loc = sum(r["loc"] for r in code)
    code_comment = sum(r["comment_lines"] for r in code)
    if code_loc:
        ratio = code_comment / (code_loc + code_comment)
        crit.append(_crit("comments", "Documentation", "Comment & docstring density (target ≥ 10%)", 8, min(1, ratio / 0.10) * 8,
                          f"{ratio * 100:.1f}% of non-blank source lines are comments or docstrings."))
    else:
        crit.append(_crit("comments", "Documentation", "Comment & docstring density (target ≥ 10%)", 8, None, "No source code to measure."))

    # Testing (25)
    if src or tests:
        crit.append(_crit("tests-present", "Testing", "Test files present", 15, 15 if tests else 0,
                          f"{len(tests)} test file(s) detected by naming conventions." if tests else "No test files detected by naming conventions."))
        r = len(tests) / len(src) if src else 1.0
        crit.append(_crit("tests-ratio", "Testing", "Test-to-source file ratio (target ≥ 0.25)", 10, min(1, r / 0.25) * 10,
                          f"{len(tests)} test file(s) vs {len(src)} source file(s) (ratio {r:.2f})."))
    else:
        crit.append(_crit("tests-present", "Testing", "Test files present", 15, None, "No supported source code."))
        crit.append(_crit("tests-ratio", "Testing", "Test-to-source file ratio (target ≥ 0.25)", 10, None, "No supported source code."))

    # Dependency complexity (20)
    parsed_src = [r for r in src if r["parser_ok"]]
    if parsed_src:
        pts = max(0, 10 - 3 * len(cycles))
        crit.append(_crit("cycles", "Dependency complexity", "Circular dependencies", 10, pts,
                          f"{len(cycles)} circular dependency group(s) among verified imports (−3 points each)."))
        nodes = max(graph_stats.get("nodes", 0), 1)
        hot = sum(1 for r in records if r["in_degree"] + r["out_degree"] >= HIGH_COUPLING)
        share = hot / nodes
        crit.append(_crit("coupling", "Dependency complexity", f"Highly coupled files (≥ {HIGH_COUPLING} dependencies)", 10,
                          10 * max(0.0, 1 - share / 0.10), f"{hot} of {nodes} graph nodes ({share * 100:.1f}%); 0 points at ≥ 10%."))
    else:
        crit.append(_crit("cycles", "Dependency complexity", "Circular dependencies", 10, None, "No parsed source files."))
        crit.append(_crit("coupling", "Dependency complexity", f"Highly coupled files (≥ {HIGH_COUPLING} dependencies)", 10, None, "No parsed source files."))

    # Maintainability (20)
    fns = [f for r in src for f in r["functions"]]
    if fns:
        simple = sum(1 for f in fns if f["complexity"] <= 10) / len(fns)
        crit.append(_crit("complexity", "Maintainability", "Functions with estimated complexity ≤ 10", 10, simple * 10,
                          f"{simple * 100:.0f}% of {len(fns)} functions."))
    else:
        crit.append(_crit("complexity", "Maintainability", "Functions with estimated complexity ≤ 10", 10, None, "No functions were extracted."))
    if src:
        small = sum(1 for r in src if r["loc"] <= LARGE_FILE_LOC) / len(src)
        crit.append(_crit("file-size", "Maintainability", f"Source files ≤ {LARGE_FILE_LOC} lines of code", 10, small * 10,
                          f"{small * 100:.0f}% of {len(src)} source files."))
    else:
        crit.append(_crit("file-size", "Maintainability", f"Source files ≤ {LARGE_FILE_LOC} lines of code", 10, None, "No source files."))

    # Organization (10)
    names = {posixpath.basename(p).lower() for p in paths}
    has_license = any(n.startswith(("license", "copying", "unlicense")) for n in root)
    crit.append(_crit("license", "Organization", "License file", 3, 3 if has_license else 0, "LICENSE found." if has_license else "No LICENSE at the root."))
    manifests = {"package.json", "pyproject.toml", "requirements.txt", "setup.py", "pom.xml", "build.gradle", "go.mod", "cargo.toml", "pipfile"}
    has_manifest = bool(names & manifests)
    crit.append(_crit("manifest", "Organization", "Dependency manifest", 2, 2 if has_manifest else 0, "Package manifest found." if has_manifest else "No recognised package manifest."))
    crit.append(_crit("gitignore", "Organization", ".gitignore", 2, 2 if ".gitignore" in root else 0, ".gitignore found." if ".gitignore" in root else "No .gitignore at the root."))
    ci = any(p.startswith((".github/workflows/", ".circleci/")) or posixpath.basename(p) in {".gitlab-ci.yml", "jenkinsfile", "azure-pipelines.yml"} for p in paths)
    crit.append(_crit("ci", "Organization", "CI configuration", 1, 1 if ci else 0, "CI configuration found." if ci else "No recognised CI configuration."))
    root_files = len(root)
    crit.append(_crit("root-clutter", "Organization", "Tidy repository root (≤ 20 files)", 2, 2 if root_files <= 20 else 0, f"{root_files} files at the root."))

    measured = [c for c in crit if c["measured"]]
    max_total = sum(c["max"] for c in measured)
    got = sum(c["points"] for c in measured)
    score = round(got / max_total * 100) if max_total else None
    categories: dict[str, dict[str, Any]] = {}
    for c in measured:
        cat = categories.setdefault(c["category"], {"points": 0.0, "max": 0.0})
        cat["points"] += c["points"]
        cat["max"] += c["max"]
    label = None if score is None else ("Strong indicators" if score >= 80 else "Moderate indicators" if score >= 60 else "Needs attention" if score >= 40 else "Weak indicators")
    return {
        "score": score, "label": label, "criteria": crit,
        "categories": [{"name": k, "points": round(v["points"], 1), "max": v["max"]} for k, v in categories.items()],
        "unmeasured": [c["name"] for c in crit if not c["measured"]],
        "method": "score = round(100 × points earned ÷ points available), counting only criteria that could be measured for this repository.",
        "disclaimer": DISCLAIMER,
    }
