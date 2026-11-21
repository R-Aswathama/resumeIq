import { Check, CheckCircle2, ChevronDown, ChevronUp, Minimize2, Sparkles, Undo2, X } from 'lucide-react'
import { useState } from 'react'
import type { ResumePresentation } from '../../types'
import ResumeStylePanel from './ResumeStylePanel'
import ResumeTemplateGallery from './ResumeTemplateGallery'
import { RESUME_DESIGN_PRESETS, RESUME_STYLE_RECIPES } from './resumeDesignPresets'
import {
  applyCompactFitPreset,
  presentationsMatch,
  resolveEffectiveResumeStyle,
  selectedResumeStyle,
} from './resumeStyleState'

const DENSITY_LABELS = {
  compact: 'Tight',
  balanced: 'Balanced',
  spacious: 'Open',
} as const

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
  const [showSamples, setShowSamples] = useState(false)
  const effective = resolveEffectiveResumeStyle(presentation)
  const layoutName = RESUME_DESIGN_PRESETS[presentation.template_id].name
  const isCompactFitApplied =
    presentation.template_id === 'compact'
    && selectedResumeStyle(presentation, 'density') === 'compact'
    && selectedResumeStyle(presentation, 'margin') === 'narrow'
  const showPageOverflow = pageCount != null && pageCount > 1

  // Relative space gauge (0-100) showing how airy vs compact current typography & spacing are.
  const densityScore = effective.density === 'compact' ? 0 : effective.density === 'balanced' ? 14 : 28
  const marginScore = effective.margin === 'narrow' ? 0 : 12
  const sizeScore = Math.round((effective.fontSizePt - 8.5) * 9)
  const estimatedSpacePct = Math.min(100, Math.max(24, 30 + sizeScore + densityScore + marginScore))

  function handleAutoFit() {
    if (stylePanelEnabled) {
      onChange(applyCompactFitPreset(presentation))
    } else if (presentation.template_id !== 'compact') {
      onSelectLayout('compact')
    }
  }

  return (
    <div id={id} className="grid min-w-0 gap-3">
      {/* Slim Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border-theme pb-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={headingId} className="text-base font-bold text-content-primary">
              Design studio
            </h2>
            {pageCount === 1 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
                <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                Fits on 1 page
              </span>
            )}
            {showPageOverflow && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                {pageCount} pages
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-content-muted">
            {summary || layoutName} · <span className="journey-copy">Changes update the preview. Save to account to keep them.</span>
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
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
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.93]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Flat Top Rows: Layout Preset + Quick Recipes */}
      <div className="divide-y divide-border-theme">
        {/* Compact Layout Row */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-2.5">
          <span className="w-16 shrink-0 text-xs font-medium text-content-muted">Layout</span>
          <div className="flex flex-1 min-w-0 flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Layout preset"
              className="inline-flex items-center rounded-lg border border-border-theme bg-surface-subtle p-0.5"
            >
              {Object.values(RESUME_DESIGN_PRESETS).map((option) => {
                const active = option.id === presentation.template_id
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-label={`${option.name} layout preset`}
                    aria-pressed={active}
                    title={option.description}
                    onClick={() => onSelectLayout(option.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                      active
                        ? 'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-zinc-950'
                        : 'text-content-muted hover:text-content-primary'
                    }`}
                  >
                    {option.name}
                  </button>
                )
              })}
            </div>
            <button
              type="button"
              aria-expanded={showSamples}
              onClick={() => setShowSamples((current) => !current)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-content-muted hover:bg-surface-hover hover:text-content-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <span>Samples</span>
              {showSamples ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {showSamples && (
            <div className="mt-2.5 w-full border-t border-border-theme pt-3">
              <ResumeTemplateGallery
                embedded
                selected={presentation.template_id}
                onSelect={onSelectLayout}
              />
            </div>
          )}
        </div>

        {/* Compact 1-Line Quick Recipes Row */}
        {stylePanelEnabled && (
          <div role="group" aria-label="Quick recipes" className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
            <span className="inline-flex w-16 shrink-0 items-center gap-1 text-xs font-medium text-content-muted">
              <Sparkles className="h-3 w-3 text-brand-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
              Recipes
            </span>
            <div className="flex flex-1 min-w-0 flex-wrap items-center gap-1.5">
              {RESUME_STYLE_RECIPES.map((recipe) => {
                const active = presentationsMatch(presentation, recipe.presentation)
                return (
                  <button
                    key={recipe.id}
                    type="button"
                    aria-label={`${recipe.name} recipe`}
                    aria-pressed={active}
                    title={recipe.subtitle}
                    onClick={() => onChange(recipe.presentation)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-border-theme bg-surface text-content-secondary hover:border-slate-400 hover:text-content-primary dark:hover:border-zinc-500'
                    }`}
                  >
                    <span>{recipe.name}</span>
                    {active && <Check className="h-3 w-3 shrink-0" aria-hidden="true" />}
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Flat Styling Inspector */}
      {stylePanelEnabled && (
        <div className="border-t border-border-theme pt-2.5">
          <ResumeStylePanel
            embedded
            presentation={presentation}
            onChange={onChange}
          />
        </div>
      )}

      {/* Compact Space & 1-Page Fit Meter */}
      <div
        role="region"
        aria-label="Page fit assistant"
        className="border-t border-border-theme pt-2.5 space-y-1.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0">
            {showPageOverflow ? (
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                Your resume spans {pageCount} pages.
              </span>
            ) : pageCount === 1 ? (
              <span className="font-medium text-emerald-700 dark:text-emerald-300">
                Page 1 fit looks clean
              </span>
            ) : (
              <span className="text-content-muted">
                Space budget
              </span>
            )}
            <span className="ml-2 text-[11px] tabular-nums text-content-muted">
              {effective.fontSizePt}pt · {DENSITY_LABELS[effective.density]} · {effective.margin === 'narrow' ? '0.48"' : '0.65"'}
            </span>
          </div>

          {showPageOverflow && (
            <button
              type="button"
              disabled={stylePanelEnabled ? isCompactFitApplied : presentation.template_id === 'compact'}
              onClick={handleAutoFit}
              className="journey-btn-secondary !min-h-7 !py-0.5 !px-2.5 text-xs inline-flex items-center gap-1.5 shrink-0"
            >
              <Minimize2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              {(stylePanelEnabled ? isCompactFitApplied : presentation.template_id === 'compact')
                ? 'Compact fit applied'
                : 'Fit to 1 page'}
            </button>
          )}
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
          <div
            className={`h-full rounded-full transition-all duration-200 motion-reduce:transition-none ${
              showPageOverflow
                ? 'bg-amber-500'
                : pageCount === 1
                  ? 'bg-emerald-500'
                  : 'bg-slate-900 dark:bg-zinc-200'
            }`}
            style={{ width: `${showPageOverflow ? 100 : estimatedSpacePct}%` }}
          />
        </div>
      </div>

      {/* Slim Footer */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-theme pt-2.5">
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
