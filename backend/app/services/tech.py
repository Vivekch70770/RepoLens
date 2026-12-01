"""Technology detection from manifests, config files and observed imports.

Confidence levels:
  high   - declared in a package manifest (package.json, requirements.txt, go.mod, Cargo.toml, ...)
  medium - seen in source imports, a loosely parsed manifest, or a framework-specific config file
  low    - inferred from file names or extensions only
Anything below "high" is reported with ``heuristic: true``.
"""
from __future__ import annotations

import fnmatch
import json
import posixpath
import re
from collections import Counter
from pathlib import Path
from typing import Any

# name, category, npm deps, python deps, java/gradle markers, compose image markers, file patterns
RULES: list[dict[str, Any]] = [
    {"name": "React", "category": "Frontend", "npm": ["react"], "files": []},
    {"name": "Next.js", "category": "Frontend", "npm": ["next"], "files": ["next.config.*"]},
    {"name": "Vue", "category": "Frontend", "npm": ["vue"], "files": ["*.vue"]},
    {"name": "Angular", "category": "Frontend", "npm": ["@angular/core"], "files": ["angular.json"]},
    {"name": "Express", "category": "Backend", "npm": ["express"], "files": []},
    {"name": "FastAPI", "category": "Backend", "py": ["fastapi"], "files": []},
    {"name": "Flask", "category": "Backend", "py": ["flask"], "files": []},
    {"name": "Django", "category": "Backend", "py": ["django"], "files": ["manage.py"]},
    {"name": "Spring Boot", "category": "Backend", "java": ["spring-boot", "org.springframework.boot"], "files": []},
    {"name": "PostgreSQL", "category": "Database", "npm": ["pg", "pg-promise", "postgres"], "py": ["psycopg2", "psycopg2-binary", "psycopg", "asyncpg"], "compose": ["postgres"], "java": ["postgresql"]},
    {"name": "MongoDB", "category": "Database", "npm": ["mongodb", "mongoose"], "py": ["pymongo", "motor", "mongoengine"], "compose": ["mongo"], "java": ["mongodb"]},
    {"name": "SQLite", "category": "Database", "npm": ["sqlite3", "better-sqlite3"], "py": ["aiosqlite"], "stdlib": ["sqlite3"]},
    {"name": "Redis", "category": "Database", "npm": ["redis", "ioredis"], "py": ["redis", "aioredis"], "compose": ["redis"], "java": ["jedis", "spring-boot-starter-data-redis"]},
    {"name": "Docker", "category": "DevOps", "files": ["Dockerfile", "Dockerfile.*", "docker-compose.y*ml", "compose.y*ml"]},
    {"name": "TypeScript", "category": "Language", "npm": ["typescript"], "files": ["tsconfig.json"]},
    {"name": "Node.js", "category": "Runtime", "files": ["package.json"]},
    {"name": "Python", "category": "Language", "files": ["requirements*.txt", "pyproject.toml", "setup.py", "Pipfile"]},
    {"name": "Java", "category": "Language", "files": ["pom.xml", "build.gradle", "build.gradle.kts"]},
    {"name": "Go", "category": "Language", "files": ["go.mod"]},
    {"name": "Rust", "category": "Language", "files": ["Cargo.toml"]},
]
LANGUAGE_BY_FILES = {"Python": "Python", "TypeScript": "TypeScript", "Java": "Java", "Go": "Go", "Rust": "Rust"}


def _norm(name: str) -> str:
    return re.sub(r"[-_.]+", "-", name.lower())


def detect_technologies(root: Path, paths: list[str], languages: dict[str, int], externals: Counter, stdlib: Counter) -> list[dict[str, Any]]:
    def read(rel: str) -> str:
        try:
            return (root / rel).read_text(encoding="utf-8", errors="replace")[:300_000]
        except OSError:
            return ""

    npm: dict[str, str] = {}
    py_high: dict[str, str] = {}
    py_loose: dict[str, str] = {}
    java_text: list[tuple[str, str]] = []
    compose_text: list[tuple[str, str]] = []
    for p in paths:
        name = posixpath.basename(p)
        if name == "package.json":
            try:
                data = json.loads(read(p))
            except ValueError:
                continue
            if isinstance(data, dict):
                for key in ("dependencies", "devDependencies", "peerDependencies"):
                    for dep in (data.get(key) or {}):
                        npm.setdefault(dep, p)
        elif fnmatch.fnmatch(name, "requirements*.txt"):
            for line in read(p).splitlines():
                m = re.match(r"^\s*([A-Za-z0-9][A-Za-z0-9_.-]*)", line)
                if m and not line.strip().startswith(("#", "-")):
                    py_high.setdefault(_norm(m.group(1)), p)
        elif name in ("pyproject.toml", "Pipfile", "setup.py", "setup.cfg"):
            for m in re.finditer(r"[\"']?([A-Za-z0-9][A-Za-z0-9_.-]{1,})(?:\[[^\]]*\])?\s*(?:[<>=~!]=?|[\"'\s,\]])", read(p)):
                py_loose.setdefault(_norm(m.group(1)), p)
        elif name in ("pom.xml", "build.gradle", "build.gradle.kts"):
            java_text.append((p, read(p).lower()))
        elif fnmatch.fnmatch(name, "docker-compose*.y*ml") or fnmatch.fnmatch(name, "compose*.y*ml") or fnmatch.fnmatch(name, "Dockerfile*"):
            compose_text.append((p, read(p).lower()))

    ext_norm = {_norm(k): k for k in externals}
    found: list[dict[str, Any]] = []
    for rule in RULES:
        evidence: list[tuple[str, str]] = []  # (confidence, text)
        for dep in rule.get("npm", []):
            if dep in npm:
                evidence.append(("high", f"'{dep}' declared in {npm[dep]}"))
            elif dep in externals:
                evidence.append(("medium", f"'{dep}' imported in source"))
        for dep in rule.get("py", []):
            n = _norm(dep)
            if n in py_high:
                evidence.append(("high", f"'{dep}' listed in {py_high[n]}"))
            elif n in py_loose:
                evidence.append(("medium", f"'{dep}' mentioned in {py_loose[n]}"))
            elif n in ext_norm:
                evidence.append(("medium", f"'{dep}' imported in source"))
        for dep in rule.get("stdlib", []):
            if dep in stdlib:
                evidence.append(("medium", f"standard-library module '{dep}' imported"))
        for marker in rule.get("java", []):
            for p, text in java_text:
                if marker in text:
                    evidence.append(("high", f"'{marker}' referenced in {p}"))
                    break
        for marker in rule.get("compose", []):
            for p, text in compose_text:
                if re.search(rf"\bimage:\s*['\"]?{re.escape(marker)}\b", text) or re.search(rf"^\s*from\s+{re.escape(marker)}\b", text, re.M):
                    evidence.append(("medium", f"'{marker}' image referenced in {p}"))
                    break
        for pat in rule.get("files", []):
            hit = next((p for p in paths if fnmatch.fnmatch(posixpath.basename(p), pat)), None)
            if hit:
                lvl = "high" if rule["name"] in {"Docker", "Node.js", "Python", "Java", "Go", "Rust"} and "*" not in pat and not pat.startswith("*") else "medium"
                if rule["name"] in {"Vue"}:
                    lvl = "low"
                evidence.append((lvl, f"file present: {hit}"))
                break
        if rule["name"] in LANGUAGE_BY_FILES and languages.get(LANGUAGE_BY_FILES[rule["name"]], 0) > 0:
            evidence.append(("medium", f"{languages[LANGUAGE_BY_FILES[rule['name']]]} {LANGUAGE_BY_FILES[rule['name']]} source files"))
        if not evidence:
            continue
        rank = {"high": 3, "medium": 2, "low": 1}
        best = max(evidence, key=lambda e: rank[e[0]])[0]
        found.append({
            "name": rule["name"], "category": rule["category"], "confidence": best,
            "heuristic": best != "high", "evidence": [e[1] for e in evidence][:5],
        })
    order = {"Frontend": 0, "Backend": 1, "Database": 2, "DevOps": 3, "Language": 4, "Runtime": 5}
    found.sort(key=lambda t: (order.get(t["category"], 9), t["name"]))
    return found
