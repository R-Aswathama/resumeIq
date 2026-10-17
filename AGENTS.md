# ResumeIQ Agent Guidelines

Welcome to the **ResumeIQ** repository. This document defines project conventions, testing runbooks, and quality standards for all agentic coding sessions.

Detailed skills and rules are packaged in the **`resumeiq` plugin** under [`.agents/plugins/resumeiq/`](file:///.agents/plugins/resumeiq/plugin.json).

---

## Quick Reference Commands

### Running Tests
- **Backend**: `backend/.venv/bin/pytest backend/tests/`
- **Renderer**: `PYTHONPATH=renderer backend/.venv/bin/pytest renderer/tests/`
- **Frontend**: `cd frontend && npm test -- --run`
- **Frontend Build**: `cd frontend && npm run build`

---

## Core Development Rules

1. **Test Verification**:
   - Always run the relevant tests before finishing any task or opening a PR.
   - For changes touching LaTeX or PDF rendering, verify both `backend/tests/` and `renderer/tests/`.

2. **LaTeX Performance & Caching**:
   - Respect SHA-256 in-memory LRU caching (`_PDF_CACHE` and `_CLIENT_PDF_CACHE`).
   - Live preview requests must send `If-None-Match` with the latest ETag.
   - Maintain 750ms keystroke debounce delay in the frontend editor.
   - Never persist ephemeral preview PDF blobs into PostgreSQL.

3. **Security & PII**:
   - Never log candidate PII (names, contact info, emails, resume bullets) to server logs.
   - Always verify resource ownership in PostgreSQL via `_require_report_owner` / `_require_resume_owner`.

4. **UI & Accessibility**:
   - Ensure all new components support dark mode via Tailwind `dark:*` classes.
   - Maintain full keyboard accessibility, semantic tags, and ARIA labels.

5. **Branching & PRs**:
   - Work on prefixed branches: `feat/*`, `fix/*`, `perf/*`, `chore/*`.
   - Use conventional commit messages referencing issue numbers (e.g., `feat(editor): custom sections (#94)`).
