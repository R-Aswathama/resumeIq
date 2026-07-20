import { useEffect, useState } from 'react'
import type { ResumeProposal, ResumeProposalDecision } from '../../types'
import { canApplyProposal } from './editorUtils'
import type { StructuredResume } from '../../types'

interface ProposalCardProps {
  document: StructuredResume
  proposal: ResumeProposal
  decision?: ResumeProposalDecision
  onApply: (text: string, evidenceNote: string | null, evidenceUrl: string | null, edited: boolean) => void
  onReject: () => void
}

export default function ProposalCard({ document, proposal, decision, onApply, onReject }: ProposalCardProps) {
  const [text, setText] = useState(proposal.proposed_text ?? '')
  const [evidenceNote, setEvidenceNote] = useState(decision?.evidence_note ?? '')
  const [evidenceUrl, setEvidenceUrl] = useState(decision?.evidence_url ?? '')
  const [showEdit, setShowEdit] = useState(decision?.state === 'edited')
  const needsEvidence = proposal.grounding === 'requires_evidence'
  const canApply = canApplyProposal(document, proposal)

  useEffect(() => {
    setEvidenceNote(decision?.evidence_note ?? '')
    setEvidenceUrl(decision?.evidence_url ?? '')
  }, [decision?.evidence_note, decision?.evidence_url])

  const applyDisabled = !canApply || !text.trim() || (needsEvidence && !evidenceNote.trim())

  return (
    <article className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`text-xs font-semibold ${needsEvidence ? 'text-amber-700' : 'text-emerald-700'}`}>
          {needsEvidence ? 'Needs your confirmation' : 'Supported by your resume'}
        </span>
        {decision && decision.state !== 'pending' && (
          <span className="text-xs font-medium capitalize text-slate-500">{decision.state}</span>
        )}
      </div>
      {proposal.original_text && (
        <p className="mt-3 text-xs text-slate-500">Current: {proposal.original_text}</p>
      )}
      <p className="mt-2 text-sm font-medium text-slate-900">{proposal.proposed_text}</p>
      <p className="mt-2 text-sm text-slate-600">{proposal.reason}</p>
      {proposal.source_reference && (
        <p className="mt-2 border-l-2 border-emerald-300 pl-3 text-xs text-slate-500">
          Resume evidence: {proposal.source_reference}
        </p>
      )}
      {proposal.job_reference && (
        <p className="mt-2 border-l-2 border-amber-300 pl-3 text-xs text-slate-500">
          Job requirement: {proposal.job_reference}
        </p>
      )}

      {showEdit && (
        <label className="mt-4 block">
          <span className="label">Edit before applying</span>
          <textarea className="input min-h-24 resize-y" value={text} onChange={(event) => setText(event.target.value)} />
        </label>
      )}
      {needsEvidence && (
        <div className="mt-4 grid gap-3">
          <label>
            <span className="label">Private evidence note</span>
            <textarea
              className="input min-h-20 resize-y"
              value={evidenceNote}
              onChange={(event) => setEvidenceNote(event.target.value)}
              placeholder="Describe where and how you used this skill or achieved this result."
            />
          </label>
          <label>
            <span className="label">Evidence URL (optional)</span>
            <input
              type="url"
              className="input"
              value={evidenceUrl}
              onChange={(event) => setEvidenceUrl(event.target.value)}
              placeholder="https://github.com/..."
            />
          </label>
        </div>
      )}
      {!canApply && (
        <p className="mt-3 text-xs text-amber-700">This suggestion needs to be entered manually in its section.</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={applyDisabled}
          onClick={() => onApply(text.trim(), evidenceNote.trim() || null, evidenceUrl.trim() || null, showEdit)}
          className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {showEdit ? 'Apply edited text' : 'Apply suggestion'}
        </button>
        <button
          type="button"
          onClick={() => setShowEdit((current) => !current)}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          {showEdit ? 'Use suggested text' : 'Edit'}
        </button>
        <button
          type="button"
          onClick={onReject}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Reject
        </button>
      </div>
    </article>
  )
}
