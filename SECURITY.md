# Security policy

## Reporting a vulnerability
Please report vulnerabilities **privately** using GitHub's "Report a vulnerability" feature on the repository's Security tab (replace the placeholder owner in `.github/ISSUE_TEMPLATE/config.yml` when you publish). Do not open public issues for security problems. Include reproduction steps and affected versions.

## Security model
RepoLens analyses repositories it does not trust. The design assumptions are:

| Threat | Mitigation | Where |
|---|---|---|
| Executing hostile code | Files are only read as text. No code from an analysed repository is run, imported or built; dependencies are never installed. | whole pipeline |
| SSRF via repository URL | Only `https://github.com/<owner>/<repo>` is accepted: no other hosts, ports, credentials, IPs, query strings or schemes. Git is run with `protocol.allow=never`, `protocol.https.allow=always` and redirects disabled. The GitHub API client refuses cross-host redirects. | `security/urls.py`, `services/ingest.py` |
| Argument injection | Git is invoked with an argument list (no shell). Branch names are validated and passed after `--branch`; the URL is passed after `--`. | `services/ingest.py` |
| ZIP-slip, absolute paths, drive letters, `..` | Every entry is validated and its resolved path must stay inside the extraction directory. | `security/archive.py` |
| Malicious symlinks | Symlink entries in archives are skipped; the scanner never follows symlinks; cloned repos use `core.symlinks=false`. | `security/archive.py`, `services/scanner.py` |
| Zip bombs / huge repos | Limits on upload size, extracted bytes (counted while writing), file count, compression ratio, repository size (also during clone), per-file parse size, wall-clock time. | `config.py`, `services/*` |
| Resource exhaustion | Bounded worker pool, cooperative timeouts, graph node cap, paginated file listings. | `services/jobs.py` |
| Credential leakage | Tokens are used in memory only, passed to Git through environment variables (not the command line), never stored in the database, never returned by the API, scrubbed from error messages. Credential-like values and sensitive files (`.env`, keys) are redacted or hidden and never stored. | `services/ingest.py`, `security/redact.py` |
| Information disclosure | Unexpected errors are logged server-side and reported to clients generically. | `services/jobs.py` |
| Stored XSS | Source code is rendered through a highlighter that escapes input; React escapes all other text. | frontend |

## Known limitations
- Redaction is pattern-based and best-effort; it can miss secrets. Do not analyse repositories you are not allowed to process.
- The tool has no built-in authentication or multi-tenancy. Run it on a trusted network or put it behind an authenticating reverse proxy; anyone who can reach the API can read stored analyses.
- Resource limits are cooperative and per process. Run the backend in a container with CPU/memory limits for stronger isolation.
- Git itself is a large attack surface; keep Git up to date.
- Parsers (Tree-sitter, `ast`) process untrusted text; keep dependencies updated.
