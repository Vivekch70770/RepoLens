# Architecture

## Pipeline
`POST /api/analyses` (or `/upload`) creates a row in SQLite and submits a job to a bounded thread pool (`services/jobs.py`). A job:

1. **Ingest** (`services/ingest.py`): shallow `git clone` with hardened arguments, or safe ZIP extraction, into a temporary directory that is always removed afterwards.
2. **Scan** (`services/scanner.py`): walks the tree without following symlinks; skips vendored/generated directories, lock files, minified bundles and binary files; enforces size and file-count limits.
3. **Parse** (`parsers/`): each file is dispatched to a `LanguageParser` adapter that returns imports, functions (with estimated complexity) and classes. Lines are classified as code / comment / blank (`services/languages.py`).
4. **Graph** (`graph/`): `resolvers.py` maps raw import specifiers to repository files; `builder.py` builds a NetworkX `DiGraph`, detects modules, test-to-source inferences and circular dependencies (strongly connected components of *verified* edges only).
5. **Analyse** (`services/analysis.py`, `tech.py`, `insights.py`, `health.py`): analytics, technology detection, rule-based insights and the health checklist.
6. **Persist**: the summary/result JSON goes to `analyses`; per-file rows (metrics, dependencies, redacted content) go to `analysis_files`.

Progress (`stage`, `progress`) is written to the job row and polled by the UI.

## Verified vs inferred edges
`Resolution.kind` is `verified` when a static import maps deterministically to a file, and `inferred` when heuristics were needed (Go package imports, C include search by file name, Rust `use` paths, test files matched to sources by naming). The distinction is preserved in the API, the graph styling, reports and the docs page.

## Frontend
React + TypeScript SPA. `features/graph/view.ts` is a pure function that filters and aggregates the raw graph into files, folders (by depth) or modules and is unit-tested; `layout.ts` runs dagre; `GraphPage` renders with React Flow. Zustand stores hold UI state (theme, graph filters, toasts). The GitHub token lives in memory unless the user opts into sessionStorage.

## Data model
- `analyses`: id, name, source, branch, commit, status, stage, progress, error, summary (JSON), result (JSON)
- `analysis_files`: analysis_id, path, language, size, loc, counts, degrees, info (JSON), content (redacted text)
