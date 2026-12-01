"""Language detection, categories and line counting."""
from __future__ import annotations

from pathlib import PurePosixPath

# extension -> (language, category). Categories: code | markup | data | docs | config
EXT_MAP: dict[str, tuple[str, str]] = {
    ".py": ("Python", "code"), ".pyi": ("Python", "code"),
    ".js": ("JavaScript", "code"), ".jsx": ("JavaScript", "code"), ".mjs": ("JavaScript", "code"), ".cjs": ("JavaScript", "code"),
    ".ts": ("TypeScript", "code"), ".tsx": ("TypeScript", "code"), ".mts": ("TypeScript", "code"), ".cts": ("TypeScript", "code"),
    ".java": ("Java", "code"), ".c": ("C", "code"), ".h": ("C", "code"),
    ".cpp": ("C++", "code"), ".cc": ("C++", "code"), ".cxx": ("C++", "code"), ".hpp": ("C++", "code"), ".hh": ("C++", "code"), ".hxx": ("C++", "code"),
    ".go": ("Go", "code"), ".rs": ("Rust", "code"),
    ".cs": ("C#", "code"), ".kt": ("Kotlin", "code"), ".kts": ("Kotlin", "code"), ".swift": ("Swift", "code"),
    ".rb": ("Ruby", "code"), ".php": ("PHP", "code"), ".scala": ("Scala", "code"), ".dart": ("Dart", "code"),
    ".lua": ("Lua", "code"), ".r": ("R", "code"), ".sh": ("Shell", "code"), ".bash": ("Shell", "code"), ".zsh": ("Shell", "code"),
    ".ps1": ("PowerShell", "code"), ".bat": ("Batch", "code"), ".sql": ("SQL", "code"),
    ".vue": ("Vue", "markup"), ".svelte": ("Svelte", "markup"), ".html": ("HTML", "markup"), ".htm": ("HTML", "markup"),
    ".css": ("CSS", "markup"), ".scss": ("SCSS", "markup"), ".sass": ("SCSS", "markup"), ".less": ("Less", "markup"),
    ".json": ("JSON", "data"), ".jsonc": ("JSON", "data"), ".yml": ("YAML", "config"), ".yaml": ("YAML", "config"),
    ".toml": ("TOML", "config"), ".ini": ("INI", "config"), ".cfg": ("INI", "config"), ".xml": ("XML", "data"),
    ".csv": ("CSV", "data"), ".svg": ("SVG", "data"), ".graphql": ("GraphQL", "code"), ".proto": ("Protocol Buffers", "code"),
    ".md": ("Markdown", "docs"), ".mdx": ("Markdown", "docs"), ".rst": ("reStructuredText", "docs"), ".txt": ("Text", "docs"),
}
NAME_MAP: dict[str, tuple[str, str]] = {
    "dockerfile": ("Dockerfile", "config"), "makefile": ("Makefile", "config"),
    "license": ("Text", "docs"), "readme": ("Text", "docs"),
}

BINARY_EXT = {
    ".png", ".jpg", ".jpeg", ".gif", ".bmp", ".ico", ".webp", ".avif", ".tiff", ".psd", ".pdf", ".zip", ".gz", ".tgz",
    ".tar", ".bz2", ".xz", ".7z", ".rar", ".jar", ".war", ".class", ".exe", ".dll", ".so", ".dylib", ".o", ".a", ".obj",
    ".pyc", ".pyo", ".woff", ".woff2", ".ttf", ".otf", ".eot", ".mp3", ".mp4", ".mov", ".avi", ".wav", ".ogg", ".webm",
    ".bin", ".dat", ".db", ".sqlite", ".sqlite3", ".wasm", ".lockb", ".onnx", ".pt", ".pth", ".h5", ".parquet", ".pkl",
}
GENERATED_NAMES = {
    "package-lock.json", "yarn.lock", "pnpm-lock.yaml", "poetry.lock", "cargo.lock", "composer.lock", "gemfile.lock",
    "go.sum", "pipfile.lock", "bun.lockb", "uv.lock",
}
GENERATED_SUFFIXES = (".min.js", ".min.css", ".map", ".bundle.js", ".d.ts.map")

# language -> (line comment prefixes, block comment delimiters)
_C_STYLE = (("//",), ("/*", "*/"))
COMMENT_SYNTAX: dict[str, tuple[tuple[str, ...], tuple[str, str] | None]] = {
    **{l: _C_STYLE for l in ("JavaScript", "TypeScript", "Java", "C", "C++", "Go", "Rust", "C#", "Kotlin", "Swift", "Scala", "Dart", "SCSS", "Less", "GraphQL", "Protocol Buffers", "Vue", "Svelte")},
    "PHP": (("//", "#"), ("/*", "*/")), "CSS": ((), ("/*", "*/")),
    **{l: (("#",), None) for l in ("Python", "Shell", "Ruby", "YAML", "TOML", "Dockerfile", "Makefile", "R", "PowerShell")},
    "INI": ((";", "#"), None), "SQL": (("--",), ("/*", "*/")), "Lua": (("--",), ("--[[", "]]")),
    "HTML": ((), ("<!--", "-->")), "XML": ((), ("<!--", "-->")), "Batch": (("REM ", "::"), None),
}


def detect_language(path: str) -> tuple[str | None, str]:
    p = PurePosixPath(path)
    name = p.name.lower()
    if name in NAME_MAP:
        return NAME_MAP[name]
    if name.startswith("dockerfile"):
        return ("Dockerfile", "config")
    ext = p.suffix.lower()
    if ext in EXT_MAP:
        return EXT_MAP[ext]
    return (None, "other")


def is_test_path(path: str) -> bool:
    p = path.lower()
    parts = p.split("/")
    name = parts[-1]
    if any(seg in {"test", "tests", "__tests__", "spec", "specs", "e2e", "testing"} for seg in parts[:-1]):
        return True
    stem = name.rsplit(".", 1)[0]
    return (
        name.startswith("test_") or stem.endswith(("_test", ".test", ".spec", "_spec", "test", "tests"))
        and not stem in {"test", "tests"} and (stem.endswith(("_test", ".test", ".spec", "_spec")) or name.endswith(("test.java", "tests.java", "test.kt", "tests.cs", "test.cs")))
    )


def count_lines(text: str, language: str | None, extra_comment_lines: set[int] | None = None) -> tuple[int, int, int]:
    """Return (code, comment, blank) line counts. Approximate: strings containing comment markers can confuse it."""
    syntax = COMMENT_SYNTAX.get(language or "", ((), None))
    line_prefixes, block = syntax
    extra = extra_comment_lines or set()
    code = comment = blank = 0
    in_block = False
    for number, raw in enumerate(text.splitlines(), start=1):
        line = raw.strip()
        if not line:
            blank += 1
            continue
        if number in extra:
            comment += 1
            continue
        if in_block:
            end = line.find(block[1]) if block else -1
            if end == -1:
                comment += 1
            else:
                in_block = False
                rest = line[end + len(block[1]):].strip()
                if rest and not any(rest.startswith(p) for p in line_prefixes):
                    code += 1
                else:
                    comment += 1
            continue
        if line_prefixes and any(line.startswith(p) for p in line_prefixes):
            comment += 1
            continue
        if block and line.startswith(block[0]):
            end = line.find(block[1], len(block[0]))
            if end == -1:
                in_block = True
                comment += 1
            else:
                rest = line[end + len(block[1]):].strip()
                if rest and not any(rest.startswith(p) for p in line_prefixes):
                    code += 1
                else:
                    comment += 1
            continue
        code += 1
    return code, comment, blank
