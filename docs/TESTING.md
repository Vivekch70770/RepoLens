# Testing

## Commands
```bash
cd backend  && python -m pytest                      # 84 tests
cd frontend && npm run lint && npm run typecheck && npm test && npm run build
```

## What was verified when this project was generated
Environment: Linux, Python 3.12.3, Node 22, Git 2.43.

| Check | Result |
|---|---|
| Backend `pytest` (security, parsers, scanner, pipeline, graph, API incl. upload / mocked GitHub flow / exports / compare / delete / timeouts) | **84 passed** |
| Frontend `eslint` | passed, no errors |
| Frontend `tsc` type check | passed |
| Frontend `vitest` (format utils, graph view logic, highlighting, UI components, stores) | **18 passed** |
| Frontend production build (`vite build`) | succeeded |
| Real `git clone` of a public GitHub repo through `clone_github`, and a clean "not found" error for a missing repo | worked (manual script) |
| Browser smoke test (headless Chromium via Playwright, backend + Vite dev proxy, ZIP of `examples/polyglot-demo`): landing, overview, graph (17 nodes / 14 edges, node sidebar, folder view), explorer with redaction, dependencies, analytics, health, history, docs, settings, theme toggle | passed, **0 console errors** |

## Not verified
- **Docker / Docker Compose**: no Docker daemon was available, so the Dockerfiles and `docker-compose.yml` were written but **not built or run**.
- **Python 3.11 and Node 20**: CI matrix targets them, but they were not run locally (3.12 / Node 22 only).
- **Windows**: instructions are written for Windows but were not executed on Windows. The code avoids POSIX-only behaviour (read-only flag handling on cleanup, no shell) but this is unconfirmed.
- **GitHub Actions** workflow was not executed.
- **Large repositories / performance**: only the small fixture and a tiny public repo were analysed; limits are untested at scale.
- PNG/SVG graph export, fullscreen and the private-repo token flow were not exercised in the browser test.
- The Playwright smoke script is not included in the repository.
