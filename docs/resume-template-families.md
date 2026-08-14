# ATS-Safe Resume Template Families

Phase 3 of issue #27 adds three user-facing presentation families to flexible
schema-v2 resumes. It does not add unrestricted styling or change resume content.

## Template Families

- **Classic** uses the existing balanced `standard-v2` renderer revision
  (`professional` internally).
- **Condensed** uses the denser immutable `compact-v1` renderer revision
  (`compact` internally).
- **Bold** uses the more open, bold-heading `student-v1` renderer revision
  (`student` internally).

The editor uses neutral visual names rather than career-stage labels. This lets
owners compare all layouts without implying that one is intended for a
particular level of experience. Persisted IDs remain unchanged for compatibility.

All families are single-column, use semantic section headings and selectable
text, support every built-in and custom section, compile in the isolated offline
renderer, and retain the existing two-page maximum. Section and entry order come
only from the saved document. Changing a template never rewrites, drops, hides,
or reorders content.

## Editor Behavior

The layout chooser is available only for flexible resumes when
`RESUME_TEMPLATE_GALLERY_ENABLED=true`. It lives inside a collapsed **Design**
control so the content workflow remains prominent. Expanding Design shows a
representative thumbnail for each option. Selecting an option updates the exact
current-resume preview and marks the editor as having unsaved changes. The
selected presentation participates in Save, reload, navigation protection,
preview, and PDF download.

Classic remains the default for new and upgraded resumes. The Phase 4A
renderer understands explicitly marked bounded styles, but the owner-facing
style panel remains unavailable until its separate rollout. Unmarked
presentations continue using the Phase 3 immutable revisions.

## Compatibility And Rollback

- `standard-v1.tex` and `standard-v2.tex` remain unchanged.
- Legacy resumes without presentation metadata retain their stored renderer
  revision and output.
- Each template family resolves to a fixed internal revision; the user-facing
  family name is not coupled to future renderer revisions.
- Production Bicep defaults `resumeTemplateGalleryEnabled` to `false`.
- Pull-request deployment enables the gallery only on the isolated test app and
  rolls the renderer image before the app image.
- If the gallery flag is disabled, new Condensed/Bold selections are hidden and
  rejected, but an already-saved layout remains saveable, previewable, and
  downloadable.

## Validation

The renderer image build warms dependencies for all three application-owned
families, removes generated outputs, and recompiles every fixture with
`--only-cached`. Tests cover exact family/revision matching, unsupported styles,
content preservation, persistence, rollback, response metadata, hidden sections,
and built-in/custom-section rendering.
