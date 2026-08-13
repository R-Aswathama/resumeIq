# Flexible Resume Editor

Phase 2 of issue #27 exposes the flexible content contract introduced in Phase 1.
Phase 3 adds the template gallery on top of this contract, while style controls
remain a separate later phase.

## User Workflow

- New resumes start as flexible Professional resumes only when
  `FLEXIBLE_RESUME_BUILDER_ENABLED=true`.
- Existing v1 resumes show an explicit **Enable flexible editing** action.
- The server performs the upgrade using optimistic locking, preserves immutable
  source data, stores the v2 document in `saved_data`, and selects the supported
  Professional presentation.
- The upgrade cannot be reversed in the UI. Existing v2 resumes remain editable
  and renderable if the rollout flag is subsequently disabled.

## Flexible Controls

- Rename, show, hide, and reorder all built-in sections.
- Add, edit, reorder, and remove up to eight custom sections.
- Add custom entries with headings, subheadings, location, dates, description,
  links, and bullets.
- Reorder and duplicate experience, education, project, achievement, skill-group,
  custom-entry, and bullet content. Duplicates always receive fresh IDs.
- Add project subtitle, location, and dates.
- Add education GPA, honors, coursework, and links.

The editor keeps exact PDF preview and final download on the same v2 document and
saved presentation. Hidden sections remain stored but are omitted from rendering
and job-guidance analysis.

## Validation And Safety

- Full name remains required.
- Education entries require institution and credential.
- Experience entries require role/title.
- Projects require a name.
- Custom sections require at least one meaningful entry before save.
- Every section requires a nonblank title before save.
- Links and bullets must be complete or removed.
- The backend repeats critical validation so direct API clients cannot persist
  incomplete custom-section drafts.
- Ownership, CSRF, stale-version protection, truthfulness confirmation, rate
  limits, two-page limits, and renderer isolation remain unchanged.

## Rollout

- Production Bicep defaults `flexibleResumeBuilderEnabled` to `false`.
- Pull-request deployments set `FLEXIBLE_RESUME_BUILDER_ENABLED=true` only on the
  named isolated test Container App.
- The test and production apps share PostgreSQL. Production hides Phase 2 controls
  while the flag is off, but an already-upgraded v2 resume remains saveable and
  renderable to avoid lockout during rollback.
- Production enablement requires an explicit later Bicep/configuration change
  after test-app smoke validation.
