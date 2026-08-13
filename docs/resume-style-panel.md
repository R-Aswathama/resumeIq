# Controlled Resume Style Panel

Phase 4B of issue #27 exposes the bounded style contract prepared in Phase 4A.
The panel is available only for flexible schema-v2 resumes when
`RESUME_STYLE_PANEL_ENABLED=true`.

## Owner Workflow

Every existing resume starts in **Template default** mode. Its saved presentation
has no `style_revision`, so Professional, Compact, and Student continue using
their immutable Phase 3 renderer revisions.

Selecting **Customize style** explicitly adds `style_revision: "style-v1"` and
makes the presentation part of the unsaved editor state. Owners can choose:

- Lato, Source Sans, or Libertinus
- Compact, Balanced, or Spacious density
- Narrow or Standard margins
- Ruled or Clean headings
- Black, Navy, or Teal accent
- Contact icons on or off

Style choices are preserved when switching template families. **Reset to
template default** removes the activation marker and restores the selected
family's immutable Phase 3 output.

## Save And Preview

The presentation already participates in the editor's canonical dirty-state
signature. Style changes therefore:

- update exact preview through the same renderer used by final PDF download
- reset truthfulness confirmation and downloaded state
- trigger unsaved-navigation protection
- persist through explicit Save with optimistic locking
- reload without changing, dropping, hiding, or reordering resume content

The style panel never applies resume text changes and never accepts arbitrary
font names, colors, CSS, HTML, Markdown directives, or LaTeX.

## Rollout

Production remains default-off. Pull-request test deployments enable the panel
only after the Phase 4A renderer compatibility foundation is merged.

The exhaustive 648-combination render matrix runs in a parallel pull-request CI
job only when `renderer/**` changes. Deployment image builds always perform a
nine-case offline smoke matrix covering every template/font pair. Frontend-only
PRs and production deployments reuse the already-deployed renderer when its
source is unchanged. This preserves the complete validation gate without
repeating the approximately 40-minute ACR matrix build for every app deployment.

## Deferred

Builder-first homepage discovery, adoption telemetry, and production enablement
remain Phase 5 work. Per-role title bolding remains the existing content-level
control rather than a global style option.
