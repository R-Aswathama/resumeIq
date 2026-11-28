import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { AnalysisResult, EvaluatedSuggestion } from '../types'
import RecommendationEvidence, { SourceQuotation } from './RecommendationEvidence'
import type { ReportChange, ReportEdit } from './reportSuggestions'

type Props = {
  changes: ReportChange[]
  result: AnalysisResult
  onReview: () => void
  editorPath: string
  canEdit: boolean
  applied: Set<string>
  busy: boolean
  dismissed: Set<string>
  onDismiss: (key: string, dismiss: boolean) => void
  onInspect: (evaluation: EvaluatedSuggestion) => void
  onEdit: (edit: ReportEdit) => void
}

export default function OwnerReportChanges({ changes, result, onReview, editorPath, canEdit, applied, busy, dismissed, onDismiss, onInspect, onEdit }: Props) {
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? changes : changes.slice(0, 3)
  return (
    <section aria-labelledby="owner-changes-title" className="min-w-0 rounded-xl border border-slate-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <h2 id="owner-changes-title" className="px-5 pb-2 pt-5 text-lg font-semibold">Suggested resume changes</h2>
      {changes.length > 0 && !changes[0].support && (
        <p className="px-5 pb-3 text-sm text-slate-600 dark:text-zinc-300">These suggestions need manual review. Check each change against your experience.</p>
      )}
      {changes.length === 0 && <p className="px-5 pb-5 text-sm text-slate-600 dark:text-zinc-300">No changes to review. Open Fit &amp; gaps to compare your resume with the job requirements.</p>}
      <ol className="divide-y divide-slate-200 dark:divide-zinc-800">
        {visible.map(({ key, text, edit, evaluation, support, requiredGap }) => (
          <li key={key} className="min-w-0 px-5 py-3 [overflow-wrap:anywhere]">
            {dismissed.has(key) ? (
              <div className="flex items-center justify-between gap-3 text-sm">
                <span>Dismissed · {text}</span>
                <button type="button" className="min-h-11 font-semibold underline" onClick={() => onDismiss(key, false)}>Undo</button>
              </div>
            ) : (
              <details onToggle={event => { if (event.currentTarget.open) onReview() }}>
                <summary className="min-h-11 cursor-pointer py-1 font-semibold text-slate-900 dark:text-white">
                  {text}
                  <span className="mt-1 block text-xs font-normal text-slate-600 dark:text-zinc-400">
                    {applied.has(key) ? 'Accepted into Resume Builder' : requiredGap ? 'Required qualification · ' : ''}
                    {!applied.has(key) && (support && (!evaluation || evaluation.verification_status === 'verified')
                      ? edit?.sourceLabel || 'Source evidence available' : 'Review before using')}
                  </span>
                </summary>
                <div className="grid gap-3 py-3 text-sm">
                  {edit && <div className="grid gap-3 rounded-lg bg-slate-50 p-3 sm:grid-cols-2 dark:bg-zinc-800/60">
                    <div><p className="mb-1 font-semibold">Before</p>{edit.kind === 'bullet' ? <del>{edit.before}</del> : <p>{edit.before}</p>}</div>
                    <div><p className="mb-1 font-semibold">After</p><p>{edit.after}</p></div>
                  </div>}
                  {(evaluation?.suggestion.reason || edit?.reason) && <p>{evaluation?.suggestion.reason || edit?.reason}</p>}
                  {evaluation && <RecommendationEvidence suggestion={evaluation.suggestion} mapping={result.requirement_evidence} />}
                  {edit?.vaultExcerpt && <SourceQuotation evidence={{ source: 'user_input', locator: edit.sourceLabel, excerpt: edit.vaultExcerpt }} />}
                  {!evaluation && edit?.jobEvidence && <SourceQuotation evidence={edit.jobEvidence} />}
                  <div className="flex flex-wrap items-center gap-4">
                    {!edit && evaluation && <button type="button" className="min-h-11 font-semibold underline" onClick={() => onInspect(evaluation)}>
                      {evaluation.suggestion.category === 'missing_skill' ? 'Review skill gap' : 'Review recommendation'}
                    </button>}
                    {edit && canEdit && <>
                      {!applied.has(key) && (!evaluation || (evaluation.evaluation.passed && evaluation.verification_status === 'verified' && support > 0)) && (
                        <button type="button" className="btn-primary min-h-11" disabled={busy} onClick={edit.onAccept}>{edit.isApplying ? 'Applying…' : 'Accept into resume'}</button>
                      )}
                      <Link className="min-h-11 content-center font-semibold underline" to={editorPath} onClick={() => onEdit(edit)}>Review in editor</Link>
                    </>}
                    {!applied.has(key) && <button type="button" className="min-h-11 underline" onClick={() => onDismiss(key, true)}>Dismiss</button>}
                  </div>
                </div>
              </details>
            )}
          </li>
        ))}
      </ol>
      {changes.length > 3 && <button type="button" onClick={() => setShowAll(!showAll)} aria-expanded={showAll}
        className="mx-5 mb-3 min-h-11 text-sm font-semibold text-brand-700 underline dark:text-brand-300">
        {showAll ? 'Show first three' : `Show all ${changes.length} changes`}
      </button>}
    </section>
  )
}
