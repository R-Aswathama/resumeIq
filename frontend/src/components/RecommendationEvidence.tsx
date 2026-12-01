import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { QualitySuggestion, RequirementEvidenceReport, SourcePassage, SuggestionEvidence } from '../types'
import { evidenceCopy, isBogusJobExcerpt, isSourceExcerpt } from './reportSuggestions'
import { Section } from './ui'

const SOURCE_LABELS: Record<SuggestionEvidence['source'], string> = {
  resume: 'Your resume',
  job_description: 'Job description',
  user_input: 'Your confirmed details',
  inference: 'Inference - not source evidence',
}

const MATCH_CONFIG = {
  not_found: {
    label: 'Not found in reviewed text',
    filterLabel: 'No match found',
    badgeTone: 'border-rose-300/80 bg-rose-50 text-rose-800 dark:border-rose-800/80 dark:bg-rose-950/60 dark:text-rose-300',
    cardBorder: 'border-l-4 border-l-rose-500 border-slate-200 dark:border-slate-800 bg-rose-50/20 dark:bg-rose-950/10',
    icon: '✕',
  },
  needs_clarification: {
    label: 'Experience needs clarification',
    filterLabel: 'Needs clarification',
    badgeTone: 'border-amber-300/80 bg-amber-50 text-amber-800 dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300',
    cardBorder: 'border-l-4 border-l-amber-500 border-slate-200 dark:border-slate-800 bg-amber-50/20 dark:bg-amber-950/10',
    icon: '⚠',
  },
  potential_support: {
    label: 'Possible supporting evidence',
    filterLabel: 'Supported in resume',
    badgeTone: 'border-emerald-300/80 bg-emerald-50 text-emerald-800 dark:border-emerald-800/80 dark:bg-emerald-950/60 dark:text-emerald-300',
    cardBorder: 'border-l-4 border-l-emerald-500 border-slate-200 dark:border-slate-800 bg-emerald-50/20 dark:bg-emerald-950/10',
    icon: '✓',
  },
} as const

const MATCH_LABELS = {
  potential_support: MATCH_CONFIG.potential_support.label,
  needs_clarification: MATCH_CONFIG.needs_clarification.label,
  not_found: MATCH_CONFIG.not_found.label,
} as const

export function passageEvidence(passage: SourcePassage): SuggestionEvidence {
  return { source: passage.source, locator: passage.locator, excerpt: passage.text, citation: passage }
}

export function SourceQuotation({ evidence }: { evidence: SuggestionEvidence }) {
  const { citation } = evidence
  const sourceLabel = SOURCE_LABELS[evidence.source] || evidence.source
  const cleanLocator = evidence.locator
    ? evidence.locator.replace(/^(?:Job description|Resume)\s*\/\s*/i, '').trim()
    : ''
  const isDuplicateLocator =
    !cleanLocator ||
    cleanLocator.toLowerCase() === sourceLabel.toLowerCase() ||
    cleanLocator.toLowerCase() === 'job description' ||
    cleanLocator.toLowerCase() === 'resume'

  const copy = evidenceCopy(evidence.source, evidence.excerpt)
  const Text = isSourceExcerpt(evidence.source, evidence.excerpt) ? 'blockquote' : 'p'

  return (
    <div className="min-w-0 border-l-2 border-brand-200 dark:border-brand-800 pl-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{sourceLabel}</p>
        {!isDuplicateLocator && (
          <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-slate-400">
            {cleanLocator}
          </span>
        )}
      </div>
      <Text className="journey-copy mt-1.5 whitespace-pre-wrap">{copy}</Text>
      {citation && (
        <p className="mt-2 break-words text-xs leading-5 text-slate-600 dark:text-slate-400">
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
  const requirements = mapping?.requirements.filter((item) => isMeaningfulRequirement(item) && suggestion.requirement_ids?.includes(item.id)) ?? []
  const validEvidence = suggestion.evidence.filter((e) => !isBogusJobExcerpt(e.source, e.excerpt))
  return (
    <details className="group mt-3 min-w-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
      <summary className="journey-disclosure cursor-pointer list-none justify-between px-3 py-2 [&::-webkit-details-marker]:hidden">
        <span className="text-sm font-medium">Why this suggestion?</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="grid min-w-0 gap-4 border-t border-slate-200 dark:border-slate-800 p-4">
        {requirements.length > 0 && (
          <div>
            <h4 className="text-sm font-semibold text-slate-800 dark:text-slate-200">Job requirements addressed</h4>
            <ul className="mt-1 list-inside list-disc space-y-1 text-sm text-slate-600 dark:text-slate-400">
              {requirements.map((item) => <li key={item.id} className="[overflow-wrap:anywhere]">{item.topic} ({item.importance === 'unspecified' ? 'priority not stated' : item.importance})</li>)}
            </ul>
          </div>
        )}
        {suggestion.citation_status === 'needs_review' && (
          <p className="journey-copy text-amber-800 dark:text-amber-300">
            Some source references or supporting claims could not be confirmed. Review these passages before using the recommendation.
          </p>
        )}
        {validEvidence.length > 0
          ? validEvidence.map((evidence, index) => <SourceQuotation key={`${evidence.source}-${index}`} evidence={evidence} />)
          : <p className="journey-copy">No supporting source passage is available. Treat this as an idea to verify.</p>}
        <p className="journey-copy">
          Resume passages show what you submitted, not independently verified experience.
          A job requirement is not evidence that you have that experience.
        </p>
        {mapping && (mapping.resume_truncated || mapping.job_description_truncated || mapping.requirements_truncated) && (
          <p className="journey-copy text-amber-800 dark:text-amber-300">Source coverage is limited. Some text or requirements were outside this review.</p>
        )}
        {!suggestion.citation_status && (
          <p className="journey-copy">This report has source excerpts but no versioned passage references.</p>
        )}
      </div>
    </details>
  )
}

function isMeaningfulRequirement(
  item: RequirementEvidenceReport['requirements'][number],
): boolean {
  if (
    item.requirement.locator === 'Job description' &&
    item.importance === 'unspecified' &&
    item.topic.trim() === item.requirement.text.trim()
  ) {
    return false
  }
  return Boolean(item.topic.trim())
}

function deduplicateRequirements(
  requirements: RequirementEvidenceReport['requirements'],
): RequirementEvidenceReport['requirements'] {
  const map = new Map<string, RequirementEvidenceReport['requirements'][number]>()

  for (const item of requirements) {
    // One topic can occur in separate requirements with different scopes.
    const key = JSON.stringify([item.topic, item.requirement.text].map((value) => value.trim().toLowerCase().replace(/\s+/g, ' ')))
    const existing = map.get(key)
    if (!existing) {
      map.set(key, item)
      continue
    }

    const importanceRank: Record<string, number> = { required: 3, preferred: 2, unspecified: 1 }
    const bestImportance =
      (importanceRank[item.importance] ?? 0) > (importanceRank[existing.importance] ?? 0)
        ? item.importance
        : existing.importance

    const statusRank: Record<string, number> = { potential_support: 3, needs_clarification: 2, not_found: 1 }
    const bestStatus =
      (statusRank[item.match_status] ?? 0) > (statusRank[existing.match_status] ?? 0)
        ? item.match_status
        : existing.match_status

    const existingPassageIds = new Set(existing.resume_evidence.map((p) => p.passage_id))
    const mergedEvidence = [...existing.resume_evidence]
    for (const passage of item.resume_evidence) {
      if (!existingPassageIds.has(passage.passage_id)) {
        existingPassageIds.add(passage.passage_id)
        mergedEvidence.push(passage)
      }
    }

    map.set(key, {
      ...existing,
      importance: bestImportance,
      match_status: bestStatus,
      resume_evidence: mergedEvidence,
    })
  }

  return Array.from(map.values())
}

export function reviewedRequirements(mapping?: RequirementEvidenceReport | null) {
  if (!Array.isArray(mapping?.requirements)) return []
  return deduplicateRequirements(mapping.requirements.filter((item) => {
    const passage = item.requirement
    return passage?.source === 'job_description' && passage.passage_id && passage.document_version &&
      passage.document_version === mapping.job_description_version && isSourceExcerpt(passage.source, passage.text) &&
      Object.prototype.hasOwnProperty.call(MATCH_CONFIG, item.match_status) && isMeaningfulRequirement(item)
  }))
}

// Filter before merging equivalent requirements so private gaps cannot contribute a quotation.
export function sharedRequirements(mapping?: RequirementEvidenceReport | null) {
  if (!mapping?.resume_version || !Array.isArray(mapping.requirements)) return []
  return reviewedRequirements({
    ...mapping,
    requirements: mapping.requirements
      .filter(item => item.match_status === 'potential_support')
      .map(item => ({
        ...item,
        resume_evidence: item.resume_evidence.filter(p => p.source === 'resume' && p.passage_id &&
          p.document_version === mapping.resume_version && isSourceExcerpt(p.source, p.text)),
      }))
      .filter(item => item.resume_evidence.length > 0),
  })
}

export function RequirementEvidenceView({
  mapping,
  onlySupported = false,
}: {
  mapping: RequirementEvidenceReport
  onlySupported?: boolean
}) {
  const [filter, setFilter] = useState<'all' | 'not_found' | 'potential_support' | 'needs_clarification'>('all')

  const validRequirements = onlySupported ? sharedRequirements(mapping) : reviewedRequirements(mapping)
  const baseRequirements = validRequirements

  if (onlySupported && baseRequirements.length === 0) {
    return null
  }

  const notFoundCount = validRequirements.filter((r) => r.match_status === 'not_found').length
  const supportedCount = validRequirements.filter((r) => r.match_status === 'potential_support').length
  const clarificationCount = validRequirements.filter((r) => r.match_status === 'needs_clarification').length

  const filteredRequirements = filter === 'all'
    ? baseRequirements
    : baseRequirements.filter((item) => item.match_status === filter)

  const limited = mapping.resume_truncated || mapping.job_description_truncated || mapping.requirements_truncated
  return (
    <Section
      title={onlySupported ? 'Matched requirement evidence' : 'Job requirements and your evidence'}
      subtitle={onlySupported ? 'Matching experience from your resume aligned with job requirements' : 'Compare source passages before deciding what to change'}
    >
      <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
        Matches use words and known skill aliases, not vector search. Related wording can help you find evidence,
        but does not establish the required depth of experience.
      </p>
      {limited && <p role="note" className="mt-2.5 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs leading-5 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-300">This map covers only part of the supplied text or requirements. Do not interpret missing matches as missing skills.</p>}

      {!onlySupported && validRequirements.length > 1 && (
        <div className="mt-4 flex flex-wrap items-center gap-2" role="group" aria-label="Filter requirements by match status">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1">
            Filter:
          </span>
          <button
            type="button"
            aria-pressed={filter === 'all'}
            onClick={() => setFilter('all')}
            className={`rounded-lg border px-3 py-1 text-xs font-semibold transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-out active:scale-[0.96] ${
              filter === 'all'
                ? 'border-brand-500 bg-brand-600 text-white shadow-sm'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/60'
            }`}
          >
            All ({validRequirements.length})
          </button>
          {notFoundCount > 0 && (
            <button
              type="button"
              aria-pressed={filter === 'not_found'}
              onClick={() => setFilter('not_found')}
              className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-semibold transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-out active:scale-[0.96] ${
                filter === 'not_found'
                  ? 'border-rose-500 bg-rose-600 text-white shadow-sm'
                  : 'border-rose-200 bg-rose-50/70 text-rose-800 hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-950/70'
              }`}
            >
              <span>✕ No match found ({notFoundCount})</span>
            </button>
          )}
          {supportedCount > 0 && (
            <button
              type="button"
              aria-pressed={filter === 'potential_support'}
              onClick={() => setFilter('potential_support')}
              className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-semibold transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-out active:scale-[0.96] ${
                filter === 'potential_support'
                  ? 'border-emerald-500 bg-emerald-600 text-white shadow-sm'
                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-950/70'
              }`}
            >
              <span>✓ Supported ({supportedCount})</span>
            </button>
          )}
          {clarificationCount > 0 && (
            <button
              type="button"
              aria-pressed={filter === 'needs_clarification'}
              onClick={() => setFilter('needs_clarification')}
              className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-semibold transition-[transform,background-color,border-color,color,box-shadow] duration-150 ease-out active:scale-[0.96] ${
                filter === 'needs_clarification'
                  ? 'border-amber-500 bg-amber-600 text-white shadow-sm'
                  : 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70'
              }`}
            >
              <span>⚠ Needs clarification ({clarificationCount})</span>
            </button>
          )}
        </div>
      )}

      <div className="mt-4 grid min-w-0 gap-3">
        {filteredRequirements.length === 0 ? (
          <p className="journey-copy">
            {baseRequirements.length === 0
              ? 'No clear requirement passages were identified. Review the job description directly.'
              : 'No requirements matching the selected filter.'}
          </p>
        ) : (
          filteredRequirements.map((item) => {
            const importanceLabel =
              item.importance === 'required'
                ? 'Required'
                : item.importance === 'preferred'
                  ? 'Preferred'
                  : item.requirement.locator.toLowerCase().includes('responsibilit')
                    ? 'Responsibility'
                    : 'Role requirement'

            const statusConfig = MATCH_CONFIG[item.match_status]

            return (
              <details
                key={item.id}
                className={`group min-w-0 rounded-xl border transition-[border-color,background-color] duration-150 ease-out ${statusConfig.cardBorder}`}
              >
                <summary
                  title="Click to toggle details"
                  className="journey-disclosure cursor-pointer list-none gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden"
                >
                  <div className="flex flex-1 flex-wrap items-start justify-between gap-3 min-w-0">
                    <div className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-slate-900 dark:text-slate-100 [overflow-wrap:anywhere]">
                        {item.topic}
                      </span>
                      <span className="mt-1 block text-xs font-normal leading-5 text-slate-600 dark:text-slate-400">
                        {importanceLabel}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusConfig.badgeTone}`}
                      >
                        <span aria-hidden="true">{statusConfig.icon}</span>
                        <span>{statusConfig.label}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 shadow-sm group-hover:border-slate-300 dark:group-hover:border-slate-600 group-hover:text-slate-900 dark:group-hover:text-slate-100 transition-colors"
                        aria-hidden="true"
                      >
                        <span className="hidden sm:inline group-open:hidden">Details</span>
                        <span className="hidden sm:group-open:inline">Close</span>
                        <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none" />
                      </span>
                    </div>
                  </div>
                </summary>
                <div className="grid min-w-0 gap-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                  <SourceQuotation evidence={passageEvidence(item.requirement)} />
                  {item.resume_evidence.map((passage) => (
                    <SourceQuotation key={passage.passage_id} evidence={passageEvidence(passage)} />
                  ))}
                  <p className="journey-copy">
                    {item.match_status === 'not_found'
                      ? 'No matching resume passage was located in the reviewed text. This does not mean you lack the skill; it may be omitted or not captured during extraction.'
                      : item.match_status === 'needs_clarification'
                        ? 'A mention, course, plan, or negative statement is not proof of hands-on experience. Confirm what you actually did before rewriting it.'
                        : 'Check the scope, dates, and context of this candidate statement against the full requirement before claiming a match.'}
                  </p>
                </div>
              </details>
            )
          })
        )}
      </div>
    </Section>
  )
}

