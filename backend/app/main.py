"""FastAPI application factory."""
from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import database
from .api.routes import router
from .config import VERSION, Settings, get_settings
from .security import UnsafeSourceError
from .services import jobs

DESCRIPTION = """
RepoLens analyses repositories **statically** and returns architecture maps, metrics and insights.
Repositories are treated as untrusted input: no code from an analysed repository is ever executed.
"""


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    settings.data_dir.mkdir(parents=True, exist_ok=True)
    settings.tmp_dir.mkdir(parents=True, exist_ok=True)

    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        database.configure(settings)
        jobs.init_executor(settings)
        jobs.mark_stale_jobs_failed()
        yield

    app = FastAPI(title="RepoLens API", version=VERSION, description=DESCRIPTION, license_info={"name": "MIT"},
                  docs_url="/api/docs", redoc_url="/api/redoc", openapi_url="/api/openapi.json", lifespan=lifespan)
    app.state.settings = settings
    app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_methods=["GET", "POST", "DELETE"],
                       allow_headers=["Content-Type", "X-GitHub-Token"])

    @app.exception_handler(UnsafeSourceError)
    async def _unsafe(_req: Request, exc: UnsafeSourceError) -> JSONResponse:
        return JSONResponse(status_code=400, content={"detail": str(exc)})

    app.include_router(router)
    return app


app = create_app()
