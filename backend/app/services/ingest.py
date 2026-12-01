"""Fetching sources: hardened GitHub clone, GitHub API metadata and ZIP extraction."""
from __future__ import annotations

import base64
import json
import os
import subprocess
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from ..config import Settings
from ..security import GitHubRepo, UnsafeSourceError, safe_extract_zip
from ..utils.fs import dir_size
from .scanner import AnalysisLimitError

API_HOST = "api.github.com"


class SourceError(Exception):
    """User-facing problem while fetching a source (not found, rate limited, timeout...)."""

    def __init__(self, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.status = status


# --------------------------------------------------------------------------- GitHub API
class _SameHostRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[no-untyped-def]
        from urllib.parse import urlparse

        if urlparse(newurl).hostname != API_HOST:
            raise urllib.error.HTTPError(newurl, code, "Redirect to another host blocked", headers, fp)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _api_get(path: str, token: str | None) -> Any:
    req = urllib.request.Request(
        f"https://{API_HOST}{path}",
        headers={"Accept": "application/vnd.github+json", "User-Agent": "RepoLens/0.1", "X-GitHub-Api-Version": "2022-11-28"},
    )
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    opener = urllib.request.build_opener(_SameHostRedirect)
    try:
        with opener.open(req, timeout=15) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        remaining = exc.headers.get("X-RateLimit-Remaining") if exc.headers else None
        if exc.code in (403, 429) and (remaining == "0" or exc.code == 429):
            reset = exc.headers.get("X-RateLimit-Reset") if exc.headers else None
            when = ""
            if reset and reset.isdigit():
                when = f" Resets at {time.strftime('%H:%M:%S UTC', time.gmtime(int(reset)))}."
            raise SourceError("GitHub API rate limit reached. Add a GitHub token in Settings to raise the limit." + when, 429) from exc
        if exc.code in (401,):
            raise SourceError("The GitHub token was rejected.", 401) from exc
        if exc.code in (403, 404):
            raise SourceError("Repository not found, or it is private (provide a token with read access).", 404) from exc
        raise SourceError(f"GitHub API error ({exc.code}).", 502) from exc
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        raise SourceError("Could not reach the GitHub API.", 502) from exc


def fetch_repo_info(repo: GitHubRepo, token: str | None) -> dict[str, Any]:
    info = _api_get(f"/repos/{repo.owner}/{repo.name}", token)
    branches = _api_get(f"/repos/{repo.owner}/{repo.name}/branches?per_page=100", token)
    return {
        "full_name": info.get("full_name"),
        "description": info.get("description"),
        "default_branch": info.get("default_branch"),
        "size_kb": info.get("size"),
        "private": bool(info.get("private")),
        "stars": info.get("stargazers_count"),
        "branches": [b["name"] for b in branches if isinstance(b, dict) and "name" in b],
    }


# --------------------------------------------------------------------------- git clone
def _git_env(token: str | None) -> dict[str, str]:
    env = {k: v for k, v in os.environ.items() if not k.startswith("GIT_")}
    env.update({
        "GIT_TERMINAL_PROMPT": "0", "GIT_LFS_SKIP_SMUDGE": "1", "GIT_CONFIG_NOSYSTEM": "1",
        "GIT_CONFIG_GLOBAL": os.devnull, "GIT_ASKPASS": "", "LC_ALL": "C",
    })
    if token:  # passed through the environment so it never appears in the process list
        basic = base64.b64encode(f"x-access-token:{token}".encode()).decode()
        env.update({
            "GIT_CONFIG_COUNT": "1", "GIT_CONFIG_KEY_0": "http.https://github.com/.extraHeader",
            "GIT_CONFIG_VALUE_0": f"Authorization: Basic {basic}",
        })
    return env


def clone_github(repo: GitHubRepo, dest: Path, *, branch: str | None, token: str | None, settings: Settings) -> str:
    """Shallow-clone a public (or token-accessible) GitHub repository. Returns the HEAD commit SHA."""
    cmd = [
        "git", "-c", "core.symlinks=false", "-c", "http.followRedirects=false", "-c", "protocol.allow=never",
        "-c", "protocol.https.allow=always", "-c", "core.fsmonitor=false",
        "clone", "--depth", "1", "--single-branch", "--no-tags", "--quiet",
    ]
    if branch:
        cmd += ["--branch", branch]
    cmd += ["--", repo.clone_url, str(dest)]
    max_bytes = settings.max_repo_mb * 1024 * 1024
    deadline = time.monotonic() + settings.clone_timeout_sec
    try:
        proc = subprocess.Popen(cmd, env=_git_env(token), stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    except FileNotFoundError as exc:
        raise SourceError("Git is not installed on the server.", 500) from exc
    last_check = 0.0
    while proc.poll() is None:
        now = time.monotonic()
        if now > deadline:
            proc.kill()
            proc.wait()
            raise SourceError("Cloning timed out. The repository may be too large.", 504)
        if now - last_check > 2 and dest.exists():
            last_check = now
            if dir_size(dest) > max_bytes:
                proc.kill()
                proc.wait()
                raise AnalysisLimitError("The repository exceeds the configured size limit.")
        time.sleep(0.3)
    stderr = (proc.stderr.read() if proc.stderr else "") or ""
    if proc.returncode != 0:
        msg = stderr.replace(token, "***") if token else stderr
        low = msg.lower()
        if "not found" in low or "could not read" in low or "authentication failed" in low:
            raise SourceError("Repository not found, or it is private (provide a token with read access).", 404)
        if "remote branch" in low:
            raise SourceError("Branch not found in this repository.", 404)
        raise SourceError("git clone failed: " + (msg.strip().splitlines() or ["unknown error"])[-1][:200], 502)
    if dir_size(dest) > max_bytes:
        raise AnalysisLimitError("The repository exceeds the configured size limit.")
    sha = subprocess.run(["git", "-C", str(dest), "rev-parse", "HEAD"], capture_output=True, text=True, timeout=20,
                         env=_git_env(None))
    return sha.stdout.strip()[:40] if sha.returncode == 0 else ""


# --------------------------------------------------------------------------- ZIP
def extract_zip(zip_path: Path, dest: Path, settings: Settings) -> Path:
    try:
        safe_extract_zip(zip_path, dest, max_total_bytes=settings.max_repo_mb * 1024 * 1024, max_files=settings.max_files * 2)
    except UnsafeSourceError as exc:
        raise SourceError(str(exc), 400) from exc
    entries = [p for p in dest.iterdir()]
    if len(entries) == 1 and entries[0].is_dir() and not entries[0].is_symlink():
        return entries[0]  # GitHub-style archives wrap everything in a single top-level folder
    return dest
