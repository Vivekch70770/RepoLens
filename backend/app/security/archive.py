"""Hardened ZIP extraction: ZIP-slip, symlinks, zip bombs and size limits."""
from __future__ import annotations

import re
import stat
import zipfile
from pathlib import Path

from .urls import UnsafeSourceError

_DRIVE = re.compile(r"^[A-Za-z]:")
_COPY_CHUNK = 64 * 1024


def safe_extract_zip(
    zip_path: Path,
    dest: Path,
    *,
    max_total_bytes: int,
    max_files: int,
    max_ratio: int = 200,
) -> dict[str, int]:
    """Extract ``zip_path`` into ``dest``. Raises UnsafeSourceError on any violation.

    Symlink entries are skipped (never created). Sizes are enforced on *actual* bytes
    written, not on the sizes declared in the archive headers.
    """
    dest = dest.resolve()
    dest.mkdir(parents=True, exist_ok=True)
    stats = {"files": 0, "bytes": 0, "skipped_symlinks": 0}
    try:
        zf = zipfile.ZipFile(zip_path)
    except zipfile.BadZipFile as exc:
        raise UnsafeSourceError("The uploaded file is not a valid ZIP archive.") from exc
    with zf:
        infos = zf.infolist()
        if len(infos) > max_files * 3:
            raise UnsafeSourceError("The archive contains too many entries.")
        for info in infos:
            name = info.filename
            if "\x00" in name:
                raise UnsafeSourceError("Archive contains an invalid file name.")
            norm = name.replace("\\", "/")
            if norm.startswith("/") or _DRIVE.match(norm):
                raise UnsafeSourceError("Archive contains absolute paths (ZIP-slip attempt).")
            parts = [p for p in norm.split("/") if p not in ("", ".")]
            if ".." in parts or any(":" in p for p in parts):
                raise UnsafeSourceError("Archive contains unsafe paths (ZIP-slip attempt).")
            if not parts:
                continue
            mode = (info.external_attr >> 16) & 0xFFFF
            if stat.S_ISLNK(mode):
                stats["skipped_symlinks"] += 1
                continue
            target = dest.joinpath(*parts)
            resolved = target.resolve()
            if resolved != dest and dest not in resolved.parents:
                raise UnsafeSourceError("Archive entry escapes the extraction directory.")
            if info.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue
            if info.compress_size and info.file_size > 1_000_000:
                if info.file_size / max(info.compress_size, 1) > max_ratio:
                    raise UnsafeSourceError("Archive looks like a zip bomb (compression ratio too high).")
            if stats["files"] >= max_files:
                raise UnsafeSourceError("The archive contains too many files.")
            target.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, open(target, "wb") as out:
                while True:
                    chunk = src.read(_COPY_CHUNK)
                    if not chunk:
                        break
                    stats["bytes"] += len(chunk)
                    if stats["bytes"] > max_total_bytes:
                        raise UnsafeSourceError("The extracted archive exceeds the size limit.")
                    out.write(chunk)
            stats["files"] += 1
    return stats
