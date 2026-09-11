import type { QualitySuggestion, RequirementEvidenceReport, SourcePassage, SuggestionEvidence } from '../types'
import { evidenceCopy } from './reportSuggestions'
import { Section } from './ui'

const SOURCE_LABELS: Record<SuggestionEvidence['source'], string> = {
  resume: 'Your resume',
  job_description: 'Job description',
  user_input: 'Your confirmed details',
  inference: 'Inference - not source evidence',
}

const MATCH_LABELS = {
  potential_support: 'Possible supporting evidence',
  needs_clarification: 'Experience needs clarification',
  not_found: 'Not found in reviewed text',
} as const

function passageEvidence(passage: SourcePassage): SuggestionEvidence {
  return { source: passage.source, locator: passage.locator, excerpt: passage.text, citation: passage }
}

export function SourceQuotation({ evidence }: { evidence: SuggestionEvidence }) {
  const { citation } = evidence
  return (
    <div className="min-w-0 border-l-2 border-brand-200 pl-3">
      <p className="text-sm font-semibold text-slate-800">{SOURCE_LABELS[evidence.source]}</p>
      <p className="journey-copy">{evidence.locator}</p>
      <blockquote className="journey-copy mt-1 whitespace-pre-wrap">
        {evidenceCopy(evidence.source, evidence.excerpt)}
      </blockquote>
      {citation && (
        <p className="mt-2 break-words text-xs leading-5 text-slate-600">
          Extracted text {citation.line_start === citation.line_end ? `line ${citation.line_start}` : `lines ${citation.line_start}-${citation.line_end}`}
          {' · '}Source version {citation.document_version.slice(0, 12)}
          {' · '}Characters {citation.start + 1}-{citation.end}
        </p>
      )}
    </div>
  )
}

export default function RecommendationEvidence({
  suggestion,
  mapping,
}: {
  suggestion: QualitySuggestion
  mapping?: RequirementEvidenceReport | null
}) {
  const requirements = mapping?.requirements.filter((item) => suggestion.requirement_ids?.includes(item.id)) ?? []
  return (
    <details className="mt-3 min-w-0 rounded-xl border border-slate-200 bg-white">
      <summary className="journey-disclosure cursor-pointer px-3 py-2">Why this suggestion?</summary>
      <div className="grid min-w-0 gap-4 border-t border-slate-200 p-4">
        {requirements.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-slate-800">Job requirements addressed</h4>
            <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-slate-600">
              {requirements.map((item) => <li key={item.id} className="[overflow-wrap:anywhere]">{item.topic} ({item.importance === 'unspecified' ? 'priority not stated' : item.importance})</li>)}
            </ul>
          </div>
        )}
        {suggestion.citation_status === 'needs_review' && (
          <p className="journey-copy text-amber-800">
            Some source references or supporting claims could not be confirmed. Review these passages before using the recommendation.
          </p>
        )}
        {requirements.some((item) => item.semantic_source_ids?.length) && (
          <p className="journey-copy text-amber-800">
            Semantic similarity helped find related passages. It does not confirm that they support the suggested claim.
          </p>
        )}
        {suggestion.evidence.length > 0
          ? suggestion.evidence.map((evidence, index) => <SourceQuotation key={`${evidence.source}-${index}`} evidence={evidence} />)
          : <p className="journey-copy">No supporting source passage is available. Treat this as an idea to verify.</p>}
        <p className="journey-copy">
          Resume passages show what you submitted, not independently verified experience.
          A job requirement is not evidence that you have that experience.
        </p>
        {mapping && (mapping.resume_truncated || mapping.job_description_truncated || mapping.requirements_truncated) && (
          <p className="journey-copy text-amber-800">Source coverage is limited. Some text or requirements were outside this review.</p>
        )}
        {!suggestion.citation_status && (
          <p className="journey-copy">This report has source excerpts but no versioned passage references.</p>
        )}
      </div>
    </details>
  )
}

export function RequirementEvidenceView({ mapping }: { mapping: RequirementEvidenceReport }) {
  const limited = mapping.resume_truncated || mapping.job_description_truncated || mapping.requirements_truncated
  const retrieval = mapping.hybrid_retrieval
  return (
    <Section title="Job requirements and your evidence" subtitle="Compare source passages before deciding what to change">
      <p className="journey-copy">
        {mapping.method === 'hybrid_rrf_v1'
          ? 'Matches combine exact terms, known skill aliases, and semantic similarity. Similarity finds possible evidence; it does not verify skills, qualifications, or experience.'
          : 'Matches use words and known skill aliases, not vector search. Related wording can help you find evidence, but does not establish the required depth of experience.'}
      </p>
      {retrieval?.status === 'unavailable' && (
        <p role="note" className="journey-copy mt-3 text-amber-800">
          Semantic matching was unavailable for this review. The report uses lexical evidence only.
        </p>
      )}
      {retrieval?.status === 'compared' && (
        <p role="note" className="journey-copy mt-3">
          Semantic matching ran in shadow mode for comparison. It did not change this report's evidence or recommendations.
        </p>
      )}
      {limited && <p role="note" className="journey-copy mt-3 text-amber-800">This map covers only part of the supplied text or requirements. Do not interpret missing matches as missing skills.</p>}
      <div className="mt-4 grid min-w-0 gap-3">
        {mapping.requirements.length === 0 && (
          <p className="journey-copy">No clear requirement passages were identified. Review the job description directly.</p>
        )}
        {mapping.requirements.map((item) => (
          <details key={item.id} className="min-w-0 rounded-xl border border-slate-200 bg-slate-50">
            <summary className="journey-disclosure cursor-pointer gap-3 px-4 py-3">
              <span className="min-w-0">
                <span className="block text-sm [overflow-wrap:anywhere]">{item.topic}</span>
                <span className="mt-1 block text-xs font-normal leading-5 text-slate-600">
                  {item.importance === 'unspecified' ? 'Priority not stated' : item.importance === 'required' ? 'Required' : 'Preferred'}
                  {' · '}{MATCH_LABELS[item.match_status]}
                </span>
              </span>
            </summary>
            <div className="grid min-w-0 gap-4 border-t border-slate-200 bg-white p-4">
              <SourceQuotation evidence={passageEvidence(item.requirement)} />
              {item.resume_evidence.map((passage) => <SourceQuotation key={passage.passage_id} evidence={passageEvidence(passage)} />)}
              <p className="journey-copy">
                {item.match_status === 'not_found'
                  ? 'No matching resume passage was located in the reviewed text. This does not mean you lack the skill; it may be omitted or not captured during extraction.'
                  : item.match_status === 'needs_clarification'
                    ? 'Related wording, a course, a plan, or a negative statement is not proof of hands-on experience. Check the facts, scope, and dates before rewriting it.'
                    : 'Check the scope, dates, and context of this candidate statement against the full requirement before claiming a match.'}
              </p>
            </div>
          </details>
        ))}
      </div>
    </Section>
  )
}
