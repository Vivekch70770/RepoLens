import zipfile
from pathlib import Path

import pytest

from app.security import UnsafeSourceError, is_sensitive_filename, parse_github_url, redact, safe_extract_zip, validate_branch


@pytest.mark.parametrize("url,owner,name,branch", [
    ("https://github.com/pallets/flask", "pallets", "flask", None),
    ("https://github.com/pallets/flask.git", "pallets", "flask", None),
    ("https://github.com/pallets/flask/", "pallets", "flask", None),
    ("github.com/pallets/flask", "pallets", "flask", None),
    ("https://github.com/vercel/next.js/tree/canary", "vercel", "next.js", "canary"),
    ("https://github.com/o/r/tree/feature/x-y", "o", "r", "feature/x-y"),
])
def test_valid_github_urls(url, owner, name, branch):
    repo = parse_github_url(url)
    assert (repo.owner, repo.name, repo.branch) == (owner, name, branch)
    assert repo.clone_url == f"https://github.com/{owner}/{name}.git"


@pytest.mark.parametrize("url", [
    "http://github.com/a/b", "https://gitlab.com/a/b", "https://github.com.evil.com/a/b", "https://evil.com/github.com/a/b",
    "https://user:pw@github.com/a/b", "https://github.com:8080/a/b", "https://github.com/a", "https://github.com/a/b/issues",
    "file:///etc/passwd", "ssh://git@github.com/a/b", "https://127.0.0.1/a/b", "https://localhost/a/b", "https://github.com/../b",
    "https://github.com/a/b?x=1", "https://github.com/a/b c", "", "   ", "https://[::1]/a/b", "https://github.com/-a/b",
    "https://github.com/a/b/tree/../../x", "https://169.254.169.254/latest/meta-data",
])
def test_rejected_urls(url):
    with pytest.raises(UnsafeSourceError):
        parse_github_url(url)


@pytest.mark.parametrize("branch", ["--upload-pack=evil", "-x", "a..b", "a b", "x@{1}", "a.lock", "", "a//b", "a;rm -rf"])
def test_rejected_branches(branch):
    with pytest.raises(UnsafeSourceError):
        validate_branch(branch)


def test_valid_branch():
    assert validate_branch("release/1.2.x") == "release/1.2.x"


def _zip(path: Path, entries: dict, symlink: str | None = None) -> Path:
    with zipfile.ZipFile(path, "w") as zf:
        for name, data in entries.items():
            zf.writestr(name, data)
        if symlink:
            info = zipfile.ZipInfo(symlink)
            info.create_system = 3
            info.external_attr = (0o120777 << 16)
            zf.writestr(info, "/etc/passwd")
    return path


def test_zip_slip_rejected(tmp_path):
    z = _zip(tmp_path / "a.zip", {"../evil.txt": "x"})
    with pytest.raises(UnsafeSourceError):
        safe_extract_zip(z, tmp_path / "out", max_total_bytes=10**6, max_files=100)
    assert not (tmp_path / "evil.txt").exists()


@pytest.mark.parametrize("name", ["/abs.txt", "C:/win.txt", "a/../../b.txt", "a\\..\\..\\b.txt", "evil:stream"])
def test_zip_unsafe_names(tmp_path, name):
    z = _zip(tmp_path / "a.zip", {name: "x"})
    with pytest.raises(UnsafeSourceError):
        safe_extract_zip(z, tmp_path / "out", max_total_bytes=10**6, max_files=100)


def test_zip_symlink_skipped(tmp_path):
    z = _zip(tmp_path / "a.zip", {"ok.txt": "hi"}, symlink="link")
    stats = safe_extract_zip(z, tmp_path / "out", max_total_bytes=10**6, max_files=100)
    assert stats["skipped_symlinks"] == 1
    assert (tmp_path / "out" / "ok.txt").exists()
    assert not (tmp_path / "out" / "link").exists()


def test_zip_size_limit_uses_real_bytes(tmp_path):
    z = _zip(tmp_path / "a.zip", {"big.txt": "a" * 5000})
    with pytest.raises(UnsafeSourceError):
        safe_extract_zip(z, tmp_path / "out", max_total_bytes=1000, max_files=100)


def test_zip_file_count_limit(tmp_path):
    z = _zip(tmp_path / "a.zip", {f"f{i}.txt": "x" for i in range(10)})
    with pytest.raises(UnsafeSourceError):
        safe_extract_zip(z, tmp_path / "out", max_total_bytes=10**6, max_files=5)


def test_not_a_zip(tmp_path):
    p = tmp_path / "x.zip"
    p.write_bytes(b"not a zip")
    with pytest.raises(UnsafeSourceError):
        safe_extract_zip(p, tmp_path / "out", max_total_bytes=10**6, max_files=5)


def test_redaction():
    text = 'key = "AKIAABCDEFGHIJKLMNOP"\npassword: hunter2hunter2\ntoken = os.environ["X"]\nnormal = 5'
    out, n = redact(text)
    assert "AKIA" not in out and "hunter2" not in out
    assert 'os.environ["X"]' in out and "normal = 5" in out
    assert n >= 2
    pem = "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----"
    assert redact(pem)[0] == "[REDACTED]"


def test_sensitive_filenames():
    assert is_sensitive_filename(".env") and is_sensitive_filename(".env.production") and is_sensitive_filename("server.pem")
    assert not is_sensitive_filename(".env.example") and not is_sensitive_filename("main.py")
