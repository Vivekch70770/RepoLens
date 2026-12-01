"""Runtime configuration, read from REPOLENS_* environment variables (or a .env file)."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

VERSION = "0.1.0"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="REPOLENS_", env_file=".env", extra="ignore")

    data_dir: Path = Path("./data")
    database_url: str | None = None  # default: sqlite file inside data_dir

    # Limits (all enforced server-side)
    max_repo_mb: int = 200  # on-disk size of a cloned / extracted repository
    max_upload_mb: int = 100  # ZIP upload size
    max_files: int = 20000  # analysed files per repository
    max_file_kb: int = 1024  # files larger than this are counted but not parsed
    max_stored_file_kb: int = 256  # preview content stored per file
    clone_timeout_sec: int = 180
    analysis_timeout_sec: int = 600
    max_graph_nodes: int = 3000
    max_concurrent_jobs: int = 2

    # Optional default GitHub token (used for private repositories / higher API rate limits).
    github_token: str | None = None

    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def tmp_dir(self) -> Path:
        return self.data_dir / "tmp"

    @property
    def db_url(self) -> str:
        if self.database_url:
            return self.database_url
        return f"sqlite:///{(self.data_dir / 'repolens.db').resolve().as_posix()}"

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    s.data_dir.mkdir(parents=True, exist_ok=True)
    s.tmp_dir.mkdir(parents=True, exist_ok=True)
    return s
