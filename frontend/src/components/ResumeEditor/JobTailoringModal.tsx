import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { AnalysisResult } from '../../types'
import type { BuiltInEditorTab } from './types'
import { AtsScoreBadge } from '../AtsScoreGuide'
import SuggestionQualityNotice from '../SuggestionQualityNotice'
import { PlacementSuggestionCard } from './PlacementSuggestionCard'
import type { JdUrlFallbackInfo } from '../../jobUrlFallback'
import JdUrlFallbackBanner from '../JdUrlFallbackBanner'

interface JobTailoringModalProps {
  loading: boolean
  guidance?: AnalysisResult | null
  error?: string | null
  urlFallback?: JdUrlFallbackInfo | null
  onClearUrlFallback?: () => void
  initialJdText?: string | null
  initialJdUrl?: string | null
  sectionSuggestions: Array<{ id: BuiltInEditorTab; label: string; count: number }>
  onAnalyze: (source: { jdText?: string; jdUrl?: string }) => void
  onEditSection: (section: BuiltInEditorTab) => void
  onClose: () => void
}

export default function JobTailoringModal({
  loading,
  guidance,
  error = null,
  urlFallback = null,
  onClearUrlFallback,
  initialJdText = null,
  initialJdUrl = null,
  sectionSuggestions,
  onAnalyze,
  onEditSection,
  onClose,
}: JobTailoringModalProps) {
  const hasInitialText = Boolean(initialJdText && initialJdText.trim().length > 0)
  const [mode, setMode] = useState<'url' | 'text'>(hasInitialText ? 'text' : 'url')
  const [jobUrl, setJobUrl] = useState(initialJdUrl?.trim() ?? '')
  const [jobText, setJobText] = useState(initialJdText?.trim() ?? '')
  const textAreaRef = useRef<HTMLTextAreaElement>(null)
  const ready = mode === 'url' ? jobUrl.trim().length > 5 : jobText.trim().length >= 30
  const placementSuggestions = guidance?.placement_suggestions ?? []

  useEffect(() => {
    if (urlFallback) {
      setMode('text')
      window.setTimeout(() => textAreaRef.current?.focus(), 0)
    }
  }, [urlFallback])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || loading) return
    onAnalyze(mode === 'url' ? { jdUrl: jobUrl.trim() } : { jdText: jobText.trim() })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div role="dialog" aria-modal="true" aria-labelledby="tailor-resume-title" className="animate-modal-in max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-border-theme bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="tailor-resume-title" className="text-xl font-bold text-content-primary">Tailor resume to a job</h2>
            <p className="mt-1 text-sm text-content-muted">
              Enter a job description to get AI suggestions tailored to this role, enriched with your Career Vault notes when available.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-border-theme-strong bg-surface-subtle text-xl text-content-secondary hover:bg-surface-hover"
          >
            ×
          </button>
        </div>

        <form className="mt-5 grid gap-4" onSubmit={submit}>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={mode === 'url' ? 'tailor-job-url' : 'tailor-job-text'}
                className="text-sm font-medium text-content-secondary"
              >
                Job description
              </label>
              <div className="inline-flex rounded-lg border border-border-theme bg-surface-subtle p-0.5 text-xs">
                <button
                  type="button"
                  aria-pressed={mode === 'url'}
                  onClick={() => {
                    setMode('url')
                    onClearUrlFallback?.()
                  }}
                  className={`min-h-11 rounded-md px-3 py-2 ${
                    mode === 'url'
                      ? 'bg-brand-600 text-white'
                      : 'text-content-secondary hover:text-content-primary'
                  }`}
                >
                  Job link
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'text'}
                  onClick={() => setMode('text')}
                  className={`min-h-11 rounded-md px-3 py-2 ${
                    mode === 'text'
                      ? 'bg-brand-600 text-white'
                      : 'text-content-secondary hover:text-content-primary'
                  }`}
                >
                  Paste text
                </button>
              </div>
            </div>
            {mode === 'text' && urlFallback && (
              <div className="mb-2.5">
                <JdUrlFallbackBanner
                  fallback={urlFallback}
                  compact
                  onPasteText={(pasted) => {
                    setJobText(pasted)
                    window.setTimeout(() => textAreaRef.current?.focus(), 0)
                  }}
                  onTryUrlAgain={() => {
                    setMode('url')
                    onClearUrlFallback?.()
                  }}
                />
              </div>
            )}
            {mode === 'url' ? (
              <input
                id="tailor-job-url"
                type="url"
                className="input"
                placeholder="https://careers.company.com/job/12345"
                value={jobUrl}
                onChange={(event) => setJobUrl(event.target.value)}
              />
            ) : (
              <textarea
                ref={textAreaRef}
                id="tailor-job-text"
                className="input min-h-32 resize-y"
                placeholder="Paste the full job description"
                value={jobText}
                onChange={(event) => setJobText(event.target.value)}
              />
            )}
          </div>

          {error && !urlFallback && (
            <p className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-sm text-rose-800 dark:text-rose-300" role="alert">
              {error}
            </p>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              className="btn-primary flex-1"
              disabled={!ready || loading}
            >
              {loading
                ? 'Analyzing job...'
                : guidance
                  ? 'Re-analyze'
                  : 'Analyze'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-outline px-4 py-2 font-medium"
            >
              Close
            </button>
          </div>
        </form>

        {guidance && (
          <div className="mt-6 border-t border-border-theme pt-4">
            <SuggestionQualityNotice quality={guidance.suggestion_quality} className="mb-4" />
            <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <div>
                <div className="text-xs font-medium text-content-muted">ATS alignment</div>
                <div className="mt-1 text-3xl font-bold text-content-primary">{guidance.ats_score}%</div>
                <div className="mt-2"><AtsScoreBadge score={guidance.ats_score} /></div>
                {guidance.potential_score != null && guidance.potential_score > guidance.ats_score && (
                  <div className="mt-2 inline-flex items-center rounded-full border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                    With Vault: {guidance.potential_score}% (+{guidance.potential_score - guidance.ats_score})
                  </div>
                )}
              </div>
              <div>
                {(guidance.target_role || guidance.target_company) && (
                  <>
                    <div className="text-xs font-medium text-brand-600 dark:text-brand-400">
                      {[guidance.target_role, guidance.target_company].filter(Boolean).join(' · ')}
                    </div>
                    <p className="mt-2 text-sm leading-5 text-content-secondary">{guidance.summary}</p>
                  </>
                )}
              </div>
            </div>
            {placementSuggestions.length > 0 && (
              <div className="mt-4 border-t border-border-theme pt-4">
                <h3 className="text-sm font-semibold text-content-primary">Structure suggestions</h3>
                <p className="mt-1 text-xs text-content-muted">Existing content that would be stronger in another section. Nothing moves automatically.</p>
                <div className="mt-2 grid gap-2">
                  {placementSuggestions.map((suggestion, index) => (
                    <PlacementSuggestionCard key={index} suggestion={suggestion} onReview={onEditSection} />
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 border-t border-border-theme pt-4">
              <h3 className="text-sm font-semibold text-content-primary">Updates by section</h3>
              {sectionSuggestions.length > 0 ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {sectionSuggestions.map((section) => (
                    <button
                      key={section.id}
                      type="button"
                      aria-label={`Review ${section.label} suggestions`}
                      onClick={() => onEditSection(section.id)}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-sm font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50"
                    >
                      <span>{section.label}</span>
                      <span className="rounded-full bg-surface text-content-primary px-2 py-0.5 text-xs">{section.count}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm leading-5 text-content-muted">No section-specific changes were identified for this draft.</p>
              )}
            </div>
            <p className="mt-3 text-xs text-content-muted">
              Directional estimate only; employer systems differ. Check each section for tailored suggestions and verify every proposal before applying.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
