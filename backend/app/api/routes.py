"""REST API. Interactive documentation is served by FastAPI at /api/docs."""
from __future__ import annotations

import json
import tempfile
from typing import Any

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, Request, Response, UploadFile
from sqlalchemy import asc, desc, func, select
from sqlalchemy.orm import Session

from ..config import VERSION, Settings
from ..database import Analysis, AnalysisFile, get_db
from ..models.schemas import AnalysisCreate, AnalysisOut, AppConfig, FileDetail, FilePage
from ..security import UnsafeSourceError, parse_github_url, validate_branch
from ..services import jobs, reports
from ..services.analysis import language_support
from ..services.ingest import SourceError, fetch_repo_info

router = APIRouter(prefix="/api")

_SORTS = {"path": AnalysisFile.path, "loc": AnalysisFile.loc, "size": AnalysisFile.size, "language": AnalysisFile.language,
          "functions": AnalysisFile.n_functions, "classes": AnalysisFile.n_classes,
          "in_degree": AnalysisFile.in_degree, "out_degree": AnalysisFile.out_degree}


def _settings(request: Request) -> Settings:
    return request.app.state.settings


def _get(db: Session, analysis_id: str) -> Analysis:
    a = db.get(Analysis, analysis_id)
    if a is None:
        raise HTTPException(404, "Analysis not found.")
    return a


def _completed(db: Session, analysis_id: str) -> Analysis:
    a = _get(db, analysis_id)
    if a.status != "completed" or a.result is None:
        raise HTTPException(409, f"Analysis is {a.status}." + (f" {a.error}" if a.error else ""))
    return a


@router.get("/health", tags=["system"], summary="Liveness check")
def health() -> dict[str, str]:
    return {"status": "ok", "version": VERSION}


@router.get("/config", response_model=AppConfig, tags=["system"], summary="Public server limits")
def config(request: Request) -> AppConfig:
    s = _settings(request)
    return AppConfig(version=VERSION, max_upload_mb=s.max_upload_mb, max_repo_mb=s.max_repo_mb, max_files=s.max_files,
                     max_graph_nodes=s.max_graph_nodes, analysis_timeout_sec=s.analysis_timeout_sec,
                     server_token_configured=bool(s.github_token))


@router.get("/languages", tags=["system"], summary="Supported languages and analysis depth")
def languages() -> list[dict[str, Any]]:
    return language_support()


# ------------------------------------------------------------------ GitHub helper
@router.get("/github/branches", tags=["analyses"], summary="List branches of a public GitHub repository")
def github_branches(request: Request, url: str = Query(..., max_length=300),
                    x_github_token: str | None = Header(default=None)) -> dict[str, Any]:
    try:
        repo = parse_github_url(url)
        info = fetch_repo_info(repo, x_github_token or _settings(request).github_token)
    except UnsafeSourceError as exc:
        raise HTTPException(400, str(exc)) from exc
    except SourceError as exc:
        raise HTTPException(exc.status, str(exc)) from exc
    return info


# ------------------------------------------------------------------ submit / manage
@router.post("/analyses", response_model=AnalysisOut, status_code=202, tags=["analyses"], summary="Analyse a GitHub repository")
def create_analysis(body: AnalysisCreate, request: Request, db: Session = Depends(get_db)) -> Analysis:
    settings = _settings(request)
    try:
        repo = parse_github_url(body.url)
        branch = validate_branch(body.branch) if body.branch else repo.branch
    except UnsafeSourceError as exc:
        raise HTTPException(400, str(exc)) from exc
    a = Analysis(id=jobs.new_id(), name=f"{repo.owner}/{repo.name}", source_type="github", source=repo.web_url, branch=branch)
    db.add(a)
    db.commit()
    jobs.submit(jobs.JobSpec(analysis_id=a.id, kind="github", repo=repo, branch=branch,
                             token=body.token.get_secret_value() if body.token else None, display_name=a.name), settings)
    return a


@router.post("/analyses/upload", response_model=AnalysisOut, status_code=202, tags=["analyses"], summary="Analyse an uploaded ZIP archive")
async def upload_analysis(request: Request, file: UploadFile = File(...), db: Session = Depends(get_db)) -> Analysis:
    settings = _settings(request)
    filename = (file.filename or "upload.zip").replace("\\", "/").split("/")[-1][:120]
    if not filename.lower().endswith(".zip"):
        raise HTTPException(400, "Only .zip archives are supported.")
    limit = settings.max_upload_mb * 1024 * 1024
    written = 0
    with tempfile.NamedTemporaryFile(dir=settings.tmp_dir, suffix=".zip", delete=False) as tmp:
        tmp_path = tmp.name
        while chunk := await file.read(1024 * 1024):
            written += len(chunk)
            if written > limit:
                tmp.close()
                from pathlib import Path
                Path(tmp_path).unlink(missing_ok=True)
                raise HTTPException(413, f"Upload exceeds the {settings.max_upload_mb} MB limit.")
            tmp.write(chunk)
    from pathlib import Path
    name = filename[:-4] or "upload"
    a = Analysis(id=jobs.new_id(), name=name, source_type="zip", source=filename)
    db.add(a)
    db.commit()
    jobs.submit(jobs.JobSpec(analysis_id=a.id, kind="zip", zip_path=Path(tmp_path), display_name=name), settings)
    return a


@router.get("/analyses", response_model=list[AnalysisOut], tags=["analyses"], summary="List analyses (newest first)")
def list_analyses(db: Session = Depends(get_db), limit: int = Query(100, ge=1, le=500), offset: int = Query(0, ge=0)) -> list[Analysis]:
    return list(db.scalars(select(Analysis).order_by(desc(Analysis.created_at)).limit(limit).offset(offset)))


@router.get("/analyses/{analysis_id}", response_model=AnalysisOut, tags=["analyses"], summary="Job status and progress")
def get_analysis(analysis_id: str, db: Session = Depends(get_db)) -> Analysis:
    return _get(db, analysis_id)


@router.delete("/analyses/{analysis_id}", status_code=204, tags=["analyses"], summary="Delete a cached analysis")
def delete_analysis(analysis_id: str, db: Session = Depends(get_db)) -> Response:
    a = _get(db, analysis_id)
    db.delete(a)
    db.commit()
    return Response(status_code=204)


# ------------------------------------------------------------------ results
@router.get("/analyses/{analysis_id}/overview", tags=["results"], summary="Metadata, analytics, technologies, insights and health")
def overview(analysis_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    a = _completed(db, analysis_id)
    r = a.result or {}
    return {"analysis": AnalysisOut.model_validate(a).model_dump(mode="json"), **{k: r[k] for k in (
        "meta", "analytics", "technologies", "patterns", "insights", "health", "external_dependencies", "language_support")}}


@router.get("/analyses/{analysis_id}/metadata", tags=["results"], summary="Repository metadata")
def metadata(analysis_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    a = _completed(db, analysis_id)
    return {"analysis": AnalysisOut.model_validate(a).model_dump(mode="json"), "meta": a.result["meta"],
            "technologies": a.result["technologies"], "patterns": a.result["patterns"]}


@router.get("/analyses/{analysis_id}/analytics", tags=["results"], summary="Code analytics")
def analytics(analysis_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    return _completed(db, analysis_id).result["analytics"]


@router.get("/analyses/{analysis_id}/insights", tags=["results"], summary="Rule-based architecture insights")
def insights(analysis_id: str, db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    return _completed(db, analysis_id).result["insights"]


@router.get("/analyses/{analysis_id}/health", tags=["results"], summary="Transparent repository health assessment")
def health_score(analysis_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    return _completed(db, analysis_id).result["health"]


@router.get("/analyses/{analysis_id}/graph", tags=["results"], summary="Dependency graph")
def graph(analysis_id: str, db: Session = Depends(get_db), include_inferred: bool = True,
          limit: int = Query(5000, ge=10, le=20000)) -> dict[str, Any]:
    g = _completed(db, analysis_id).result["graph"]
    nodes, edges, truncated = g["nodes"], g["edges"], g["truncated"]
    if not include_inferred:
        edges = [e for e in edges if e["kind"] == "verified"]
    if len(nodes) > limit:
        nodes = sorted(nodes, key=lambda n: -(n["in_degree"] + n["out_degree"]))[:limit]
        keep = {n["id"] for n in nodes}
        edges = [e for e in edges if e["source"] in keep and e["target"] in keep]
        truncated = True
    return {"nodes": nodes, "edges": edges, "truncated": truncated, "total_nodes": len(g["nodes"])}


@router.get("/analyses/{analysis_id}/tree", tags=["results"], summary="Nested file tree")
def tree(analysis_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    a = _completed(db, analysis_id)
    root: dict[str, Any] = {"name": a.name, "path": "", "type": "dir", "children": {}, "files": 0, "loc": 0}
    rows = db.execute(select(AnalysisFile.path, AnalysisFile.language, AnalysisFile.size, AnalysisFile.loc, AnalysisFile.n_functions,
                             AnalysisFile.n_classes, AnalysisFile.in_degree, AnalysisFile.out_degree).where(AnalysisFile.analysis_id == analysis_id))
    for path, lang, size, loc, nf, nc, ind, outd in rows:
        node = root
        parts = path.split("/")
        node["files"] += 1
        node["loc"] += loc
        for i, part in enumerate(parts[:-1]):
            node = node["children"].setdefault(part, {"name": part, "path": "/".join(parts[: i + 1]), "type": "dir", "children": {}, "files": 0, "loc": 0})
            node["files"] += 1
            node["loc"] += loc
        node["children"][parts[-1]] = {"name": parts[-1], "path": path, "type": "file", "language": lang, "size": size, "loc": loc,
                                       "functions": nf, "classes": nc, "in_degree": ind, "out_degree": outd}

    def finish(n: dict[str, Any]) -> dict[str, Any]:
        if n["type"] == "dir":
            kids = [finish(c) for c in n["children"].values()]
            kids.sort(key=lambda c: (c["type"] != "dir", c["name"].lower()))
            n["children"] = kids
        return n

    return finish(root)


@router.get("/analyses/{analysis_id}/files", response_model=FilePage, tags=["results"], summary="Paginated, searchable file list")
def list_files(analysis_id: str, db: Session = Depends(get_db), offset: int = Query(0, ge=0), limit: int = Query(100, ge=1, le=500),
               q: str | None = Query(None, max_length=200), language: str | None = None,
               sort: str = Query("path"), order: str = Query("asc", pattern="^(asc|desc)$")) -> FilePage:
    _completed(db, analysis_id)
    if sort not in _SORTS:
        raise HTTPException(400, f"sort must be one of: {', '.join(_SORTS)}")
    cond = [AnalysisFile.analysis_id == analysis_id]
    if q:
        escaped = q.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        cond.append(AnalysisFile.path.ilike(f"%{escaped}%", escape="\\"))
    if language:
        cond.append(AnalysisFile.language == language)
    total = db.scalar(select(func.count()).select_from(AnalysisFile).where(*cond)) or 0
    col = _SORTS[sort]
    rows = db.scalars(select(AnalysisFile).where(*cond).order_by(desc(col) if order == "desc" else asc(col), AnalysisFile.path)
                      .limit(limit).offset(offset))
    return FilePage(total=total, offset=offset, limit=limit, items=[{
        "path": r.path, "language": r.language, "category": r.category, "size": r.size, "loc": r.loc, "n_functions": r.n_functions,
        "n_classes": r.n_classes, "in_degree": r.in_degree, "out_degree": r.out_degree} for r in rows])


@router.get("/analyses/{analysis_id}/file", response_model=FileDetail, tags=["results"], summary="File details and (redacted) content")
def file_detail(analysis_id: str, path: str = Query(..., max_length=1000), db: Session = Depends(get_db)) -> FileDetail:
    _completed(db, analysis_id)
    row = db.scalar(select(AnalysisFile).where(AnalysisFile.analysis_id == analysis_id, AnalysisFile.path == path))
    if row is None:
        raise HTTPException(404, "File not found in this analysis.")
    return FileDetail(info=row.info, content=row.content, content_truncated=bool(row.info.get("content_truncated")),
                      content_hidden=row.info.get("content_hidden"))


@router.get("/compare", tags=["results"], summary="Compare two completed analyses")
def compare(a: str, b: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    ra, rb = _completed(db, a), _completed(db, b)
    return reports.compare({"id": ra.id, "name": ra.name, "result": ra.result}, {"id": rb.id, "name": rb.name, "result": rb.result})


@router.get("/analyses/{analysis_id}/export", tags=["results"], summary="Export a report",
            description="format: markdown | json | mermaid | graph (dependency graph as JSON)")
def export(analysis_id: str, format: str = Query("markdown", pattern="^(markdown|json|mermaid|graph)$"),
           db: Session = Depends(get_db)) -> Response:
    a = _completed(db, analysis_id)
    r = a.result
    if format == "markdown":
        body, mime, ext = reports.markdown_report(a.name, r), "text/markdown; charset=utf-8", "md"
    elif format == "json":
        meta = AnalysisOut.model_validate(a).model_dump(mode="json")
        body, mime, ext = reports.json_report(meta, r), "application/json", "json"
    elif format == "mermaid":
        body, mime, ext = reports.mermaid_diagram(r), "text/plain; charset=utf-8", "mmd"
    else:
        body, mime, ext = json.dumps(r["graph"], indent=2), "application/json", "graph.json"
    fname = reports.safe_filename(a.name, ext)
    return Response(content=body, media_type=mime, headers={"Content-Disposition": f'attachment; filename="{fname}"'})
