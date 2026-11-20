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

6. **GitHub Issue Lifecycle**:
   - Check `gh issue list` for existing issues related to the task before/after implementation.
   - Update related issues with comments documenting work done and verification details.
   - Ensure the issue is closed upon task completion (e.g., `Closes #<issue>` in PR).

7. **Strict PR Merging & Closure Policy**:
   - **NEVER** merge, squash-merge, auto-merge, or close any pull request without explicit, unambiguous permission from the user for that specific PR.
   - Always leave pull requests open after creation and test verification so the user can review diffs, test deployments, and approve.
   - Only execute `gh pr merge` or `git merge` if the user explicitly commands it in the conversation (e.g., "merge PR #...", "go ahead and merge").

---

## Skills in the ResumeIQ Plugin

- [`resumeiq-commands`](file:///.agents/plugins/resumeiq/skills/resumeiq-commands/SKILL.md): CLI commands, test execution, and dev server lifecycle.
- [`pdf-diagnostics`](file:///.agents/plugins/resumeiq/skills/pdf-diagnostics/SKILL.md): LaTeX compilation validation, page count inspection, and widow/overflow detection.
- [`docx-document-standards`](file:///.agents/plugins/resumeiq/skills/docx-document-standards/SKILL.md): Cross-platform Word export rules and `docx-js` gotchas.
- [`frontend-design-standards`](file:///.agents/plugins/resumeiq/skills/frontend-design-standards/SKILL.md): Intentional typography, contrast ratios, and avoiding generic AI design tells.
- [`tryresumeiq-ui-design`](file:///.agents/plugins/resumeiq/skills/tryresumeiq-ui-design/SKILL.md): TryResumeIQ-specific UI design craft, visual consistency, conversion hierarchy, and AI-native UX patterns.

---

## Response Style

Detailed rule file: [`response-style.md`](file:///.agents/plugins/resumeiq/rules/response-style.md).

| Rule | Meaning |
|---|---|
| No over-explain | Get to the point. Skip extra background. |
| Simple words | Use easy words. Avoid heavy jargon. |
| No long paragraphs | Break the answer into short pieces. |
| Points and tables | Use bullets or tables. |
| Proper spacing | Leave space between lines. Do not pack text together. |
| Crisp | Say only what is needed. |
| No em-dashes | Do not use an em-dash. Use a comma or a period. |

Apply this to every response: code, explanation, and discussion.

