import { useEffect } from 'react'
import type { ResumeReview } from '../../types'
import type { BuiltInEditorTab } from './types'
import { PlacementSuggestionCard, targetTab } from './PlacementSuggestionCard'

interface ResumeReviewModalProps {
  loading: boolean
  review: ResumeReview | null
  error: string | null
  onReview: () => void
  onEditSection: (section: BuiltInEditorTab) => void
  onClose: () => void
}

export default function ResumeReviewModal({
  loading,
  review,
  error,
  onReview,
  onEditSection,
  onClose,
}: ResumeReviewModalProps) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-resume-title"
        className="animate-modal-in max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto overscroll-contain rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="review-resume-title" className="text-xl font-bold text-slate-900 dark:text-white">Review my resume</h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              A quick, job-agnostic check of your resume&apos;s quality and structure, enriched with your Career Vault notes when available.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            ×
          </button>
        </div>

        <div className="mt-5 flex gap-3">
          <button type="button" className="btn-primary flex-1" onClick={onReview} disabled={loading}>
            {loading ? 'Reviewing...' : review ? 'Re-review' : 'Review my resume'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            Close
          </button>
        </div>

        {error && (
          <p className="mt-4 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-sm text-rose-800 dark:text-rose-300" role="alert">
            {error}
          </p>
        )}

        {review && (
          <div className="mt-6 border-t border-slate-200 dark:border-slate-800 pt-4">
            <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{review.summary}</p>

            {review.strengths.length > 0 && (
              <div className="mt-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">What&apos;s working</h3>
                <ul className="mt-2 grid gap-1 text-sm text-slate-700 dark:text-slate-300">
                  {review.strengths.map((strength, index) => (
                    <li key={index} className="flex gap-2">
                      <span aria-hidden="true" className="text-emerald-600 dark:text-emerald-400">✓</span>
                      <span>{strength}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {review.placement_suggestions.length > 0 && (
              <div className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Structure suggestions</h3>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Existing content that would be stronger in another section. Nothing moves automatically.</p>
                <div className="mt-2 grid gap-2">
                  {review.placement_suggestions.map((suggestion, index) => (
                    <PlacementSuggestionCard key={index} suggestion={suggestion} onReview={onEditSection} />
                  ))}
                </div>
              </div>
            )}

            {review.fixes.length > 0 && (
              <div className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Quality fixes</h3>
                <div className="mt-2 grid gap-2">
                  {review.fixes.map((fix, index) => {
                    const tab = targetTab(fix.section)
                    return (
                      <div key={index} className="rounded-lg border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-3 text-sm">
                        <p className="font-medium text-amber-900 dark:text-amber-200">{fix.add}</p>
                        <p className="mt-1 text-amber-800 dark:text-amber-300">{fix.reason}</p>
                        {tab && (
                          <button
                            type="button"
                            onClick={() => onEditSection(tab)}
                            className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-amber-900 dark:text-amber-300 underline"
                          >
                            Edit {fix.section}
                          </button>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            )}

            {review.bullet_improvements.length > 0 && (
              <div className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Stronger bullets</h3>
                <div className="mt-2 grid gap-3">
                  {review.bullet_improvements.map((improvement, index) => (
                    <div key={index} className="text-sm">
                      <p className="text-slate-500 dark:text-slate-400 line-through decoration-rose-400">{improvement.original}</p>
                      <p className="mt-1 font-medium text-slate-900 dark:text-white">{improvement.improved}</p>
                      {improvement.reason && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{improvement.reason}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">Nothing is changed automatically — apply what you agree with.</p>
          </div>
        )}
      </div>
    </div>
  )
}
