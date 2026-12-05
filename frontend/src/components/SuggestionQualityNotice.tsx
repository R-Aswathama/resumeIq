import type { SuggestionQualitySummary } from '../types'

interface SuggestionQualityNoticeProps {
  quality?: SuggestionQualitySummary
  onReviewEvidence?: () => void
  className?: string
  actionClassName?: string
}

export default function SuggestionQualityNotice({
  quality,
  onReviewEvidence,
  className = '',
  actionClassName = 'font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-950 dark:text-sky-300 dark:hover:text-sky-200',
}: SuggestionQualityNoticeProps) {
  const unverified = quality?.status === 'unverified' || (quality?.unverified_count ?? 0) > 0
  const needsReview = (quality?.needs_review_count ?? 0) > 0
  if (!unverified && !needsReview) return null

  return (
    <div
      role="note"
      aria-label="Recommendation verification status"
      className={`recommendation-quality-notice rounded-2xl border border-amber-200/90 border-l-4 border-l-amber-500 bg-amber-50/70 p-4 text-sm text-slate-800 shadow-sm dark:border-slate-800 dark:border-l-amber-400 dark:bg-slate-900/95 dark:text-slate-200 ${className}`}
    >
      <p className="font-semibold text-amber-950 dark:text-amber-300">
        {unverified ? 'Recommendations are unverified' : 'Some recommendations need review'}
      </p>
      <p className="mt-1 text-slate-700 dark:text-slate-200">
        {unverified
          ? 'These recommendations have not been fully verified. They remain available, but check every claim against your resume and the job description before using them.'
          : 'Some recommendations did not pass all evidence checks. Review their supporting evidence and verify each claim before using them.'}
      </p>
      {onReviewEvidence && (
        <button type="button" onClick={onReviewEvidence} className={`mt-2 ${actionClassName}`}>
          Review quality checks
        </button>
      )}
    </div>
  )
}
