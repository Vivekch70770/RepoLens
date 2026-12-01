"""Filesystem helpers (Windows-safe cleanup, directory sizing)."""
from __future__ import annotations

import os
import shutil
import stat
from pathlib import Path


def _make_writable(func, path, _exc):  # type: ignore[no-untyped-def]
    # Git marks pack files read-only; on Windows rmtree fails unless we clear the flag first.
    try:
        os.chmod(path, stat.S_IWRITE)
        func(path)
    except OSError:
        pass


def rmtree_force(path: Path | str) -> None:
    p = Path(path)
    if not p.exists():
        return
    try:
        shutil.rmtree(p, onexc=_make_writable)  # Python 3.12+
    except TypeError:
        shutil.rmtree(p, onerror=_make_writable)  # type: ignore[call-arg]


def dir_size(path: Path) -> int:
    total = 0
    for root, _dirs, files in os.walk(path):
        for name in files:
            try:
                total += os.lstat(os.path.join(root, name)).st_size
            except OSError:
                pass
    return total
