import { Palette } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { ResumePresentation } from '../../types'
import ResumeDesignStudio from './ResumeDesignStudio'
import { RESUME_DESIGN_PRESETS } from './resumeDesignPresets'
import { STYLE_FIELDS } from './resumeStyleState'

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
  slate: 'Slate',
  forest: 'Forest',
} as const

export default function ResumeDesignPanel({
  presentation,
  stylePanelEnabled,
  onSelectLayout,
  onChange,
  pageCount = null,
  canUndo = false,
  onUndo,
  disabled = false,
  open: controlledOpen,
  onOpenChange,
  docked = false,
  dockedPanelId,
}: {
  presentation: ResumePresentation
  stylePanelEnabled: boolean
  onSelectLayout: (templateId: ResumePresentation['template_id']) => void
  onChange: (presentation: ResumePresentation) => void
  pageCount?: number | null
  canUndo?: boolean
  onUndo?: () => void
  disabled?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  docked?: boolean
  dockedPanelId?: string
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const settingsId = useId()
  const toggleRef = useRef<HTMLButtonElement>(null)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen
  const wasOpen = useRef(open)
  const summary = designSummary(presentation, stylePanelEnabled)

  function setOpenState(next: boolean, restoreFocus = false) {
    if (!isControlled) setInternalOpen(next)
    onOpenChange?.(next)
    if (!next && restoreFocus) {
      toggleRef.current?.focus()
    }
  }

  function closeSettings() {
    setOpenState(false, true)
  }

  useEffect(() => {
    if (wasOpen.current && !open && docked) {
      // Keep focus intact unless explicitly requested via Escape or Close.
    }
    wasOpen.current = open
  }, [open, docked])

  useEffect(() => {
    if (!open) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') closeSettings()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open])

  const controlledRegionId = docked && dockedPanelId ? dockedPanelId : settingsId

  return (
    <section aria-label="Resume design" className="inline-flex items-center">
      <button
        ref={toggleRef}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-controls={controlledRegionId}
        aria-describedby={`${settingsId}-summary`}
        aria-label={open ? 'Close design settings' : 'Change design settings'}
        onClick={() => setOpenState(!open, open)}
        className={`journey-btn-quiet no-underline inline-flex items-center gap-1.5 transition-[transform,color] duration-150 ease-out active:scale-[0.97] ${
          open ? 'bg-surface-subtle text-brand-700 dark:bg-zinc-800 dark:text-sky-300' : ''
        }`}
      >
        <Palette className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
        <span>Design:</span>
        <span id={`${settingsId}-summary`} className="font-normal normal-case text-slate-600 dark:text-slate-300">{summary}</span>
      </button>

      {!docked && (
        <div id={settingsId}>
          {open && (
            <div className="fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl justify-end pointer-events-none">
              <div
                role="dialog"
                aria-modal="false"
                aria-labelledby="resume-design-dialog-title"
                className="pointer-events-auto h-full w-full overflow-y-auto overscroll-contain border-l border-border-theme bg-surface p-4 sm:p-5 shadow-2xl animate-modal-in"
              >
                <ResumeDesignStudio
                  presentation={presentation}
                  stylePanelEnabled={stylePanelEnabled}
                  summary={summary}
                  onSelectLayout={onSelectLayout}
                  onChange={onChange}
                  pageCount={pageCount}
                  canUndo={canUndo}
                  onUndo={onUndo}
                  onClose={closeSettings}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

export function designSummary(presentation: ResumePresentation, stylePanelEnabled: boolean): string {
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
