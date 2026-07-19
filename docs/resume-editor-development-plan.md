# Truthful Resume Editor Development Plan

Issue: #5, AI Resume Rewriter

## Product Decisions

- Use the supplied Overleaf resume as the fixed `standard-v1` visual template.
- Treat the sample content as an example only; never include Rahul-specific data in the template.
- Require a signed-in report owner to edit, preview, save, or download a resume.
- Support contact details, summary, education, experience, projects, achievements, and skills.
- Treat every AI change as a proposal, not a fact.
- Require private evidence notes for unsupported claims before applying them.
- Compile exact LaTeX for both preview and final PDF.
- Target one page, warn and allow two pages, and reject more than two without truncation.
- Store the private structured source with the report, but save edited content only after an explicit Save.
- Never persist generated PDF bytes or compiler working files.
- Ship PDF first. DOCX, Markdown, arbitrary templates, autosave, and version history are deferred.

## Phase 1: Private Contract and Persistence

Status: Complete

- [x] Add strict structured-resume, proposal, decision, save, and render schemas.
- [x] Reject unknown fields so raw LaTeX cannot enter the API contract.
- [x] Validate stable IDs, safe URL schemes, list limits, and truthfulness confirmation.
- [x] Add one `resume_documents` table per owned analysis.
- [x] Store immutable source data, private proposals, optional saved data/decisions, template version, and optimistic version.
- [x] Add owner and analysis foreign keys with delete cascades.
- [x] Explicitly delete private resume documents during account deletion.
- [x] Add schema, model, migration, uniqueness, and deletion tests.

Validation completed:

- Alembic upgrade, downgrade, and re-upgrade pass through revision `20260720_0005`.
- Focused schema, ownership, extraction, sharing, rendering, and deletion tests pass.
- PostgreSQL 16 migration plus the complete backend suite pass.
- Production-architecture AMD64 renderer image builds and compiles the fixed template with Docker networking disabled.
- Routed desktop/mobile editor views have no horizontal overflow in browser inspection.

## Phase 2: Truthful Private Extraction

Status: Complete

- [x] Preserve the public `AnalysisResult` and shared-report response contract.
- [x] Add an internal analysis envelope containing the public report plus private structured resume/proposals.
- [x] Enable private extraction only for signed-in analyses.
- [x] Extend Azure OpenAI plus deterministic test fixtures; heuristic fallback safely returns `source_required` rather than an incomplete resume.
- [x] Assign entry and proposal IDs on the server, never in model output.
- [x] Validate private output independently so extraction failure does not discard a valid readiness report.
- [x] Persist the report and private resume document in one transaction.
- [x] Add a safe `source_required` state when extraction is unavailable.
- [x] Add owner-only source re-upload for legacy reports; never infer missing employment or education from recommendations.

## Phase 3: Owner-Only Editor API

Status: Complete

- [x] Add `GET /api/reports/{id}/resume` for editor bootstrap.
- [x] Add `POST /api/reports/{id}/resume/source` for legacy/recovery uploads.
- [x] Add `PUT /api/reports/{id}/resume` for explicit optimistic-lock saves.
- [x] Add `POST /api/reports/{id}/resume/preview` for exact inline PDF preview.
- [x] Add `POST /api/reports/{id}/resume/pdf` for final attachment download.
- [x] Apply owner-scoped `404`, session, CSRF, origin, size, and per-user render controls.
- [x] Block applied evidence-required proposals until a private evidence note exists.
- [x] Generate a sanitized `<Candidate Name>.pdf` filename with a safe fallback.
- [x] Prove shared report links never expose source data, proposals, decisions, or saved resumes.

## Phase 4: Isolated LaTeX Renderer

Status: Complete locally; Azure deployment pending

- [x] Create a standalone `renderer/` service and image.
- [x] Port the fixed template to `standard-v1.tex` with conditional sections and no sample identity data.
- [x] Accept validated structured JSON only; never accept LaTeX, paths, images, or remote assets.
- [x] Escape all LaTeX metacharacters and separately validate links.
- [x] Pin Tectonic and an offline package bundle.
- [x] Compile as non-root with `--untrusted`, `--only-cached`, no shell escape, deterministic settings, and a fresh temporary directory.
- [x] Enforce input, timeout, memory, output-size, page-count, and concurrency limits.
- [x] Return one/two-page metadata and reject three or more pages without truncating.
- [x] Keep logs free of names, contact details, links, resume text, TeX source, and compiler output.
- [x] Add an injectable backend renderer client and stable error mapping.

## Phase 5: Azure and Delivery

Status: Implementation complete; Azure what-if/apply pending

- [x] Add a production renderer Container App with internal-only ingress.
- [x] Give it a dedicated identity with ACR Pull only and no Key Vault, database, storage, or OpenAI access.
- [x] Add a separate internal renderer for the PR test app.
- [x] Use immutable app and renderer image tags.
- [x] Add readiness probes, one warm replica, bounded scaling, and a feature flag defaulting off.
- [x] Update Bicep parameters and deployment scripts without changing the custom-domain rebind behavior.
- [x] Update CI to test and build the renderer independently.
- [x] Run Bicep validation and production/test Azure what-if before applying infrastructure.

## Phase 6: Side-by-Side Editor

Status: Implementation complete; browser smoke pending

- [x] Add `/report/:id/resume` as a lazy owner-only route.
- [x] Add an `Edit and improve resume` report action.
- [x] Show exact PDF preview beside the editor on desktop.
- [x] Use Edit/Preview segmented views on smaller screens.
- [x] Group proposals by section and label them as source-supported or confirmation-required.
- [x] Support Apply, Reject, Edit, evidence note/URL, direct field editing, reorder, add, and remove.
- [x] Debounce preview generation, cancel stale requests, preserve the last good preview, and revoke old Blob URLs.
- [x] Protect unsaved changes without placing resume content in browser storage.
- [x] Keep Save explicit and handle stale versions without overwriting local edits.
- [x] Allow PDF download before asking whether to save the version.
- [x] Add Vitest and React Testing Library coverage for proposal and editor state behavior.

## Phase 7: Rollout Verification

Status: Pending

- [x] Run migration and complete backend regression suites against PostgreSQL.
- [x] Prove renderer compilation works offline with networking disabled.
- [ ] Test LaTeX injection payloads, malicious URLs, Unicode, long fields, timeout, and cleanup.
- [x] Test owner, foreign-user, guest, shared-link, CSRF, stale-save, evidence, and account-deletion behavior.
- [ ] Test desktop/mobile editor states, accessibility, preview races, overflow, download filename, and explicit Save.
- [ ] Deploy schema and renderer with the feature disabled.
- [ ] Enable and verify the test app with synthetic data.
- [ ] Compare generated PDFs visually with the supplied Overleaf reference.
- [ ] Enable production and monitor only non-PII render success, duration, timeout, page count, and overflow metrics.
- [ ] Keep rollback available through the feature flag and previous immutable image tags.

## Definition of Done

The feature is complete when a signed-in report owner can review truthful, job-specific proposals; edit every resume section; provide evidence for unsupported claims; see an exact one- or two-page LaTeX preview; download a correctly named PDF; explicitly save the structured version; reopen it later; and delete all associated data through report/account deletion, while guests, other users, and share-link viewers cannot access the private resume document.