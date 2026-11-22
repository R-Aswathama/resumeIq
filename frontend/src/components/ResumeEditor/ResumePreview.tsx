import { useState, type ReactNode } from 'react'
import { FileText, LayoutTemplate, LoaderCircle, Minimize2, Scissors, Sparkles } from 'lucide-react'
import type { ResumePresentation, StructuredResume } from '../../types'
import type { CanvasAiHighlights } from './canvasAiHighlights'
import type { InteractiveCanvasActions } from './CanvasFloatingToolbar'
import { applyCompactFitPreset, isCompactFitApplied } from './resumeStyleState'
import InteractiveResumeCanvas from './InteractiveResumeCanvas'
import ResumeDesignRail, { type ResumeDesignRailProps } from './ResumeDesignRail'

export type ResumePreviewMode = 'interactive' | 'pdf'

interface ResumePreviewProps {
  url: string | null
  status: 'idle' | 'updating' | 'current' | 'error'
  pageCount: 1 | 2 | null
  warning: string | null
  error: string | null
  onRetry: () => void
  document?: StructuredResume | null
  presentation?: ResumePresentation | null
  initialMode?: ResumePreviewMode
  canvasActions?: InteractiveCanvasActions
  aiHighlights?: CanvasAiHighlights | null
  designRail?: ResumeDesignRailProps
  activeSectionId?: string | null
  onAiTrimOnePage?: () => void
  aiTrimLoading?: boolean
  trimBanner?: ReactNode
}

export default function ResumePreview({
  url,
  status,
  pageCount,
  warning,
  error,
  onRetry,
  document,
  presentation,
  initialMode = 'interactive',
  canvasActions,
  aiHighlights,
  designRail,
  activeSectionId = null,
  onAiTrimOnePage,
  aiTrimLoading = false,
  trimBanner = null,
}: ResumePreviewProps) {
  const hasInteractiveCanvas = Boolean(document)
  const [selectedMode, setSelectedMode] = useState<ResumePreviewMode>(initialMode)
  const [showAiHighlights, setShowAiHighlights] = useState(true)
  const activeMode: ResumePreviewMode = hasInteractiveCanvas ? selectedMode : 'pdf'
  const actionableAiCount = aiHighlights?.totalActionableCount ?? 0
  const effectivePresentation = designRail?.presentation ?? presentation ?? null
  const stylePanelEnabled = designRail?.stylePanelEnabled ?? true
  const compactFitApplied = isCompactFitApplied(effectivePresentation, stylePanelEnabled)
  const canApplyCompactLayout = Boolean(designRail) && !compactFitApplied
  const checkingFit = compactFitApplied && status === 'updating'

  function handleApplyCompactLayout() {
    if (!designRail) return
    if (designRail.stylePanelEnabled) {
      designRail.onChange(applyCompactFitPreset(designRail.presentation))
    } else if (designRail.presentation.template_id !== 'compact') {
      designRail.onSelectLayout('compact')
    }
  }

  const statusText = status === 'updating'
    ? 'Updating preview...'
    : status === 'current'
      ? 'Preview current'
      : status === 'error'
        ? url ? 'Preview out of date' : 'Preview unavailable'
        : url ? 'Preview out of date' : 'Waiting for preview'
  const showingEarlierPreview = activeMode === 'pdf' && Boolean(url) && status !== 'current'

  return (
    <section aria-label="Resume preview" className="card flex min-w-0 flex-col overflow-hidden h-full">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-1.5 shrink-0">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
            {activeMode === 'interactive' ? 'Live preview' : 'Exact PDF preview'}
          </h2>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
          <p
            className={`inline-flex items-center gap-1.5 text-xs font-medium truncate ${
              status === 'error'
                ? 'text-rose-700 dark:text-rose-400'
                : 'text-slate-500 dark:text-slate-400'
            }`}
            role="status"
            aria-label="PDF preview status"
            aria-live="polite"
            aria-atomic="true"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                status === 'error'
                  ? 'bg-rose-500'
                  : status === 'updating'
                    ? 'bg-brand-500 animate-pulse'
                    : status === 'current'
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
              }`}
            />
            <span className="truncate">{statusText}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {hasInteractiveCanvas && (
            <div
              role="group"
              aria-label="Preview mode"
              className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100/90 dark:bg-slate-800/90 p-0.5"
            >
              <button
                type="button"
                aria-pressed={activeMode === 'interactive'}
                onClick={() => setSelectedMode('interactive')}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                  activeMode === 'interactive'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <LayoutTemplate className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Interactive</span>
              </button>
              <button
                type="button"
                aria-pressed={activeMode === 'pdf'}
                onClick={() => setSelectedMode('pdf')}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                  activeMode === 'pdf'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-50 shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Exact PDF</span>
              </button>
            </div>
          )}
          {hasInteractiveCanvas && activeMode === 'interactive' && actionableAiCount > 0 && (
            <button
              type="button"
              aria-pressed={showAiHighlights}
              aria-label="Toggle AI highlights"
              title={showAiHighlights ? 'Hide inline AI suggestions on canvas' : 'Show inline AI suggestions on canvas'}
              onClick={() => setShowAiHighlights((current) => !current)}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                showAiHighlights
                  ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>AI tips ({actionableAiCount})</span>
            </button>
          )}
          {pageCount && (
            <div className="inline-flex items-center gap-1">
              <span
                title={
                  pageCount === 2 || warning === 'two_pages'
                    ? 'One page is preferred, but two pages are allowed.'
                    : undefined
                }
                className={`inline-flex h-7 items-center rounded-full border px-2.5 text-xs font-semibold ${pageCount === 2 ? 'border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950 text-amber-800 dark:text-amber-200' : 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'}`}
              >
                {pageCount} {pageCount === 1 ? 'page' : 'pages'}
              </span>
              {(pageCount === 2 || warning === 'two_pages') && (canApplyCompactLayout ? (
                <button
                  type="button"
                  onClick={handleApplyCompactLayout}
                  title="Switch to Condensed layout, 9.5pt text, tight spacing, and 0.40in margins to fit on 1 page"
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-amber-300 dark:border-amber-700 bg-amber-100/80 dark:bg-amber-950/70 px-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-200/80 dark:hover:bg-amber-900/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
                >
                  <Minimize2 className="h-3 w-3" aria-hidden="true" />
                  <span>Fit to 1 page</span>
                </button>
              ) : checkingFit ? (
                <button
                  type="button"
                  disabled
                  aria-busy="true"
                  title="Re-checking page count with compact layout"
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200 opacity-80"
                >
                  <LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>Checking fit...</span>
                </button>
              ) : onAiTrimOnePage ? (
                <button
                  type="button"
                  disabled={aiTrimLoading}
                  onClick={onAiTrimOnePage}
                  title="Compact layout is already applied. Trim filler words from long bullets while keeping all metrics"
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-amber-300 dark:border-amber-700 bg-amber-100/80 dark:bg-amber-950/70 px-2.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-200/80 dark:hover:bg-amber-900/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer disabled:opacity-50"
                >
                  {aiTrimLoading ? (
                    <LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Scissors className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{aiTrimLoading ? 'Trimming...' : 'AI trim bullets'}</span>
                </button>
              ) : null)}
            </div>
          )}
        </div>
      </div>
      {trimBanner}
      {showingEarlierPreview && (
        <p className="journey-copy border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-5 py-3 shrink-0" role="note">
          Showing the last successful preview. It may not include your latest edits.
        </p>
      )}
      {error && (
        <div className="border-b border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950 px-5 py-3 text-sm leading-6 text-rose-800 dark:text-rose-200 shrink-0" role="alert">
          <p>{error}</p>
          <button type="button" onClick={onRetry} className="journey-btn-secondary mt-2">Retry preview</button>
        </div>
      )}
      <div className="relative flex flex-1 min-h-0 flex-col sm:flex-row">
        {activeMode === 'interactive' && document ? (
          <div className="bg-slate-100 dark:bg-slate-950 px-3 pb-5 pt-8 sm:px-5 sm:pt-9 transition-colors flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain">
            <InteractiveResumeCanvas
              document={document}
              presentation={presentation}
              actions={canvasActions}
              aiHighlights={aiHighlights}
              showAiHighlights={showAiHighlights}
              pageCount={pageCount}
              activeSectionId={activeSectionId}
              onAiTrimOnePage={onAiTrimOnePage}
              aiTrimLoading={aiTrimLoading}
              compactFitApplied={compactFitApplied}
              checkingFit={checkingFit}
              onAutoFitOnePage={designRail ? handleApplyCompactLayout : undefined}
            />
          </div>
        ) : url ? (
          <div className="bg-slate-100 dark:bg-slate-950 p-3 sm:p-4 transition-colors flex-1 min-w-0 min-h-0 flex flex-col">
            <iframe
              title="Resume PDF preview"
              src={`${url}#toolbar=0&navpanes=0`}
              className="w-full flex-1 min-h-0 border border-slate-300 dark:border-slate-800 bg-white shadow-sm"
            />
          </div>
        ) : (
          <div className="journey-copy grid flex-1 min-w-0 min-h-[26rem] place-items-center bg-slate-50 dark:bg-slate-950 px-6 text-center">
            {status === 'error'
              ? 'The preview is unavailable. Your edits are still in the editor.'
              : status === 'idle'
                ? 'Enter your full name to generate a preview.'
                : 'Preparing your exact PDF preview...'}
          </div>
        )}
        {designRail && <ResumeDesignRail {...designRail} checkingFit={designRail.checkingFit ?? checkingFit} />}
      </div>
      {activeMode === 'interactive' ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 text-xs text-slate-500 dark:text-slate-400 shrink-0">
          <span>
            {canvasActions
              ? 'Click a section to adjust · Drag handle to reorder · Double-click any item to edit'
              : 'Instant layout preview · Download uses exact LaTeX PDF'}
          </span>
          {url && (
            <a href={url} target="_blank" rel="noreferrer" className="journey-btn-quiet !min-h-0 !py-1 !px-2 text-xs">
              {status === 'current' ? 'Open preview in a new tab' : 'Open last preview in a new tab'}
            </a>
          )}
        </div>
      ) : url ? (
        <div className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-center shrink-0">
          <a href={url} target="_blank" rel="noreferrer" className="journey-btn-quiet">
            {status === 'current' ? 'Open preview in a new tab' : 'Open last preview in a new tab'}
          </a>
        </div>
      ) : null}
    </section>
  )
}
