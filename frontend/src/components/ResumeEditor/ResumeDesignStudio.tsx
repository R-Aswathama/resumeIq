import { Check, CheckCircle2, Minimize2, Sparkles, Undo2, X } from 'lucide-react'
import type { ResumePresentation } from '../../types'
import ResumeStylePanel from './ResumeStylePanel'
import ResumeTemplateGallery from './ResumeTemplateGallery'
import { RESUME_DESIGN_PRESETS, RESUME_STYLE_RECIPES } from './resumeDesignPresets'
import { applyCompactFitPreset, presentationsMatch, selectedResumeStyle } from './resumeStyleState'

export default function ResumeDesignStudio({
  id,
  headingId = 'resume-design-dialog-title',
  presentation,
  stylePanelEnabled,
  summary,
  onSelectLayout,
  onChange,
  pageCount = null,
  canUndo = false,
  onUndo,
  onClose,
  closeLabel = 'Close',
}: {
  id?: string
  headingId?: string
  presentation: ResumePresentation
  stylePanelEnabled: boolean
  summary: string
  onSelectLayout: (templateId: ResumePresentation['template_id']) => void
  onChange: (presentation: ResumePresentation) => void
  pageCount?: number | null
  canUndo?: boolean
  onUndo?: () => void
  onClose?: () => void
  closeLabel?: string
}) {
  const layoutName = RESUME_DESIGN_PRESETS[presentation.template_id].name
  const isCompactFitApplied =
    presentation.template_id === 'compact'
    && selectedResumeStyle(presentation, 'density') === 'compact'
    && selectedResumeStyle(presentation, 'margin') === 'narrow'
  const showPageFitBanner = pageCount != null && pageCount > 1

  function handleAutoFit() {
    if (stylePanelEnabled) {
      onChange(applyCompactFitPreset(presentation))
    } else if (presentation.template_id !== 'compact') {
      onSelectLayout('compact')
    }
  }

  return (
    <div id={id} className="grid min-w-0 gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border-theme pb-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className="text-base sm:text-lg font-bold text-content-primary">
              Resume design & templates
            </h2>
            {pageCount === 1 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                Fits on 1 page
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-content-muted">
            {summary || layoutName} · <span className="journey-copy">Changes update the preview. Save to account to keep them.</span>
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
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
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close dialog"
              title="Close design studio"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.93]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {showPageFitBanner && (
        <div
          role="region"
          aria-label="Page fit assistant"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs dark:border-amber-500/30 dark:bg-amber-500/10"
        >
          <div className="min-w-0">
            <span className="font-semibold text-amber-900 dark:text-amber-200">
              Your resume spans {pageCount} pages.
            </span>{' '}
            <span className="text-amber-800 dark:text-amber-300">
              Switch to a tighter layout and margins to pull extra lines onto page 1.
            </span>
          </div>
          <button
            type="button"
            disabled={stylePanelEnabled ? isCompactFitApplied : presentation.template_id === 'compact'}
            onClick={handleAutoFit}
            className="journey-btn-secondary !min-h-8 !py-1 !px-3 text-xs inline-flex items-center gap-1.5 shrink-0"
          >
            <Minimize2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {(stylePanelEnabled ? isCompactFitApplied : presentation.template_id === 'compact')
              ? 'Compact fit applied'
              : 'Fit to 1 page'}
          </button>
        </div>
      )}

      {stylePanelEnabled && (
        <div role="group" aria-label="Quick recipes" className="min-w-0">
          <div className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold text-content-primary">
            <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-sky-400" aria-hidden="true" />
            <span>Quick recipes</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {RESUME_STYLE_RECIPES.map((recipe) => {
              const active = presentationsMatch(presentation, recipe.presentation)
              return (
                <button
                  key={recipe.id}
                  type="button"
                  aria-label={`${recipe.name} recipe`}
                  aria-pressed={active}
                  onClick={() => onChange(recipe.presentation)}
                  className={`rounded-xl border px-3 py-2 text-left transition-[border-color,background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 active:scale-[0.98] motion-reduce:transition-none ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white shadow-xs dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-border-theme bg-surface text-content-primary hover:border-slate-400 hover:bg-surface-subtle dark:hover:border-zinc-500'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                    <span className="truncate">{recipe.name}</span>
                    {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                  </div>
                  <div className={`mt-0.5 truncate text-[11px] ${active ? 'opacity-80' : 'text-content-muted'}`}>
                    {recipe.subtitle}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      <ResumeTemplateGallery
        embedded
        selected={presentation.template_id}
        onSelect={onSelectLayout}
      />

      {stylePanelEnabled && (
        <div className="border-t border-border-theme pt-4">
          <ResumeStylePanel
            embedded
            presentation={presentation}
            onChange={onChange}
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-theme pt-3">
        <p className="journey-copy text-xs">Closing this panel does not save or discard changes.</p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="journey-btn-secondary !min-h-8 !py-1 !px-3 text-xs"
          >
            {closeLabel}
          </button>
        )}
      </div>
    </div>
  )
}
