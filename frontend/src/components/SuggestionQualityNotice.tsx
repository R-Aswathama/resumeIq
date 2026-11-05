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
  actionClassName = 'font-semibold underline underline-offset-2 hover:text-amber-950 dark:hover:text-amber-100',
}: SuggestionQualityNoticeProps) {
  const unverified = quality?.status === 'unverified' || (quality?.unverified_count ?? 0) > 0
  const needsReview = (quality?.needs_review_count ?? 0) > 0
  if (!unverified && !needsReview) return null

  return (
    <div
      role="note"
      aria-label="Recommendation verification status"
      className={`rounded-2xl border border-amber-200/90 bg-amber-50/80 p-4 text-sm text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200 ${className}`}
    >
      <p className="font-semibold text-amber-950 dark:text-amber-100">
        {unverified ? 'Recommendations are unverified' : 'Some recommendations need review'}
      </p>
      <p className="mt-1 text-amber-800 dark:text-amber-200/90">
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
