# Controlled Resume Style Panel

Phase 4B of issue #27 exposes the bounded style contract prepared in Phase 4A.
The panel is available only for flexible schema-v2 resumes when
`RESUME_STYLE_PANEL_ENABLED=true`.

## Owner Workflow

Every existing resume opens with **Design** collapsed so content remains the
primary workflow. Its summary shows the selected layout and either default
styling or the active custom settings. An uncustomized saved
presentation has no `style_revision`, so Classic, Condensed, and Open continue
using their immutable Phase 3 renderer revisions.

The panel distinguishes:

- **Layout preset:** Classic, Condensed, or Open. Open was previously labeled
  Bold; the stored `student` template ID and PDF output have not changed. Preset
  names and descriptions share one frontend definition.
- **Appearance:** font family and accent color.
- **Advanced layout settings:** spacing, margins, section dividers, and contact
  icons. These are collapsed by default, with a visible count when advanced
  overrides are active.

The panel explicitly states that settings update the preview and **Save to
account** persists them. Both closing controls use **Close**, never Done or
Apply. Closing does not save or discard changes, and the bottom Close button
returns keyboard focus to the design toggle.

### Preset Samples

Preset cards use first-page images generated from the actual immutable LaTeX
templates, not schematic line drawings. All three use the same synthetic resume
and default styling. **View sample PDF** opens the complete example in a new tab
without selecting a layout or changing the user's draft. The actual editor PDF
continues to use the user's content and current overrides.

Images reserve their dimensions, load lazily, and are imported through Vite for
content-hashed asset URLs. If a sample image cannot load, the card explains the
failure while keeping layout selection and the separate sample PDF available.

To regenerate the checked-in assets, use Tectonic 0.15.0 with the template
packages already cached, plus Poppler's `pdftoppm`:

```bash
cd renderer
python scripts/generate_template_previews.py
```

The generator writes PDFs, 816 x 1056 PNGs, and a provenance manifest under
`frontend/src/assets/resume-presets/`. Tests compare the fixture and generated
LaTeX hashes with current sources, check image dimensions and size, and verify
the sample PDFs retain selectable text. Regenerate assets whenever the sample
fixture or template output changes. No real candidate data is included.

### Undo Design Changes

**Undo design change** restores the previous distinct layout/style configuration
for the current editor. It also supports undoing **Restore layout defaults**.
It never rewinds resume text, suggestions, or section content.

Undo is one step, not a full history or redo stack. Selecting an already-active
setting does not replace the undo snapshot. Closing Design or saving the resume
does not discard that snapshot, but changing resumes/accounts or reloading does.
Undoing after a save makes the restored design an unsaved change. Undoing while
a save is pending follows the editor's existing newer-edit protection.

New customizations
use `style_revision: "style-v2"` and store only explicitly selected overrides.
Every unset control displays **Layout default**, rather than the old inactive
placeholder values. Changing Accent therefore does not change the font, margins,
heading face, name typography, spacing, or page layout.

Owners can choose:

- Lato, Source Sans, or Libertinus
- Tight, Balanced, or Relaxed spacing
- Narrow or Standard margins
- Section dividers: With divider or Without divider (the underlying `ruled` and
  `clean` values are unchanged; this control does not set heading boldness)
- Black, Navy, or Teal accent
- Contact icons: Layout default, Show, or Hide

Font, spacing, margins, headings, and accent also support **Layout default**.
Selecting it removes only that override. Removing the last override returns to
the original unactivated presentation. Explicit `false` for contact icons is an
override, not an inherited value.

Saved `style-v1` custom designs keep their complete style configuration and
original renderer revision. Editing their explicit settings does not migrate
them. Those designs can use **Restore layout defaults** to return to the original
preset, then start a new independent customization.

Explicit style choices are preserved when switching layouts; inherited settings
follow the newly selected preset. **Restore layout defaults**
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
only after the matching renderer compatibility foundation is deployed. Deploy
the renderer with `*-style-v2` support before the API and frontend that emit the
new revision. Do not enable new customizations against an older renderer.

Existing rows are not migrated. Once `style-v2` presentations have been saved,
rollback must retain an API/renderer that understands that revision; disabling
the existing style-panel flag prevents new selections but still allows owners
to save, preview, and download their already-stored design. An older binary
without `style-v2` schema support is not a compatible rollback target. Environments
sharing a database must all understand the new revision before it is enabled.

The exhaustive 648-combination render matrix runs in a parallel pull-request CI
job only when `renderer/**` changes. Deployment image builds always perform a
nine-case offline smoke matrix covering every template/font pair. Frontend-only
PRs and production deployments reuse the already-deployed renderer when its
source is unchanged. This preserves the complete validation gate without
repeating the approximately 40-minute ACR matrix build for every app deployment.

Renderer builds additionally run `scripts/validate_style_inheritance.py`: 54
real-PDF cases across the three layouts covering inherited settings, every
individual override value, and a combined override. The script checks selectable
content and curated fonts, and compares positioned text, font names, font sizes,
and page geometry for default/accent-only PDFs against the original templates.
The renderer unit tests also generate all 5,184 inherited/explicit combinations
and pin the previous default/style-v1 LaTeX outputs to compatibility hashes.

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
