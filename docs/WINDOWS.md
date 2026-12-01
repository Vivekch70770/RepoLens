# Running RepoLens on Windows with VS Code

## 1. Install prerequisites
- [Python 3.11 or newer](https://www.python.org/downloads/) — tick **Add python.exe to PATH**
- [Node.js 20 or 22 LTS](https://nodejs.org/)
- [Git for Windows](https://git-scm.com/download/win) — required for cloning GitHub repositories
- [VS Code](https://code.visualstudio.com/) (recommended extensions: Python, ESLint)

Verify in PowerShell: `python --version`, `node --version`, `git --version`.

## 2. Open the project
Unzip `repolens.zip`, then in VS Code choose **File → Open Folder…** and select the `repolens` folder. Open two terminals (**Terminal → New Terminal**, then the **+** button).

## 3. Terminal 1 — backend
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Check http://127.0.0.1:8000/api/health and http://127.0.0.1:8000/api/docs.

Optional settings: `copy ..\.env.example .env`, then edit `backend\.env`.

## 4. Terminal 2 — frontend
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173. Analyse a public GitHub URL, or upload a ZIP of `examples\polyglot-demo` (right-click → Send to → Compressed folder).

## 5. Run the tests
```powershell
cd backend;  pip install -r requirements-dev.txt; python -m pytest
cd ..\frontend; npm test
```

## Troubleshooting
| Problem | Fix |
|---|---|
| `Activate.ps1 cannot be loaded… running scripts is disabled` | `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, then reopen the terminal. Or use `.\.venv\Scripts\activate.bat` in cmd. |
| `python` not found | Reinstall Python with *Add to PATH*, or use `py -3.12`. |
| `pip install` fails building tree-sitter | Use Python 3.11–3.13 (64-bit) so prebuilt wheels are used; upgrade pip: `python -m pip install -U pip`. |
| "Git is not installed on the server" | Install Git for Windows and restart the terminal/VS Code. |
| "Cannot reach the RepoLens API" | Backend not running on port 8000, or port in use: start with `--port 8001` and set `VITE_PROXY_TARGET=http://127.0.0.1:8001` before `npm run dev`. |
| GitHub rate limit error | Add a token under Settings (read-only scope), or wait for the reset time. |
| Repository "too large" / timeout | Raise `REPOLENS_MAX_REPO_MB` / `REPOLENS_CLONE_TIMEOUT_SEC` in `backend\.env`. |
| `EPERM` while deleting temp folders | Close tools indexing the `data` folder; RepoLens clears read-only flags itself. |
