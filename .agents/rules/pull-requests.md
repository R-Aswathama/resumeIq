# Pull Request Merging & Closure Rules

Strict requirements for AI agents and automated workflows handling pull requests in this repository:

1. **NO Autonomous PR Merging or Closing**:
   - AI agents must **NEVER** merge, auto-merge, squash, or close any pull request without explicit, unambiguous permission from the user for that specific PR.
   - Do NOT run `gh pr merge`, `git merge <branch>`, or `gh pr close` unless the user explicitly orders you to merge or close that PR.

2. **Leave PRs Open for Human Review**:
   - After creating a PR via `gh pr create` and verifying that all tests pass, always leave the PR open.
   - Provide the PR URL, summary of changes, and test results in the conversation for the user to review.

3. **Explicit Per-PR User Consent Required**:
   - Permission must be direct and affirmative (e.g., "merge PR #135", "looks good, go ahead and merge").
   - Previous approvals or approvals on other PRs do not carry over.
