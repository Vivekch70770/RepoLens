"""Safe repository scanning: skips generated/vendored folders, symlinks and binary files."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from .languages import BINARY_EXT, GENERATED_NAMES, GENERATED_SUFFIXES

IGNORED_DIRS = {
    "node_modules", "bower_components", "venv", ".venv", "env", "virtualenv", "__pycache__", "dist", "build", "out",
    "target", "coverage", "site-packages", "vendor", "pods", "obj", "htmlcov", "__snapshots__", "jspm_packages",
}
ALLOWED_DOT_DIRS = {".github", ".gitlab", ".circleci", ".devcontainer"}


class AnalysisLimitError(Exception):
    """A configured limit (size, time, file count) was exceeded."""


@dataclass
class ScannedFile:
    path: str  # posix, relative to the repo root
    abs_path: Path
    size: int


@dataclass
class ScanResult:
    files: list[ScannedFile] = field(default_factory=list)
    directories: set[str] = field(default_factory=set)
    skipped: dict[str, int] = field(default_factory=lambda: {
        "ignored_directories": 0, "binary": 0, "generated": 0, "symlinks": 0, "over_file_limit": 0,
    })
    truncated: bool = False


def _is_binary(path: Path) -> bool:
    if path.suffix.lower() in BINARY_EXT:
        return True
    try:
        with open(path, "rb") as fh:
            return b"\0" in fh.read(8192)
    except OSError:
        return True


def scan_repository(root: Path, *, max_files: int, max_bytes: int) -> ScanResult:
    root = root.resolve()
    result = ScanResult()
    total = 0
    for current, dirnames, filenames in os.walk(root, followlinks=False):
        cur = Path(current)
        rel_dir = cur.relative_to(root).as_posix()
        keep = []
        for d in sorted(dirnames):
            full = cur / d
            if full.is_symlink():
                result.skipped["symlinks"] += 1
            elif d.lower() in IGNORED_DIRS or d.endswith(".egg-info") or (d.startswith(".") and d not in ALLOWED_DOT_DIRS):
                result.skipped["ignored_directories"] += 1
            else:
                keep.append(d)
        dirnames[:] = keep
        if rel_dir != ".":
            result.directories.add(rel_dir)
        for name in sorted(filenames):
            full = cur / name
            if full.is_symlink():
                result.skipped["symlinks"] += 1
                continue
            lower = name.lower()
            if lower in GENERATED_NAMES or lower.endswith(GENERATED_SUFFIXES):
                result.skipped["generated"] += 1
                continue
            try:
                size = full.stat().st_size
            except OSError:
                continue
            total += size
            if total > max_bytes:
                raise AnalysisLimitError("The repository exceeds the configured size limit.")
            if _is_binary(full):
                result.skipped["binary"] += 1
                continue
            if len(result.files) >= max_files:
                result.truncated = True
                result.skipped["over_file_limit"] += 1
                continue
            rel = full.relative_to(root).as_posix()
            result.files.append(ScannedFile(path=rel, abs_path=full, size=size))
    return result
