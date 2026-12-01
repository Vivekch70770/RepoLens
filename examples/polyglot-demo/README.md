# Polyglot demo

A tiny fixture repository used by RepoLens tests and demos. It mixes Python, TypeScript,
JavaScript, Go and Java so that every analyzer has something to chew on.

## Layout

- `server/` — Python service (FastAPI-style layout, with a deliberate circular import)
- `web/` — TypeScript + React-style UI
- `services/go/` — small Go service
- `docs/` — documentation

Run the tests with `pytest` in `server/`.
