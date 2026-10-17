# ResumeIQ Development Rules & Guidelines

These rules apply to all AI agents and developers working within the ResumeIQ repository.

## 1. Test Verification Standards
Never report a task as complete without executing and verifying the relevant test suites:
- **Backend Tests**: Run via Python 3.12 virtual environment:
  ```bash
  backend/.venv/bin/pytest backend/tests/
  ```
- **Renderer Tests**: Must include `PYTHONPATH=renderer`:
  ```bash
  PYTHONPATH=renderer backend/.venv/bin/pytest renderer/tests/
  ```
- **Frontend Tests**: Run Vitest without watch mode:
  ```bash
  cd frontend && npm test -- --run
  ```
- **Type Checking & Production Build**:
  ```bash
  cd frontend && npm run build
  ```

## 2. LaTeX & Rendering Performance Rules
- **Caching**: LaTeX compilation is CPU-intensive (~1.5–3.5s). Always respect the SHA-256 in-memory LRU cache and HTTP conditional requests (`ETag` and `304 Not Modified`).
- **Debouncing**: Keep keystroke debouncing for live PDF previews tuned (default 750ms). Do not remove or lower debounce below 500ms to avoid compilation request spikes.
- **Database Hygiene**: Never persist ephemeral preview PDF blobs in PostgreSQL. Store only permanent document state in the database; transient previews are held in container RAM or served via 304.

## 3. Privacy & PII Security
- **No PII in Logs**: Never log candidate names, phone numbers, email addresses, or un-sanitized resume bullet text to server logs or Application Insights.
- **Strict Authorization**: Every authenticated route accessing a resume or report must verify ownership in PostgreSQL before returning or modifying data (`_require_report_owner`, `_require_resume_owner`).

## 4. Frontend & Design Standards
- **Dark Mode Compatibility**: All new and updated UI components must support dark mode using Tailwind CSS `dark:*` variant classes.
- **Accessibility**: All interactive elements must have clear accessible names (`aria-label`, visible text, or associated labels), semantic elements (`<button>` over `<div>`), and proper focus states.
- **Preserve Comments**: Preserve existing code comments and docstrings when modifying files.

## 5. Git & PR Workflow
- **Branch Naming**: Use prefixed branches:
  - `feat/<feature-name>`
  - `fix/<bug-description>`
  - `perf/<optimization-description>`
  - `chore/<maintenance-task>`
- **Commits**: Use Conventional Commits and reference associated GitHub issues (e.g., `feat(editor): add custom section tabs (#95)`).

## 6. GitHub Issue Lifecycle & Tracking
- **Check for Related Issues**: Before and after implementing a feature or bug fix, check GitHub (`gh issue list`) to identify any open issues related to the task.
- **Update Progress**: If a matching issue exists, update it with comments or progress notes detailing the implementation, architectural decisions, and verification status.
- **Close Upon Completion**: Always link issues in PR descriptions using GitHub closing keywords (e.g., `Closes #94`), and ensure the issue is closed once the PR is merged and work is verified.

## 7. Strict PR Merging & Closure Policy
- **Never Auto-Merge or Close PRs**: AI agents must **NEVER** merge, squash-merge, auto-merge, or close any pull request on their own initiative.
- **Leave PRs Open for User Review**: After creating a PR (`gh pr create`) and verifying CI/test status, the PR must remain open. Present the PR link and test verification summary to the user.
- **Explicit User Consent Required**: Merging (`gh pr merge` or `git merge`) or closing is strictly prohibited unless the user gives an explicit, unambiguous command for that specific PR (e.g., "merge PR #123" or "merge it").

