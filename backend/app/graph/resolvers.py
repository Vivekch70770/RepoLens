"""Import resolution: turns raw import specifiers into repository files.

Each resolver returns a ``Resolution``. ``verified`` means a static import statement was
mapped to a concrete file by deterministic rules. ``inferred`` means the mapping relied on
heuristics (e.g. Go package imports, C include search, Rust ``use`` paths).
"""
from __future__ import annotations

import json
import posixpath
import re
import sys
from dataclasses import dataclass, field
from pathlib import Path

from ..parsers.base import ImportRef

JS_EXTS = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".json", ".vue", ".svelte")
_JS_SWAP = {".js": (".ts", ".tsx"), ".jsx": (".tsx",), ".mjs": (".mts",), ".cjs": (".cts",)}
STDLIB_PY = set(getattr(sys, "stdlib_module_names", ())) | {"__future__"}
RUST_STD = {"std", "core", "alloc", "proc_macro", "test"}


@dataclass
class Resolution:
    targets: list[str] = field(default_factory=list)
    external: str | None = None
    stdlib: bool = False
    kind: str = "verified"  # verified | inferred
    reason: str | None = None


def _strip_json_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    text = re.sub(r"(^|[^:\"'])//[^\n]*", r"\1", text)
    return re.sub(r",(\s*[}\]])", r"\1", text)


class ResolverContext:
    def __init__(self, root: Path, paths: list[str]) -> None:
        self.root = root
        self.paths = set(paths)
        self.dirs: dict[str, list[str]] = {}
        for p in paths:
            self.dirs.setdefault(posixpath.dirname(p), []).append(p)
        self.by_basename: dict[str, list[str]] = {}
        for p in paths:
            self.by_basename.setdefault(posixpath.basename(p), []).append(p)
        self._py_index = self._build_py_index()
        self._py_tops = {k.split(".")[0] for k in self._py_index}
        self._ts_configs = self._load_ts_configs()
        self._java_index = self._build_suffix_index(".java")
        self._go_modules = self._load_go_modules()

    # ---- file helpers
    def read(self, rel: str) -> str:
        try:
            return (self.root / rel).read_text(encoding="utf-8", errors="replace")[:200_000]
        except OSError:
            return ""

    # ---- Python
    def _build_py_index(self) -> dict[str, str]:
        pys = [p for p in self.paths if p.endswith((".py", ".pyi"))]
        pyset = set(pys)
        roots: set[str] = {""}
        if any(p.startswith("src/") for p in pys):
            roots.add("src")
        for p in pys:
            d = posixpath.dirname(p)
            while d and f"{d}/__init__.py" in pyset:
                d = posixpath.dirname(d)
            roots.add(d)
        index: dict[str, str] = {}
        for root in sorted(roots, key=lambda r: -len(r)):
            prefix = f"{root}/" if root else ""
            for p in sorted(pys):
                if not p.startswith(prefix):
                    continue
                rel = p[len(prefix):]
                mod = rel.rsplit(".", 1)[0]
                parts = mod.split("/")
                if parts[-1] == "__init__":
                    parts = parts[:-1]
                if not parts or not all(s.isidentifier() for s in parts):
                    continue
                index.setdefault(".".join(parts), p)
        return index

    def py_module_file(self, base_dir: str, dotted: str) -> str | None:
        rel = posixpath.normpath(posixpath.join(base_dir, dotted.replace(".", "/"))) if dotted else base_dir
        if rel == ".":
            rel = ""
        for cand in (f"{rel}.py", f"{rel}.pyi", f"{rel}/__init__.py"):
            if cand.lstrip("/") in self.paths and not cand.startswith("/"):
                return cand
        return None

    # ---- TypeScript / JavaScript
    def _load_ts_configs(self) -> dict[str, dict]:
        configs: dict[str, dict] = {}
        for p in self.paths:
            if posixpath.basename(p) in ("tsconfig.json", "jsconfig.json"):
                try:
                    data = json.loads(_strip_json_comments(self.read(p)))
                except (ValueError, TypeError):
                    continue
                opts = data.get("compilerOptions") or {}
                d = posixpath.dirname(p)
                base = posixpath.normpath(posixpath.join(d, opts.get("baseUrl", "."))) if opts.get("baseUrl") is not None else None
                paths = opts.get("paths") or {}
                if base is not None or paths:
                    configs.setdefault(d, {"base": base, "paths": paths, "dir": d})
        return configs

    def nearest_ts_config(self, file: str) -> dict | None:
        d = posixpath.dirname(file)
        while True:
            if d in self._ts_configs:
                return self._ts_configs[d]
            if not d:
                return None
            d = posixpath.dirname(d)

    def js_try(self, base: str) -> str | None:
        base = posixpath.normpath(base)
        if base.startswith("..") or base == ".":
            return None
        if base in self.paths:
            return base
        ext = posixpath.splitext(base)[1]
        for alt in _JS_SWAP.get(ext, ()):
            cand = base[: -len(ext)] + alt
            if cand in self.paths:
                return cand
        for e in JS_EXTS:
            if base + e in self.paths:
                return base + e
        for e in JS_EXTS:
            cand = f"{base}/index{e}"
            if cand in self.paths:
                return cand
        return None

    # ---- Java
    def _build_suffix_index(self, ext: str) -> dict[str, str]:
        index: dict[str, str] = {}
        for p in sorted(self.paths):
            if not p.endswith(ext):
                continue
            parts = p[: -len(ext)].split("/")
            for i in range(len(parts)):
                index.setdefault(".".join(parts[i:]), p)
        return index

    # ---- Go
    def _load_go_modules(self) -> dict[str, str]:
        mods: dict[str, str] = {}
        for p in self.paths:
            if posixpath.basename(p) == "go.mod":
                m = re.search(r"^\s*module\s+(\S+)", self.read(p), re.M)
                if m:
                    mods[m.group(1)] = posixpath.dirname(p)
        return mods


# --------------------------------------------------------------------------- per-language
def resolve_python(ctx: ResolverContext, file: str, ref: ImportRef) -> Resolution:
    if ref.level > 0:
        base = posixpath.dirname(file)
        for _ in range(ref.level - 1):
            base = posixpath.dirname(base)
        targets: list[str] = []
        for name in ref.names:
            sub = ctx.py_module_file(base, f"{ref.raw}.{name}" if ref.raw else name)
            if sub:
                targets.append(sub)
        if not targets:
            mod = ctx.py_module_file(base, ref.raw) if ref.raw else ctx.py_module_file(base, "")
            if mod:
                targets.append(mod)
            elif not ref.raw and f"{base}/__init__.py" in ctx.paths:
                targets.append(f"{base}/__init__.py")
        return Resolution(targets=sorted(set(targets)))
    raw = ref.raw
    idx = ctx._py_index
    targets = []
    for name in ref.names:
        full = f"{raw}.{name}"
        if full in idx:
            targets.append(idx[full])
    if not targets:
        parts = raw.split(".")
        for i in range(len(parts), 0, -1):
            cand = ".".join(parts[:i])
            if cand in idx:
                targets.append(idx[cand])
                break
    if targets:
        return Resolution(targets=sorted(set(targets)))
    top = raw.split(".")[0]
    if top in ctx._py_tops:
        return Resolution()  # internal but unresolved (e.g. attribute import)
    if top in STDLIB_PY:
        return Resolution(stdlib=True, external=top)
    return Resolution(external=top) if top else Resolution()


def _js_external_name(spec: str) -> str:
    if spec.startswith("node:"):
        return spec
    parts = spec.split("/")
    return "/".join(parts[:2]) if spec.startswith("@") and len(parts) > 1 else parts[0]


def resolve_js(ctx: ResolverContext, file: str, ref: ImportRef) -> Resolution:
    spec = ref.raw.split("?")[0]
    d = posixpath.dirname(file)
    if spec.startswith("."):
        hit = ctx.js_try(posixpath.join(d, spec))
        return Resolution(targets=[hit] if hit else [])
    cfg = ctx.nearest_ts_config(file)
    if cfg:
        for pattern, subs in cfg["paths"].items():
            star = pattern.endswith("*")
            prefix = pattern[:-1] if star else pattern
            if (star and spec.startswith(prefix)) or spec == pattern:
                rest = spec[len(prefix):] if star else ""
                for sub in subs:
                    sub_base = sub[:-1] + rest if sub.endswith("*") else sub
                    root = cfg["base"] if cfg["base"] is not None else cfg["dir"]
                    hit = ctx.js_try(posixpath.join(root, sub_base))
                    if hit:
                        return Resolution(targets=[hit])
        if cfg["base"] is not None:
            hit = ctx.js_try(posixpath.join(cfg["base"], spec))
            if hit:
                return Resolution(targets=[hit])
    if spec.startswith(("@/", "~/", "#/")):
        src_root = posixpath.join(cfg["dir"] if cfg else "", "src")
        hit = ctx.js_try(posixpath.join(src_root, spec[2:])) or ctx.js_try(posixpath.join(cfg["dir"] if cfg else "", spec[2:]))
        return Resolution(targets=[hit] if hit else [])
    name = _js_external_name(spec)
    return Resolution(external=name, stdlib=name.startswith("node:") or name in _NODE_BUILTINS)


_NODE_BUILTINS = {"fs", "path", "os", "http", "https", "url", "util", "events", "stream", "crypto", "child_process",
                  "assert", "buffer", "zlib", "net", "tls", "readline", "querystring", "timers", "cluster", "worker_threads"}


def resolve_java(ctx: ResolverContext, file: str, ref: ImportRef) -> Resolution:
    raw = ref.raw
    if raw.endswith(".*"):
        return Resolution()
    idx = ctx._java_index
    cand = raw
    while cand:
        if cand in idx:
            return Resolution(targets=[idx[cand]])
        cand = cand.rpartition(".")[0]  # static import of a member -> try the enclosing class
    top = raw.split(".")
    if top[0] in ("java", "javax", "jdk", "sun"):
        return Resolution(stdlib=True, external=top[0])
    return Resolution(external=".".join(top[:2]))


def resolve_c(ctx: ResolverContext, file: str, ref: ImportRef) -> Resolution:
    raw = ref.raw
    is_system = "system" in ref.names
    d = posixpath.dirname(file)
    if not is_system:
        direct = posixpath.normpath(posixpath.join(d, raw))
        if direct in ctx.paths:
            return Resolution(targets=[direct])
    matches = [p for p in ctx.by_basename.get(posixpath.basename(raw), []) if p.endswith(raw.lstrip("./"))]
    if len(matches) == 1 and matches[0] != file:
        return Resolution(targets=matches, kind="inferred", reason="Include resolved by file name search (include paths are not known).")
    if is_system or not matches:
        return Resolution(stdlib=is_system, external=raw if not is_system else "system headers")
    return Resolution()


def resolve_go(ctx: ResolverContext, file: str, ref: ImportRef) -> Resolution:
    for mod, mdir in ctx._go_modules.items():
        if ref.raw == mod or ref.raw.startswith(mod + "/"):
            sub = ref.raw[len(mod):].lstrip("/")
            pkg_dir = posixpath.normpath(posixpath.join(mdir, sub)) if (mdir or sub) else ""
            pkg_dir = "" if pkg_dir == "." else pkg_dir
            files = [p for p in ctx.dirs.get(pkg_dir, []) if p.endswith(".go") and not p.endswith("_test.go") and p != file]
            if files:
                return Resolution(targets=sorted(files)[:30], kind="inferred",
                                  reason="Go imports packages, not files; edge targets every file in the package directory.")
            return Resolution()
    first = ref.raw.split("/")[0]
    if "." not in first:
        return Resolution(stdlib=True, external=first)
    return Resolution(external="/".join(ref.raw.split("/")[:3]))


def resolve_rust(ctx: ResolverContext, file: str, ref: ImportRef) -> Resolution:
    d = posixpath.dirname(file)
    stem = posixpath.splitext(posixpath.basename(file))[0]
    if ref.kind == "mod":
        bases = [d] if stem in ("mod", "lib", "main") else [posixpath.join(d, stem), d]
        for base in bases:
            for cand in (f"{base}/{ref.raw}.rs", f"{base}/{ref.raw}/mod.rs"):
                if cand in ctx.paths:
                    return Resolution(targets=[cand])
        return Resolution()
    path = re.split(r"::\{|::\*|\{", ref.raw)[0].rstrip(":").strip()
    segs = [s.strip() for s in path.split("::") if s.strip()]
    if not segs:
        return Resolution()
    head = segs[0]
    if head in RUST_STD:
        return Resolution(stdlib=True, external=head)
    if head in ("crate", "self", "super"):
        if head == "crate":
            m = re.match(r"^(.*?/?src)/", file + "/") or None
            base = file[: file.rfind("/src/") + 4] if "/src/" in file else ("src" if file.startswith("src/") else d)
            rest = segs[1:]
        elif head == "self":
            base, rest = d, segs[1:]
        else:
            base, rest = posixpath.dirname(d), segs[1:]
            while rest and rest[0] == "super":
                base, rest = posixpath.dirname(base), rest[1:]
        for i in range(len(rest), 0, -1):
            sub = "/".join(rest[:i])
            for cand in (f"{base}/{sub}.rs", f"{base}/{sub}/mod.rs"):
                if cand in ctx.paths and cand != file:
                    return Resolution(targets=[cand], kind="inferred", reason="Rust `use` path resolved by module-path heuristics.")
        return Resolution()
    return Resolution(external=head)


RESOLVERS = {
    "Python": resolve_python, "JavaScript": resolve_js, "TypeScript": resolve_js, "Java": resolve_java,
    "C": resolve_c, "C++": resolve_c, "Go": resolve_go, "Rust": resolve_rust,
}
