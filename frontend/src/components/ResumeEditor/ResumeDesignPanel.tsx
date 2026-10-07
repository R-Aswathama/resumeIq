import { ChevronDown, Palette, Undo2 } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import type { ResumePresentation } from '../../types'
import ResumeStylePanel from './ResumeStylePanel'
import ResumeTemplateGallery from './ResumeTemplateGallery'
import { STYLE_FIELDS } from './resumeStyleState'
import { RESUME_DESIGN_PRESETS } from './resumeDesignPresets'

const FONT_LABELS = {
  lato: 'Lato',
  'source-sans': 'Source Sans',
  libertinus: 'Libertinus',
} as const

const SPACING_LABELS = {
  compact: 'Tight',
  balanced: 'Balanced',
  spacious: 'Relaxed',
} as const

const ACCENT_LABELS = {
  black: 'Black',
  navy: 'Navy',
  teal: 'Teal',
} as const

export default function ResumeDesignPanel({
  presentation,
  stylePanelEnabled,
  onSelectLayout,
  onChange,
  canUndo = false,
  onUndo,
}: {
  presentation: ResumePresentation
  stylePanelEnabled: boolean
  onSelectLayout: (templateId: ResumePresentation['template_id']) => void
  onChange: (presentation: ResumePresentation) => void
  canUndo?: boolean
  onUndo?: () => void
}) {
  const [open, setOpen] = useState(false)
  const settingsId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const summary = designSummary(presentation, stylePanelEnabled)

  function closeSettings() {
    setOpen(false)
    toggleRef.current?.focus()
  }

  return (
    <section aria-label="Resume design" className="card min-w-0 max-w-full">
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={settingsId}
        aria-describedby={`${settingsId}-summary`}
        aria-label={open ? 'Close design settings' : 'Change design settings'}
        onClick={() => setOpen((current) => !current)}
        className="journey-disclosure min-h-14 min-w-0 gap-3 px-4 py-3"
      >
        <Palette className="h-5 w-5 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-content-primary">Design</span>
          <span id={`${settingsId}-summary`} className="mt-1 block text-xs font-normal leading-5 text-content-muted [overflow-wrap:anywhere]">{summary}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-brand-600 dark:text-brand-400">{open ? 'Close' : 'Change'}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-content-muted transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      <div id={settingsId}>
        {open && (
          <div className="journey-panel grid min-w-0 gap-5 border-t border-border-theme">
            <div className="grid gap-2">
              <p className="journey-copy">Changes update the preview. Save to account to keep them.</p>
              {onUndo && (
                <button
                  type="button"
                  disabled={!canUndo}
                  onClick={onUndo}
                  className="journey-btn-secondary justify-self-start"
                  title="Undo the last layout or style change without changing resume text."
                >
                  <Undo2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Undo design change
                </button>
              )}
            </div>
            <ResumeTemplateGallery
              embedded
              selected={presentation.template_id}
              onSelect={onSelectLayout}
            />
            {stylePanelEnabled && (
              <ResumeStylePanel
                embedded
                presentation={presentation}
                onChange={onChange}
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="journey-copy">Closing this panel does not save or discard changes.</p>
              <button
                type="button"
                onClick={closeSettings}
                className="journey-btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

function designSummary(presentation: ResumePresentation, stylePanelEnabled: boolean): string {
  const layout = RESUME_DESIGN_PRESETS[presentation.template_id].name
  if (!stylePanelEnabled) return layout
  const styles = presentation.style_options
  if (styles.style_revision === 'style-v2') {
    const count = STYLE_FIELDS.filter((field) => styles[field] != null).length
    return count === 0
      ? `${layout} · Default styling`
      : `${layout} · ${count} custom setting${count === 1 ? '' : 's'}${count < STYLE_FIELDS.length ? ' · Other settings use layout defaults' : ''}`
  }
  if (!styles.style_revision) return `${layout} · Default styling`
  return [
    layout,
    FONT_LABELS[styles.font_family],
    SPACING_LABELS[styles.density],
    ACCENT_LABELS[styles.accent_color],
  ].join(' · ')
}