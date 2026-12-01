"""Pydantic request / response models."""
from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, SecretStr


class AnalysisCreate(BaseModel):
    url: str = Field(..., description="Public GitHub repository URL, e.g. https://github.com/owner/repo", max_length=300)
    branch: str | None = Field(None, description="Branch to analyse (defaults to the repository's default branch).", max_length=200)
    token: SecretStr | None = Field(None, description="Optional GitHub token for private repositories. Used in memory only; never stored or logged.")


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: str
    name: str
    source_type: str
    source: str
    branch: str | None = None
    commit_sha: str | None = None
    status: str = Field(description="queued | running | completed | failed")
    stage: str
    progress: int = Field(ge=0, le=100)
    error: str | None = None
    created_at: datetime
    finished_at: datetime | None = None
    summary: dict[str, Any] | None = None


class FileRow(BaseModel):
    path: str
    language: str | None
    category: str
    size: int
    loc: int
    n_functions: int
    n_classes: int
    in_degree: int
    out_degree: int


class FilePage(BaseModel):
    total: int
    offset: int
    limit: int
    items: list[FileRow]


class FileDetail(BaseModel):
    info: dict[str, Any]
    content: str | None
    content_truncated: bool = False
    content_hidden: str | None = None


class AppConfig(BaseModel):
    version: str
    max_upload_mb: int
    max_repo_mb: int
    max_files: int
    max_graph_nodes: int
    analysis_timeout_sec: int
    server_token_configured: bool
