# Flexible Resume Foundation

Issue #27 introduces flexible resume content and presentation as an additive,
opt-in contract. Phase 1 does not expose template or custom-section controls in
the frontend.

## Compatibility Boundary

- Existing documents remain `schema_version: "1"` and keep their stored
  `standard-v1` or `standard-v2` renderer revision.
- Existing database rows are not backfilled. The nullable `template_id` and
  `style_options` columns remain `NULL` until an owner explicitly selects a new
  presentation in a later phase.
- Flexible documents use `schema_version: "2"`, a complete `section_layout`,
  and optional `custom_sections`.
- Version 2 layouts contain every built-in semantic section exactly once and
  contain one matching layout item for every custom section.
- Hidden sections retain their content and layout position; the renderer omits
  them only from the generated PDF.
- `section_order` remains a derived built-in compatibility projection for v2.
  `section_layout` is authoritative for v2 rendering.

## Presentation Boundary

Clients send a stable user-facing template ID and validated style options. The
backend, not the client, resolves those values to an internal renderer revision.

Phase 1 supports only the following hidden combination:

```text
professional + default style -> standard-v2
```

`compact`, `student`, and non-default style combinations are represented by the
strict contract but return `unsupported_resume_presentation` until their
renderer revisions are implemented. Raw HTML, CSS, Markdown directives, and
LaTeX are never accepted.

## Rollout And Rollback

- `FLEXIBLE_RESUME_BUILDER_ENABLED` defaults to `false` and is reported through
  `/api/auth/status` only when the existing resume editor and renderer are also
  available.
- The current deployment workflow rolls the internal renderer before the app.
  This ordering must remain in place before any frontend sends v2 documents.
- The renderer image build compiles legacy and flexible deterministic fixtures
  with Tectonic in offline mode.
- Rollback keeps the flag off and restores the previous immutable renderer/app
  images. The Phase 1 migration is additive and leaves existing rows unchanged.

## Deferred To Later Phases

- Section management and custom-section editor controls
- Entry and bullet duplication/reordering
- Professional, Compact, and Student gallery previews
- Non-default fonts, density, margins, headings, accent colors, and icon choices
- Builder-first homepage discovery and adoption telemetry