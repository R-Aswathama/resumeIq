---
name: resumeiq-commands
description: >-
  Provides the exact CLI commands, testing environments, and development workflows for the ResumeIQ repository.
  Use this skill whenever running tests, starting dev servers, running type checks, or verifying changes in backend, frontend, or renderer.
---

# ResumeIQ CLI Commands & Workflows

This skill provides the exact commands and environment configurations to run, test, and build services in the ResumeIQ project.

## Directory Structure
- `backend/`: FastAPI Python application using virtual environment in `backend/.venv/`
- `renderer/`: Tectonic-based LaTeX compilation microservice
- `frontend/`: React 19 + TypeScript + Vite + Tailwind CSS SPA

---

## 1. Running Tests

### Backend Unit & Route Tests
Always use the virtual environment python/pytest binary:
```bash
backend/.venv/bin/pytest backend/tests/
```

To run a single test file:
```bash
backend/.venv/bin/pytest backend/tests/test_resume_routes.py
```

To run a specific test:
```bash
backend/.venv/bin/pytest backend/tests/test_resume_routes.py -k test_preview_supports_etag_and_304_not_modified
```

### Renderer Service Tests
Renderer tests require `PYTHONPATH=renderer` so Python can resolve imports from `renderer/app`:
```bash
PYTHONPATH=renderer backend/.venv/bin/pytest renderer/tests/
```

### Frontend Tests (Vitest)
Always pass `--run` to prevent Vitest from staying open in interactive watch mode:
```bash
cd frontend && npm test -- --run
```

To run a single frontend test file:
```bash
cd frontend && npm test -- --run src/pages/ResumeEditorPage.test.tsx
```

### Frontend Type Check & Production Build
To verify TypeScript definitions and Vite packaging:
```bash
cd frontend && npm run build
```

---

## 2. Local Development Servers

### Backend API
From the repository root:
```bash
backend/.venv/bin/uvicorn app.main:app --app-dir backend --reload --port 8000
```

### Renderer Service
```bash
PYTHONPATH=renderer backend/.venv/bin/uvicorn app.main:app --app-dir renderer --reload --port 8001
```

### Frontend Web App
```bash
cd frontend && npm run dev
```

---

## 3. Git & Verification Checklist

Before pushing changes or submitting a PR:
1. Run backend tests: `backend/.venv/bin/pytest backend/tests/`
2. Run renderer tests: `PYTHONPATH=renderer backend/.venv/bin/pytest renderer/tests/`
3. Run frontend tests: `cd frontend && npm test -- --run`
4. Run build check: `cd frontend && npm run build`
5. Create PR with `gh pr create` linking relevant issue numbers.
