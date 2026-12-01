import io
import shutil
import zipfile
from pathlib import Path

import pytest

from app.services import jobs
from conftest import FIXTURE, wait_for


def upload(client, zip_path: Path, name="demo.zip"):
    with open(zip_path, "rb") as fh:
        return client.post("/api/analyses/upload", files={"file": (name, fh, "application/zip")})


@pytest.fixture()
def done(client, fixture_zip):
    r = upload(client, fixture_zip)
    assert r.status_code == 202, r.text
    final = wait_for(client, r.json()["id"])
    assert final["status"] == "completed", final
    return client, final["id"]


def test_health_and_config(client):
    assert client.get("/api/health").json()["status"] == "ok"
    cfg = client.get("/api/config").json()
    assert cfg["max_upload_mb"] > 0 and cfg["server_token_configured"] is False
    langs = {l["language"]: l["level"] for l in client.get("/api/languages").json()}
    assert langs["Python"] == "full" and langs["Go"] == "basic" and langs["Everything else"] == "stats-only"


def test_openapi_docs_available(client):
    spec = client.get("/api/openapi.json").json()
    assert "/api/analyses" in spec["paths"] and "/api/compare" in spec["paths"]
    assert client.get("/api/docs").status_code == 200


def test_upload_flow_and_all_endpoints(done):
    client, aid = done
    meta = client.get(f"/api/analyses/{aid}").json()
    assert meta["progress"] == 100 and meta["summary"]["files"] == 27
    ov = client.get(f"/api/analyses/{aid}/overview").json()
    assert ov["analytics"]["totals"]["files"] == 27 and ov["health"]["score"] is not None
    assert client.get(f"/api/analyses/{aid}/analytics").json()["graph"]["edges_verified"] > 0
    assert client.get(f"/api/analyses/{aid}/insights").status_code == 200
    assert client.get(f"/api/analyses/{aid}/health").json()["criteria"]
    assert client.get(f"/api/analyses/{aid}/metadata").json()["technologies"]

    g = client.get(f"/api/analyses/{aid}/graph").json()
    assert g["nodes"] and g["edges"]
    only_verified = client.get(f"/api/analyses/{aid}/graph", params={"include_inferred": "false"}).json()
    assert all(e["kind"] == "verified" for e in only_verified["edges"]) and len(only_verified["edges"]) < len(g["edges"])
    small = client.get(f"/api/analyses/{aid}/graph", params={"limit": 10}).json()
    assert len(small["nodes"]) == 10 and small["truncated"]

    tree = client.get(f"/api/analyses/{aid}/tree").json()
    assert tree["type"] == "dir" and tree["files"] == 27
    assert {c["name"] for c in tree["children"]} >= {"server", "web", "README.md"}

    page = client.get(f"/api/analyses/{aid}/files", params={"limit": 5, "sort": "loc", "order": "desc"}).json()
    assert page["total"] == 27 and len(page["items"]) == 5 and page["items"][0]["loc"] >= page["items"][1]["loc"]
    q = client.get(f"/api/analyses/{aid}/files", params={"q": "core/", "language": "Python"}).json()
    assert q["total"] == 5 and all("core/" in i["path"] for i in q["items"])
    assert client.get(f"/api/analyses/{aid}/files", params={"q": "%"}).json()["total"] == 0  # LIKE wildcards are escaped
    assert client.get(f"/api/analyses/{aid}/files", params={"sort": "bogus"}).status_code == 400

    f = client.get(f"/api/analyses/{aid}/file", params={"path": "server/app/core/service.py"}).json()
    assert "def compute_total" in f["content"] and f["info"]["in_deps"] and f["info"]["functions"]
    cfg = client.get(f"/api/analyses/{aid}/file", params={"path": "server/app/core/config.py"}).json()
    assert "sk_live" not in cfg["content"]
    assert client.get(f"/api/analyses/{aid}/file", params={"path": "nope.py"}).status_code == 404
    assert client.get(f"/api/analyses/{aid}/file", params={"path": "../../etc/passwd"}).status_code == 404


def test_exports(done):
    client, aid = done
    md = client.get(f"/api/analyses/{aid}/export", params={"format": "markdown"})
    assert md.status_code == 200 and "attachment" in md.headers["content-disposition"]
    assert "# Architecture report" in md.text and "```mermaid" in md.text and "sk_live" not in md.text
    mm = client.get(f"/api/analyses/{aid}/export", params={"format": "mermaid"}).text
    assert mm.startswith("flowchart LR") and "-->" in mm
    js = client.get(f"/api/analyses/{aid}/export", params={"format": "json"}).json()
    assert js["result"]["analytics"]["totals"]["files"] == 27
    gr = client.get(f"/api/analyses/{aid}/export", params={"format": "graph"}).json()
    assert gr["nodes"] and gr["edges"]
    assert client.get(f"/api/analyses/{aid}/export", params={"format": "exe"}).status_code == 422


def test_compare_history_delete(client, fixture_zip, tmp_path):
    a = upload(client, fixture_zip, "one.zip").json()["id"]
    small = tmp_path / "small"
    (small / "pkg").mkdir(parents=True)
    (small / "pkg" / "__init__.py").write_text("")
    (small / "pkg" / "m.py").write_text("def f(x):\n    return x\n")
    z = tmp_path / "small.zip"
    with zipfile.ZipFile(z, "w") as zf:
        for p in small.rglob("*"):
            if p.is_file():
                zf.write(p, p.relative_to(small))
    b = upload(client, z, "two.zip").json()["id"]
    wait_for(client, a); wait_for(client, b)
    cmp = client.get("/api/compare", params={"a": a, "b": b}).json()
    assert cmp["a"]["files"] == 27 and cmp["b"]["files"] == 2
    assert cmp["a"]["circular_groups"] == 1 and cmp["b"]["has_readme"] is False
    assert any(l["language"] == "Python" for l in cmp["languages"])
    hist = client.get("/api/analyses").json()
    assert {h["id"] for h in hist} == {a, b}
    assert client.delete(f"/api/analyses/{a}").status_code == 204
    assert client.get(f"/api/analyses/{a}").status_code == 404
    assert client.get(f"/api/analyses/{a}/files").status_code == 404
    assert [h["id"] for h in client.get("/api/analyses").json()] == [b]
    assert client.get("/api/compare", params={"a": a, "b": b}).status_code == 404


def test_rejects_bad_sources(client):
    for url in ("https://example.com/a/b", "http://github.com/a/b", "file:///etc/passwd", "https://169.254.169.254/x/y"):
        r = client.post("/api/analyses", json={"url": url})
        assert r.status_code == 400, url
    assert client.post("/api/analyses", json={"url": "https://github.com/a/b", "branch": "--evil"}).status_code == 400
    assert client.get("/api/github/branches", params={"url": "https://evil.com/a/b"}).status_code == 400
    r = client.post("/api/analyses/upload", files={"file": ("x.txt", b"hi", "text/plain")})
    assert r.status_code == 400


def test_bad_zip_marks_job_failed_and_cleans_up(client, settings):
    r = client.post("/api/analyses/upload", files={"file": ("bad.zip", b"definitely not a zip", "application/zip")})
    final = wait_for(client, r.json()["id"])
    assert final["status"] == "failed" and "ZIP" in final["error"]
    assert client.get(f"/api/analyses/{final['id']}/overview").status_code == 409
    assert list(settings.tmp_dir.iterdir()) == []  # temp files removed


def test_zip_slip_upload_fails_safely(client, tmp_path):
    z = tmp_path / "evil.zip"
    with zipfile.ZipFile(z, "w") as zf:
        zf.writestr("../../evil.py", "print(1)")
    final = wait_for(client, upload(client, z, "evil.zip").json()["id"])
    assert final["status"] == "failed" and "ZIP-slip" in final["error"]


def test_upload_size_limit(client, settings):
    settings.max_upload_mb = 1
    r = client.post("/api/analyses/upload", files={"file": ("big.zip", b"0" * (2 * 1024 * 1024), "application/zip")})
    assert r.status_code == 413


def test_github_flow_with_mocked_clone(client, monkeypatch):
    calls = {}

    def fake_clone(repo, dest, *, branch, token, settings):
        calls.update(repo=repo, branch=branch, token=token)
        shutil.copytree(FIXTURE, dest)
        return "a" * 40

    monkeypatch.setattr(jobs, "clone_github", fake_clone)
    r = client.post("/api/analyses", json={"url": "https://github.com/octo/demo", "branch": "dev", "token": "ghp_secret_token_value"})
    assert r.status_code == 202
    body = r.json()
    assert "token" not in body and "ghp_secret" not in r.text
    final = wait_for(client, body["id"])
    assert final["status"] == "completed" and final["name"] == "octo/demo" and final["commit_sha"] == "a" * 40
    assert calls["branch"] == "dev" and calls["token"] == "ghp_secret_token_value"
    assert "ghp_secret" not in client.get(f"/api/analyses/{body['id']}/export", params={"format": "json"}).text


def test_timeout_marks_failed(client, monkeypatch, fixture_zip, settings):
    settings.analysis_timeout_sec = -1
    final = wait_for(client, upload(client, fixture_zip).json()["id"])
    assert final["status"] == "failed" and "time limit" in final["error"]


def test_stale_jobs_marked_failed_on_startup(settings):
    from fastapi.testclient import TestClient
    from app import database
    from app.main import create_app

    with TestClient(create_app(settings)):
        with database.session_scope() as s:
            s.add(database.Analysis(id="stale", name="x", source_type="zip", source="x.zip", status="running"))
    with TestClient(create_app(settings)) as c:
        data = c.get("/api/analyses/stale").json()
        assert data["status"] == "failed" and "restarted" in data["error"]
