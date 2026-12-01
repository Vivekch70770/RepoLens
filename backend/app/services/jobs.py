"""Background analysis jobs (thread pool) with progress tracking and guaranteed cleanup."""
from __future__ import annotations

import logging
import tempfile
import uuid
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from sqlalchemy import delete

from ..config import Settings
from ..database import Analysis, AnalysisFile, session_scope, utcnow
from ..security import GitHubRepo
from ..utils.fs import rmtree_force
from .analysis import AnalysisTimeout, Progress, analyze_directory
from .ingest import SourceError, clone_github, extract_zip
from .scanner import AnalysisLimitError

log = logging.getLogger("repolens.jobs")
_executor: ThreadPoolExecutor | None = None


@dataclass
class JobSpec:
    analysis_id: str
    kind: str  # github | zip
    repo: GitHubRepo | None = None
    branch: str | None = None
    token: str | None = None  # kept in memory only; never persisted or logged
    zip_path: Path | None = None
    display_name: str = ""


def init_executor(settings: Settings) -> None:
    global _executor
    if _executor is not None:
        _executor.shutdown(wait=False, cancel_futures=True)
    _executor = ThreadPoolExecutor(max_workers=max(1, settings.max_concurrent_jobs), thread_name_prefix="repolens-job")


def new_id() -> str:
    return uuid.uuid4().hex


def submit(spec: JobSpec, settings: Settings) -> None:
    assert _executor is not None, "executor not initialised"
    _executor.submit(run_job, spec, settings)


def _set(analysis_id: str, **fields: Any) -> None:
    with session_scope() as s:
        a = s.get(Analysis, analysis_id)
        if a is not None:
            for k, v in fields.items():
                setattr(a, k, v)


def mark_stale_jobs_failed() -> None:
    with session_scope() as s:
        for a in s.query(Analysis).filter(Analysis.status.in_(("queued", "running"))):
            a.status, a.error, a.finished_at = "failed", "The server restarted while this analysis was running.", utcnow()


def run_job(spec: JobSpec, settings: Settings) -> None:
    workdir = Path(tempfile.mkdtemp(prefix="job-", dir=settings.tmp_dir))
    try:
        _set(spec.analysis_id, status="running", stage="fetching", progress=3)

        def cb(stage: str, pct: int) -> None:
            _set(spec.analysis_id, stage=stage, progress=min(pct, 99))

        progress = Progress(cb, settings.analysis_timeout_sec)
        commit = None
        if spec.kind == "github":
            assert spec.repo is not None
            dest = workdir / "repo"
            commit = clone_github(spec.repo, dest, branch=spec.branch, token=spec.token or settings.github_token, settings=settings)
            root = dest
            source = {"type": "github", "url": spec.repo.web_url, "branch": spec.branch, "commit": commit}
        else:
            assert spec.zip_path is not None
            root = extract_zip(spec.zip_path, workdir / "repo", settings)
            source = {"type": "zip", "filename": spec.display_name}
        progress.update("scanning", 20)
        records, result = analyze_directory(root, settings, progress, spec.display_name, source)

        progress.update("saving", 95)
        totals = result["analytics"]["totals"]
        summary = {
            "files": totals["files"], "lines_of_code": totals["lines_of_code"], "functions": totals["functions"],
            "health_score": result["health"]["score"],
            "top_languages": [x["language"] for x in result["analytics"]["languages"][:4]],
        }
        with session_scope() as s:
            s.execute(delete(AnalysisFile).where(AnalysisFile.analysis_id == spec.analysis_id))
            rows = []
            for r in records:
                info = {k: v for k, v in r.items() if k != "content"}
                rows.append(AnalysisFile(
                    analysis_id=spec.analysis_id, path=r["path"], language=r["language"], category=r["category"], size=r["size"],
                    loc=r["loc"], n_functions=r["n_functions"], n_classes=r["n_classes"], in_degree=r["in_degree"],
                    out_degree=r["out_degree"], info=info, content=r["content"]))
            s.add_all(rows)
            a = s.get(Analysis, spec.analysis_id)
            if a is None:  # deleted while running
                return
            a.status, a.stage, a.progress, a.error = "completed", "completed", 100, None
            a.result, a.summary, a.commit_sha, a.finished_at = result, summary, commit, utcnow()
    except SourceError as exc:
        _set(spec.analysis_id, status="failed", error=str(exc), finished_at=utcnow())
    except AnalysisTimeout as exc:
        _set(spec.analysis_id, status="failed", error=str(exc), finished_at=utcnow())
    except AnalysisLimitError as exc:
        _set(spec.analysis_id, status="failed", error=str(exc), finished_at=utcnow())
    except Exception:  # never leak internals to the client
        log.exception("analysis %s failed", spec.analysis_id)
        _set(spec.analysis_id, status="failed", error="Unexpected error while analysing this repository.", finished_at=utcnow())
    finally:
        rmtree_force(workdir)
        if spec.zip_path is not None:
            try:
                spec.zip_path.unlink(missing_ok=True)
            except OSError:
                pass
