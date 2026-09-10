# Controlled Resume Style Foundation

Phase 4A of issue #27 adds renderer and persistence compatibility for bounded
style settings. It intentionally does not expose the editor style panel. The
panel ships separately only after this compatibility layer is merged and
available to production and the isolated test app.

## Explicit Activation

Existing schema-v2 resumes already store the six default style fields from the
Phase 1 contract. Those fields were previously inert. Treating them as active
would change existing PDFs without an owner action, so Phase 4 introduces an
internal nullable activation marker:

```json
{
  "style_revision": "style-v1"
}
```

A presentation without this marker continues to resolve to the immutable Phase 3
revisions:

- Professional -> `standard-v2`
- Compact -> `compact-v1`
- Student -> `student-v1`

A marked presentation resolves to a separate immutable styled revision:

- Professional -> `professional-style-v1`
- Compact -> `compact-style-v1`
- Student -> `student-style-v1`

No migration or row backfill is required. Stored style JSON without the marker
parses as unactivated and keeps its existing output. The inactive marker is also
omitted from API and stored JSON, so the pre-Phase-4 production backend can read
rows saved by the isolated test app while both versions share PostgreSQL.

## Bounded Settings

Only application-owned enum values are accepted:

- Font: Lato, Source Sans, or Libertinus
- Density: Compact, Balanced, or Spacious
- Margins: Narrow or Standard
- Heading treatment: Ruled or Clean
- Accent: Black, Navy, or Teal
- Contact icons: On or Off

The renderer converts these values to fixed LaTeX fragments. It never accepts
font names, colors, dimensions, CSS, HTML, Markdown directives, or LaTeX from a
client. Per-role bold emphasis remains the existing content-level control and is
not duplicated by this presentation contract.

## Matrix Validation

The renderer image generates and validates every allowed combination:

```text
3 templates x 3 fonts x 3 densities x 2 margins x 2 headings x 3 accents x 2 icon modes
= 648 combinations
```

The build warms each curated font under every template family, removes generated
outputs, then compiles all 648 combinations with Tectonic `--only-cached`. Every
result must be a selectable one- or two-page PDF containing required built-in and
custom-section fixture text. This exhaustive gate intentionally adds several
minutes to a cold renderer image build (about eight minutes on the verified local
Docker environment); Docker layer caching avoids repeating it when renderer
inputs are unchanged. The matrix defaults to four workers and a bounded
120-second per-file timeout so lower-CPU ACR builders do not fail from parallel
compiler contention.

## Rollout And Rollback

`RESUME_STYLE_PANEL_ENABLED` defaults to `false` and depends on the editor,
flexible builder, and template gallery. Phase 4A leaves it disabled in pull
request and production deployments.

When the flag is off:

- new marked style selections are rejected
- unmarked Phase 3 presentations continue unchanged
- an already-stored marked presentation remains saveable, previewable, and
  downloadable so rollback cannot lock an owner out
- changing the stored style or selecting a new marked presentation remains
  rejected

Phase 4B will add the editor controls and explicitly opt an owner into
`style-v1`. Discovery, adoption analytics, and production enablement remain Phase
5 work.

## Independent Overrides (`style-v2`)

The complete `style-v1` configuration and its existing renderer output are
immutable. New independent customizations use a separate sparse contract:

```json
{
  "template_id": "compact",
  "style_options": {
    "style_revision": "style-v2",
    "accent_color": "navy"
  }
}
```

The API and renderer resolve this to `compact-style-v2`, derived from the
immutable Compact template with only its color overridden. Professional and
Student use `professional-style-v2` and `student-style-v2`. Omitted or null
settings inherit; nulls are omitted from serialized API/stored JSON. Allowed
explicit values remain the same bounded enums. No arbitrary styling is accepted.

Rendering applies only selected fragments. It never inserts font, margin, or
density changes as a side effect of another setting, and preserves each layout's
name and heading typography unless the relevant control is changed. An empty
override set generates exactly the original template source.

The browser shows inherited values as **Layout default**, and does not copy the
inert Phase 1 placeholder fields into a newly activated design. This avoids
presenting Lato/Balanced/Standard as effective values on an unactivated preset
whose actual typography and spacing differ.

No database migration is required, and old saved designs stay unchanged.
Deployment must still coordinate schema compatibility: update the renderer
first, then API/frontend, and enable customization only when every environment
sharing stored resumes can parse `style-v2`. After saving new-revision rows, use
the feature flag for rollback with compatible binaries, not a pre-v2 server.
See [the style-panel workflow](resume-style-panel.md) for validation details.
