# Controlled Resume Style Panel

Phase 4B of issue #27 exposes the bounded style contract prepared in Phase 4A.
The panel is available only for flexible schema-v2 resumes when
`RESUME_STYLE_PANEL_ENABLED=true`.

## Owner Workflow

Every existing resume opens with **Design** collapsed so content remains the
primary workflow. Its summary shows the selected layout and either default
styling or the active custom font, spacing, and accent. An uncustomized saved
presentation has no `style_revision`, so Classic, Condensed, and Bold continue
using their immutable Phase 3 renderer revisions.

The styling controls appear directly when Design is expanded. Changing any
setting explicitly adds `style_revision: "style-v1"` and makes the presentation
part of the unsaved editor state. Owners can choose:

- Lato, Source Sans, or Libertinus
- Tight, Balanced, or Relaxed spacing
- Narrow or Standard margins
- Ruled or Clean headings
- Black, Navy, or Teal accent
- Contact icons on or off

Style choices are preserved when switching layouts. **Restore layout defaults**
appears only while custom styling is active; it removes the activation marker
and restores the selected layout's immutable Phase 3 output. Closing Design
returns the editor to a compact one-line summary.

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

## Adoption telemetry

Saving a resume with a presentation emits a `resume_presentation_saved` activity
event with the selected `template_id`, a `customized` flag, and, when custom
styling is active, the bounded font, density, margin, heading, accent, and
contact-icon enums. The event carries no resume content, names, emails, links,
or section titles, and it fires only after a successful save.

## Deferred

Builder-first homepage discovery and production enablement remain Phase 5 work.
Per-role title bolding remains the existing content-level control rather than a
global style option.
