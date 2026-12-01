<p align="center"><img src="assets/logo.svg" alt="RepoLens" height="72"></p>

<p align="center"><strong>Turn repositories into interactive architecture maps.</strong></p>

<p align="center">
  <a href="LICENSE">MIT License</a> ·
  <a href="docs/ARCHITECTURE.md">Architecture</a> ·
  <a href="docs/WINDOWS.md">Windows setup</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

RepoLens statically analyses a GitHub repository (or a ZIP archive) and shows how the code fits together: an interactive dependency graph, a file explorer, code metrics, rule-based architecture insights and a transparent health checklist. It is built for developers, students and contributors who need to understand an unfamiliar codebase quickly.

> **RepoLens never executes analysed code and never installs its dependencies.** Every repository is treated as untrusted input. See [SECURITY.md](SECURITY.md).

## Features

- **Analyse** a public GitHub URL (with branch selection), upload a ZIP, revisit and delete previous analyses. Private repositories work with an optional token.
- **Interactive graph** (React Flow): file / folder / module views, expand and collapse, search, language filters, minimap, fullscreen, connected-node highlighting, PNG / SVG / JSON export.
- **Verified vs inferred**: solid edges are imports resolved from source; dashed edges are heuristic and always labelled.
- **Explorer**: VS Code-style tree, syntax-highlighted preview, per-file metrics, symbols and incoming/outgoing dependencies.
- **Analytics** computed from real parsing: lines of code, comments, language mix, functions, classes, estimated cyclomatic complexity, circular dependencies, most connected modules.
- **Technology detection** from manifests, config files and imports; heuristic results are labelled.
- **Architecture insights** (unused modules, coupling, large files, complex functions, missing docs/tests/license, patterns). Heuristic findings are never presented as confirmed bugs.
- **Health indicators**: a checklist whose every criterion and point value is shown. It does not claim to measure quality or security.
- **Compare** two analyses; **export** Markdown, JSON, Mermaid and graph JSON reports.

## Preview

These screenshots were captured from a real run of RepoLens against the small fixture repository in [`examples/polyglot-demo`](examples/polyglot-demo).

| Overview | Dependency graph |
|---|---|
| ![Overview](assets/screenshots/overview.png) | ![Graph](assets/screenshots/graph.png) |
| **Explorer** | **Light theme** |
| ![Explorer](assets/screenshots/explorer.png) | ![Light theme](assets/screenshots/light.png) |

## Quick start (Docker)

```bash
cp .env.example .env        # optional
docker compose up --build
# open http://localhost:8080   (API docs: http://localhost:8080/api/docs)
```

## Quick start (local development)

Requirements: Python 3.11+, Node.js 20+, Git (needed for cloning GitHub repositories).

```bash
# terminal 1 - backend
cd backend
python -m venv .venv && source .venv/bin/activate     # Windows: see docs/WINDOWS.md
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# terminal 2 - frontend
cd frontend
npm install
npm run dev                                            # http://localhost:5173
```

Windows + VS Code step-by-step instructions: [docs/WINDOWS.md](docs/WINDOWS.md). Try it without a network by uploading a ZIP of `examples/polyglot-demo`.

## Architecture

```mermaid
flowchart LR
  UI[React + TypeScript UI<br/>React Flow, Recharts, Zustand] -->|REST /api| API[FastAPI]
  API --> Jobs[Background job pool]
  Jobs --> Ingest[Ingest<br/>git clone / safe ZIP extract]
  Ingest --> Scan[Scanner<br/>ignore rules, limits]
  Scan --> Parsers[Parser adapters<br/>ast, Tree-sitter, regex]
  Parsers --> Graph[Resolvers + NetworkX graph]
  Graph --> Analysis[Analytics, insights, health]
  Analysis --> DB[(SQLite via SQLAlchemy)]
  API --> DB
```

More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS 3, React Flow (`@xyflow/react`), Recharts, Zustand, Lucide, highlight.js, dagre |
| Backend | Python 3.11+, FastAPI, Pydantic, SQLAlchemy, SQLite, NetworkX, Tree-sitter, Python `ast`, Git CLI |
| Tooling | Docker, Docker Compose, GitHub Actions, Pytest, Vitest, ESLint |

> GitPython is listed in `requirements.txt` for future use; cloning currently uses the Git CLI with hardened arguments (see `backend/app/services/ingest.py`).

## Supported languages

| Language | Level | What is extracted |
|---|---|---|
| Python | **Full** (`ast`) | imports (relative + absolute), functions, classes, complexity, docstrings |
| JavaScript / TypeScript (incl. JSX/TSX) | **Full** (Tree-sitter) | ES imports, re-exports, `require`, dynamic `import()`, tsconfig `paths`, functions, classes, complexity |
| Java, C, C++, Go, Rust | **Basic** (regex adapters) | imports / includes / `use` / `mod`, function and type declarations, estimated complexity |
| Everything else | Stats only | files, lines, comment/blank lines (where the comment syntax is known) |

Adding a language is designed to be easy: [docs/ADDING_A_LANGUAGE.md](docs/ADDING_A_LANGUAGE.md).

## API

Interactive OpenAPI documentation is served at `/api/docs` (Swagger UI) and `/api/redoc`. Main endpoints:

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/analyses` | Start an analysis of a GitHub URL |
| `POST` | `/api/analyses/upload` | Start an analysis of a ZIP |
| `GET` | `/api/analyses` · `/api/analyses/{id}` | History · job status and progress |
| `DELETE` | `/api/analyses/{id}` | Delete a cached analysis |
| `GET` | `/api/analyses/{id}/overview` `/metadata` `/analytics` `/insights` `/health` | Results |
| `GET` | `/api/analyses/{id}/graph` `/tree` `/files` `/file?path=` | Graph, tree, paginated files, file details |
| `GET` | `/api/compare?a=&b=` | Compare two analyses |
| `GET` | `/api/analyses/{id}/export?format=markdown\|json\|mermaid\|graph` | Reports |
| `GET` | `/api/github/branches?url=` | Branches of a GitHub repository |

## Configuration

All settings are environment variables prefixed `REPOLENS_` (see [.env.example](.env.example)): size limits, timeouts, graph node cap, allowed CORS origins and an optional `REPOLENS_GITHUB_TOKEN`.

## Known limitations

- Analysis is static. Dynamic imports built from variables, reflection, code generation and framework conventions (e.g. file-system routing) are not fully understood, so graphs can be incomplete.
- Java, C, C++, Go and Rust use regex adapters: complexity is approximate, wildcard/macro-heavy code can be missed, and Go/C resolution produces inferred (not verified) edges.
- "Potentially unused modules" and technology detection are heuristics. Complexity is an estimate.
- Lines of code are approximate where comment markers appear inside strings.
- Very large repositories are limited by configurable file, size and time limits; the graph is capped to the most connected files.
- Cloning uses GitHub only (no GitLab/Bitbucket). Docker images were not built in the environment where this project was generated; see [docs/TESTING.md](docs/TESTING.md) for exactly what was verified.

## Roadmap

- [ ] Tree-sitter adapters for Java, Go, Rust, C and C++ (replace regex adapters)
- [ ] Incremental re-analysis and result caching by commit SHA
- [ ] Git history signals (churn, hotspots)
- [ ] Monorepo workspace awareness (npm/pnpm workspaces, Cargo workspaces)
- [ ] Shareable static HTML report export
- [ ] More frameworks in technology detection

## Contributing

Contributions are welcome — start with [CONTRIBUTING.md](CONTRIBUTING.md) and the issues labelled `good first issue`. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE).
