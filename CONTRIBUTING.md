# Contributing to RepoLens

Thanks for helping! This guide gets you from zero to a working pull request.

## Ground rules
1. **Never execute or import code from analysed repositories.** RepoLens only reads files as text.
2. **Never fabricate data.** Metrics come from analysis; heuristic findings must be labelled (`basis: "heuristic"`, `heuristic: true`).
3. Every behaviour change needs a test. Security-relevant changes need a test that proves the attack fails.

## Development setup
See the [README quick start](README.md#quick-start-local-development) or [docs/WINDOWS.md](docs/WINDOWS.md).

```bash
cd backend  && pip install -r requirements-dev.txt && python -m pytest
cd frontend && npm install && npm run lint && npm run typecheck && npm test && npm run build
```

## Project layout
- `backend/app/parsers/` — language adapters (start here to add a language)
- `backend/app/graph/` — import resolution and graph construction
- `backend/app/services/` — pipeline, insights, health, reports, ingestion
- `backend/app/security/` — URL validation, safe ZIP extraction, redaction
- `frontend/src/features/` — graph, explorer, analysis form; `pages/` — routes

## Good first contributions
- A new language adapter ([guide](docs/ADDING_A_LANGUAGE.md)) or a better resolver for an existing one
- Additional technology-detection rules in `backend/app/services/tech.py`
- New insight rules in `backend/app/services/insights.py` (with a clearly stated basis)
- Accessibility and keyboard-navigation improvements in the UI

## Pull requests
- Branch from `main`, keep PRs focused, fill in the PR template.
- CI must pass (backend tests on Python 3.11/3.12; frontend lint, typecheck, tests and build on Node 20/22).
- Update `CHANGELOG.md` under *Unreleased*.

## Reporting security issues
Do **not** open a public issue. See [SECURITY.md](SECURITY.md).
