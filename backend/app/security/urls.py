"""Validation of remote repository URLs (SSRF protection).

Only https://github.com/<owner>/<repo> is accepted. Credentials, ports, other hosts, IP
literals and non-https schemes are rejected before anything touches the network.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import urlparse

ALLOWED_HOSTS = {"github.com", "www.github.com"}
_SEG = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")
_BRANCH = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._/@+-]{0,199}$")


class UnsafeSourceError(ValueError):
    """Raised when a user-supplied source (URL, branch, archive) is rejected."""


@dataclass(frozen=True)
class GitHubRepo:
    owner: str
    name: str
    branch: str | None = None

    @property
    def clone_url(self) -> str:
        return f"https://github.com/{self.owner}/{self.name}.git"

    @property
    def web_url(self) -> str:
        return f"https://github.com/{self.owner}/{self.name}"


def validate_branch(branch: str) -> str:
    b = branch.strip()
    if (
        not _BRANCH.match(b)
        or ".." in b
        or "@{" in b
        or b.endswith((".lock", "/", "."))
        or "//" in b
    ):
        raise UnsafeSourceError("Invalid branch name.")
    return b


def parse_github_url(raw: str) -> GitHubRepo:
    raw = (raw or "").strip()
    if not raw or len(raw) > 300 or any(c in raw for c in " \t\r\n\x00\\"):
        raise UnsafeSourceError("Enter a valid GitHub repository URL.")
    if raw.lower().startswith(("github.com/", "www.github.com/")):
        raw = "https://" + raw
    try:
        parsed = urlparse(raw)
        port = parsed.port
    except ValueError as exc:
        raise UnsafeSourceError("Enter a valid GitHub repository URL.") from exc
    if parsed.scheme != "https":
        raise UnsafeSourceError("Only https:// GitHub URLs are supported.")
    if parsed.username or parsed.password:
        raise UnsafeSourceError("URLs must not contain credentials. Use the token field instead.")
    if (parsed.hostname or "").lower() not in ALLOWED_HOSTS:
        raise UnsafeSourceError("Only github.com repositories are supported.")
    if port not in (None, 443):
        raise UnsafeSourceError("Custom ports are not allowed.")
    if parsed.query or parsed.fragment:
        raise UnsafeSourceError("Query strings and fragments are not supported.")
    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) < 2:
        raise UnsafeSourceError("The URL must look like https://github.com/<owner>/<repo>.")
    owner, name = parts[0], parts[1]
    if name.lower().endswith(".git"):
        name = name[:-4]
    branch = None
    if len(parts) >= 4 and parts[2] == "tree":
        branch = validate_branch("/".join(parts[3:]))
    elif len(parts) > 2:
        raise UnsafeSourceError("Use the repository root URL (optionally /tree/<branch>).")
    for seg in (owner, name):
        if not _SEG.match(seg) or seg in {".", ".."} or seg.startswith("-"):
            raise UnsafeSourceError("Invalid owner or repository name.")
    return GitHubRepo(owner=owner, name=name, branch=branch)
