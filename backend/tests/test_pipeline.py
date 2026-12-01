from pathlib import Path

import pytest

from app.config import Settings
from app.graph.builder import FileEntry, build_graph, detect_modules
from app.parsers import get_parser
from app.services.analysis import Progress, analyze_directory
from app.services.languages import count_lines
from app.services.scanner import AnalysisLimitError, scan_repository


@pytest.fixture(scope="module")
def analysis(tmp_path_factory):
    fixture = Path(__file__).resolve().parents[2] / "examples" / "polyglot-demo"
    s = Settings(data_dir=tmp_path_factory.mktemp("d"))
    return analyze_directory(fixture, s, Progress(None, 60), "demo", {"type": "test"})


def test_scanner_skips_generated_and_binary(tmp_path):
    (tmp_path / "node_modules" / "x").mkdir(parents=True)
    (tmp_path / "node_modules" / "x" / "i.js").write_text("x")
    (tmp_path / "venv").mkdir()
    (tmp_path / "venv" / "a.py").write_text("x")
    (tmp_path / "img.png").write_bytes(b"\x89PNG\0\0")
    (tmp_path / "blob.txt").write_bytes(b"abc\0def")
    (tmp_path / "package-lock.json").write_text("{}")
    (tmp_path / "app.min.js").write_text("x")
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "ok.py").write_text("x = 1\n")
    res = scan_repository(tmp_path, max_files=100, max_bytes=10**6)
    assert [f.path for f in res.files] == ["src/ok.py"]
    assert res.skipped["binary"] == 2 and res.skipped["generated"] == 2 and res.skipped["ignored_directories"] == 2


def test_scanner_ignores_symlinks(tmp_path):
    secret = tmp_path / "outside.txt"
    secret.write_text("secret")
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / "a.py").write_text("x=1")
    try:
        (repo / "link.txt").symlink_to(secret)
    except OSError:
        pytest.skip("symlinks unavailable")
    res = scan_repository(repo, max_files=10, max_bytes=10**6)
    assert [f.path for f in res.files] == ["a.py"] and res.skipped["symlinks"] == 1


def test_scanner_limits(tmp_path):
    for i in range(5):
        (tmp_path / f"f{i}.py").write_text("x = 1\n" * 10)
    assert scan_repository(tmp_path, max_files=3, max_bytes=10**6).truncated
    with pytest.raises(AnalysisLimitError):
        scan_repository(tmp_path, max_files=10, max_bytes=100)


def test_count_lines():
    assert count_lines("# c\nx = 1\n\n", "Python") == (1, 1, 1)
    assert count_lines("/* a\n b */\nint x; // t\n// c\n", "C") == (1, 3, 0)
    assert count_lines("a\nb\n", None) == (2, 0, 0)


def test_totals_and_languages(analysis):
    records, result = analysis
    t = result["analytics"]["totals"]
    assert t["files"] == len(records) == 27
    assert t["lines_of_code"] > 0 and t["functions"] >= 10
    langs = {l["language"]: l for l in result["analytics"]["languages"]}
    assert {"Python", "TypeScript", "Go", "Java", "JavaScript"} <= set(langs)
    assert abs(sum(l["pct_code"] for l in langs.values()) - 100) < 0.5


def test_graph_edges_and_cycle(analysis):
    _, result = analysis
    edges = {(e["source"], e["target"]): e for e in result["graph"]["edges"]}
    assert edges[("server/app/main.py", "server/app/api/routes.py")]["kind"] == "verified"
    assert edges[("server/app/api/routes.py", "server/app/core/service.py")]["kind"] == "verified"  # relative import
    assert edges[("web/src/main.tsx", "web/src/components/App.tsx")]["kind"] == "verified"  # tsconfig '@/' alias
    assert edges[("web/src/components/Button.tsx", "web/src/utils/clsx.js")]["kind"] == "verified"
    assert edges[("services/go/main.go", "services/go/internal/util/util.go")]["kind"] == "inferred"
    assert {"server/app/core/helpers.py", "server/app/core/service.py"} in [set(c) for c in result["analytics"]["circular_dependencies"]]


def test_external_packages_exclude_internal_and_stdlib(analysis):
    _, result = analysis
    ext = {e["name"] for e in result["external_dependencies"]}
    assert {"fastapi", "react"} <= ext and not ({"os", "json", "app"} & ext)


def test_technologies_have_evidence_and_confidence(analysis):
    _, result = analysis
    techs = {t["name"]: t for t in result["technologies"]}
    assert techs["React"]["confidence"] == "high" and not techs["React"]["heuristic"]
    assert techs["FastAPI"]["evidence"] and techs["Redis"]["confidence"] == "high"
    assert techs["Java"]["heuristic"]
    assert "Angular" not in techs and "Django" not in techs


def test_secrets_are_redacted_and_reported(analysis):
    records, result = analysis
    cfg = next(r for r in records if r["path"].endswith("core/config.py"))
    assert "sk_live" not in cfg["content"] and "[REDACTED]" in cfg["content"]
    ins = {i["id"]: i for i in result["insights"]}
    assert "secret-like-content" in ins and "sk_live" not in str(ins["secret-like-content"])


def test_insights_are_labeled(analysis):
    _, result = analysis
    ins = {i["id"]: i for i in result["insights"]}
    assert ins["circular-dependencies"]["basis"] == "static-analysis"
    assert ins["unused-modules"]["basis"] == "heuristic"
    assert any("orphan.py" in e for e in ins["unused-modules"]["evidence"])
    assert "missing-readme" not in ins and "missing-license" not in ins


def test_health_is_transparent(analysis):
    _, result = analysis
    h = result["health"]
    assert 0 <= h["score"] <= 100 and h["method"] and h["disclaimer"]
    for c in h["criteria"]:
        assert c["detail"] and c["max"] > 0
    measured = [c for c in h["criteria"] if c["measured"]]
    assert h["score"] == round(sum(c["points"] for c in measured) / sum(c["max"] for c in measured) * 100)


def test_complexity_values(analysis):
    records, _ = analysis
    svc = next(r for r in records if r["path"].endswith("core/service.py"))
    fn = next(f for f in svc["functions"] if f["name"] == "compute_total")
    assert fn["complexity"] == 6  # 1 + for + if + and + elif + or
    

def test_module_detection():
    mods = detect_modules(["pkg/__init__.py", "pkg/a.py", "pkg/sub/__init__.py", "pkg/sub/b.py", "web/package.json", "web/src/x.ts", "top.py"])
    assert mods["pkg/a.py"] == "pkg" and mods["pkg/sub/b.py"] == "pkg/sub" and mods["web/src/x.ts"] == "web" and mods["top.py"] == "(root)"


def test_test_to_source_inference(tmp_path):
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "calc.ts").write_text("export const add = (a: number, b: number) => a + b;\n")
    (tmp_path / "src" / "calc.test.ts").write_text("// no import on purpose\ntest('x', () => {});\n")
    entries = []
    for rel in ("src/calc.ts", "src/calc.test.ts"):
        text = (tmp_path / rel).read_text()
        entries.append(FileEntry(rel, "TypeScript", get_parser("TypeScript").parse(text, rel), is_test="test" in rel))
    g = build_graph(entries, tmp_path)
    assert [(e["source"], e["target"], e["kind"]) for e in g.edges] == [("src/calc.test.ts", "src/calc.ts", "inferred")]
    assert g.cycles == []


def test_inferred_edges_do_not_create_cycles(tmp_path):
    (tmp_path / "a.py").write_text("from b import x\n")
    (tmp_path / "b.py").write_text("x = 1\n")
    entries = [FileEntry(p, "Python", get_parser("Python").parse((tmp_path / p).read_text(), p)) for p in ("a.py", "b.py")]
    assert build_graph(entries, tmp_path).cycles == []
