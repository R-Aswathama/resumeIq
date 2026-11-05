import { ChevronDown, Palette, Undo2 } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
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
  disabled = false,
}: {
  presentation: ResumePresentation
  stylePanelEnabled: boolean
  onSelectLayout: (templateId: ResumePresentation['template_id']) => void
  onChange: (presentation: ResumePresentation) => void
  canUndo?: boolean
  onUndo?: () => void
  disabled?: boolean
}) {
  const [open, setOpen] = useState(false)
  const settingsId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const summary = designSummary(presentation, stylePanelEnabled)

  function closeSettings() {
    setOpen(false)
    toggleRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') closeSettings()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open])

  return (
    <section aria-label="Resume design" className="inline-flex items-center">
      <button
        ref={toggleRef}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={settingsId}
        aria-describedby={`${settingsId}-summary`}
        aria-label={open ? 'Close design settings' : 'Change design settings'}
        onClick={() => setOpen((current) => !current)}
        className="journey-btn-quiet no-underline inline-flex items-center gap-1.5 transition-[transform,color] duration-150 ease-out active:scale-[0.97]"
      >
        <Palette className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
        <span>Design:</span>
        <span id={`${settingsId}-summary`} className="font-normal normal-case text-slate-600 dark:text-slate-300">{summary}</span>
      </button>

      <div id={settingsId}>
        {open && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeSettings()
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="resume-design-dialog-title"
              className="animate-modal-in max-h-[85vh] w-full max-w-4xl overflow-y-auto overscroll-contain rounded-2xl border border-border-theme bg-surface p-4 sm:p-5 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-4 border-b border-border-theme pb-3">
                <div>
                  <h2 id="resume-design-dialog-title" className="text-lg font-bold text-content-primary">
                    Resume design & templates
                  </h2>
                  <p className="mt-0.5 text-xs text-content-muted">
                    {summary} · Changes update the preview in real-time.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeSettings}
                  aria-label="Close dialog"
                  title="Close dialog"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-border-theme bg-surface-subtle text-lg text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.93]"
                >
                  ×
                </button>
              </div>

              <div className="pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-border-theme">
                  <p className="journey-copy text-xs">Changes update the preview. Save to account to keep them.</p>
                  {onUndo && (
                    <button
                      type="button"
                      disabled={!canUndo}
                      onClick={onUndo}
                      className="journey-btn-secondary !min-h-8 !py-1 !px-2.5 text-xs inline-flex items-center gap-1.5"
                      title="Undo the last layout or style change without changing resume text."
                    >
                      <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Undo design change
                    </button>
                  )}
                </div>

                <div className="grid gap-6 md:grid-cols-[1.3fr_1fr] items-start pt-3">
                  <div>
                    <ResumeTemplateGallery
                      embedded
                      selected={presentation.template_id}
                      onSelect={onSelectLayout}
                    />
                  </div>
                  <div>
                    {stylePanelEnabled && (
                      <ResumeStylePanel
                        embedded
                        presentation={presentation}
                        onChange={onChange}
                      />
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-theme pt-3 mt-4">
                  <p className="journey-copy text-xs">Closing this panel does not save or discard changes.</p>
                  <button
                    type="button"
                    onClick={closeSettings}
                    className="journey-btn-secondary !min-h-8 !py-1 !px-3 text-xs"
                  >
                    Close
                  </button>
                </div>
              </div>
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