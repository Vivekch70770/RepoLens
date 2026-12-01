import os
import shutil
import sys
import tempfile
import time
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))
_TMP = tempfile.mkdtemp(prefix="repolens-test-")
os.environ["REPOLENS_DATA_DIR"] = _TMP  # must be set before app.main is imported

FIXTURE = ROOT / "examples" / "polyglot-demo"


@pytest.fixture(scope="session")
def fixture_dir() -> Path:
    return FIXTURE


@pytest.fixture()
def fixture_zip(tmp_path: Path) -> Path:
    out = tmp_path / "polyglot-demo.zip"
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for p in FIXTURE.rglob("*"):
            if p.is_file():
                zf.write(p, Path("polyglot-demo") / p.relative_to(FIXTURE))
    return out


@pytest.fixture()
def settings(tmp_path: Path):
    from app.config import Settings

    s = Settings(data_dir=tmp_path / "data")
    s.data_dir.mkdir(parents=True, exist_ok=True)
    s.tmp_dir.mkdir(parents=True, exist_ok=True)
    return s


@pytest.fixture()
def client(settings):
    from fastapi.testclient import TestClient

    from app.main import create_app

    with TestClient(create_app(settings)) as c:
        yield c


def wait_for(client, analysis_id: str, timeout: float = 30.0) -> dict:
    deadline = time.time() + timeout
    while time.time() < deadline:
        data = client.get(f"/api/analyses/{analysis_id}").json()
        if data["status"] in ("completed", "failed"):
            return data
        time.sleep(0.1)
    raise AssertionError("analysis did not finish in time")
