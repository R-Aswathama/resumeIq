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
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-resume-title"
        className="max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="review-resume-title" className="text-xl font-bold text-slate-900">Review my resume</h2>
            <p className="mt-1 text-sm text-slate-600">
              A quick, job-agnostic check of your resume&apos;s quality and structure. No job description needed.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-300 bg-slate-50 text-xl text-slate-600 hover:bg-slate-100"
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
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>

        {error && (
          <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800" role="alert">
            {error}
          </p>
        )}

        {review && (
          <div className="mt-6 border-t border-slate-200 pt-4">
            <p className="text-sm leading-6 text-slate-700">{review.summary}</p>

            {review.strengths.length > 0 && (
              <div className="mt-4">
                <h3 className="text-sm font-semibold text-slate-900">What&apos;s working</h3>
                <ul className="mt-2 grid gap-1 text-sm text-slate-700">
                  {review.strengths.map((strength, index) => (
                    <li key={index} className="flex gap-2">
                      <span aria-hidden="true" className="text-emerald-600">✓</span>
                      <span>{strength}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {review.placement_suggestions.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Structure suggestions</h3>
                <p className="mt-1 text-xs text-slate-500">Existing content that would be stronger in another section. Nothing moves automatically.</p>
                <div className="mt-2 grid gap-2">
                  {review.placement_suggestions.map((suggestion, index) => (
                    <PlacementSuggestionCard key={index} suggestion={suggestion} onReview={onEditSection} />
                  ))}
                </div>
              </div>
            )}

            {review.fixes.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Quality fixes</h3>
                <div className="mt-2 grid gap-2">
                  {review.fixes.map((fix, index) => {
                    const tab = targetTab(fix.section)
                    return (
                      <div key={index} className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                        <p className="font-medium text-amber-900">{fix.add}</p>
                        <p className="mt-1 text-amber-800">{fix.reason}</p>
                        {tab && (
                          <button
                            type="button"
                            onClick={() => onEditSection(tab)}
                            className="mt-2 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-amber-900 underline"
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
              <div className="mt-4 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Stronger bullets</h3>
                <div className="mt-2 grid gap-3">
                  {review.bullet_improvements.map((improvement, index) => (
                    <div key={index} className="text-sm">
                      <p className="text-slate-500 line-through decoration-rose-400">{improvement.original}</p>
                      <p className="mt-1 font-medium text-slate-900">{improvement.improved}</p>
                      {improvement.reason && <p className="mt-1 text-xs text-slate-500">{improvement.reason}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="mt-4 text-xs text-slate-500">Nothing is changed automatically — apply what you agree with.</p>
          </div>
        )}
      </div>
    </div>
  )
}
