"""Entry point of the demo server."""
from fastapi import FastAPI

from app.api import routes
from app.core import config

app = FastAPI(title=config.APP_NAME)
app.include_router(routes.router)
