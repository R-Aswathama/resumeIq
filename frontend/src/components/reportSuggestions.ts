import type { AnalysisResult, EvaluatedSuggestion, QualitySuggestion, RequirementEvidence, SuggestionEvidence } from '../types'

const PRIORITY_ORDER: Record<QualitySuggestion['priority'], number> = {
  high: 0,
  medium: 1,
  low: 2,
}

function isJobPageConfiguration(source: SuggestionEvidence['source'], excerpt: string) {
  return source === 'job_description' && /themeOptions|customTheme|check-box-[\w-]+|button-secondary-hover-color/i.test(excerpt)
}

export function isBogusJobExcerpt(source: SuggestionEvidence['source'], excerpt?: string | null): boolean {
  if (source !== 'job_description' || !excerpt) return false
  const trimmed = excerpt.trim()
  return /^(?:go for it!?|let'?s build our future,?\s*together\.?)$/i.test(trimmed)
}

export function isBogusEvaluatedSuggestion(item: EvaluatedSuggestion): boolean {
  const jdEvidence = item.suggestion.evidence.filter((e) => e.source === 'job_description' && e.excerpt?.trim())
  if (jdEvidence.length > 0 && jdEvidence.every((e) => isBogusJobExcerpt(e.source, e.excerpt))) {
    return true
  }
  return false
}

export function evidenceCopy(source: SuggestionEvidence['source'], excerpt?: string | null) {
  if (!excerpt) {
    return source === 'inference' ? 'Inference only \u2014 verify before using.' : 'Source pointer available.'
  }
  // Older reports can contain careers-page configuration instead of job requirements.
  if (isJobPageConfiguration(source, excerpt)) {
    return 'Job-description source found. Review the original posting for the exact requirement.'
  }
  return excerpt
}

export function isSourceExcerpt(source: SuggestionEvidence['source'], excerpt?: string | null) {
  return source !== 'inference' && Boolean(excerpt?.trim()) &&
    !isJobPageConfiguration(source, excerpt ?? '') && !isBogusJobExcerpt(source, excerpt)
}

export function getSourceEvidence(suggestion: QualitySuggestion): SuggestionEvidence[] {
  return suggestion.evidence.filter(({ source, excerpt }) => isSourceExcerpt(source, excerpt))
}

// Rejected suggestions can be removed from the legacy fix lists, so their array indexes can diverge.
export function getFixJobEvidence(result: AnalysisResult, category: QualitySuggestion['category'], text: string) {
  const candidates = result.evaluated_suggestions?.filter(({ suggestion, verification_status }) =>
    verification_status !== 'rejected' && suggestion.category === category && suggestion.text === text,
  )
  if (candidates?.length !== 1) return undefined
  const version = result.requirement_evidence?.job_description_version
  return getSourceEvidence(candidates[0].suggestion).find(({ source, citation }) =>
    source === 'job_description' && citation?.passage_id && citation.document_version &&
    (!version || citation.document_version === version),
  )
}

const PLACEHOLDER_RE = /(?:<\s*[A-Za-z0-9_ ]{1,16}\s*>|\[\s*(?:x|y|z|n|metric|number|percentage|percent|scale|company|role)\s*\]|\b(?:x|y|n)\s*%)/i

function extractTopicKey(suggestion: QualitySuggestion): string | null {
  if (suggestion.category !== 'missing_skill') return null
  const text = suggestion.text.trim()
  const missingMatch = text.match(/^([A-Za-z0-9+#./-]+(?:\s+[A-Za-z0-9+#./-]+){0,2})\s+appears in the job description\b/i)
  if (missingMatch) return missingMatch[1].trim().toLowerCase()
  const roadmapMatch = text.match(/^Learn and practis?e\s+([A-Za-z0-9+#./-]+(?:\s+[A-Za-z0-9+#./-]+){0,2})\s+before\b/i)
  if (roadmapMatch) return roadmapMatch[1].trim().toLowerCase()
  return null
}

export function getNextImprovements(suggestions: EvaluatedSuggestion[]): EvaluatedSuggestion[] {
  const seenIds = new Set<string>()
  const seenTexts = new Set<string>()
  const seenTopics = new Set<string>()

  return suggestions
    .filter((item) => (
      !isBogusEvaluatedSuggestion(item)
      && (item.verification_status === 'verified' || item.verification_status === 'needs_review')
      && item.evaluation.passed
      && Boolean(item.suggestion.id.trim() && item.suggestion.text.trim() && item.suggestion.reason.trim())
      && !PLACEHOLDER_RE.test(item.suggestion.text)
      && getSourceEvidence(item.suggestion).length > 0
    ))
    .sort((left, right) => (
      PRIORITY_ORDER[left.suggestion.priority] - PRIORITY_ORDER[right.suggestion.priority]
      || Number(left.verification_status !== 'verified') - Number(right.verification_status !== 'verified')
    ))
    .filter(({ suggestion }) => {
      const text = suggestion.text.trim().replace(/\s+/g, ' ').toLowerCase()
      const topic = extractTopicKey(suggestion)
      if (seenIds.has(suggestion.id) || seenTexts.has(text)) return false
      if (topic && seenTopics.has(topic)) return false
      seenIds.add(suggestion.id)
      seenTexts.add(text)
      if (topic) seenTopics.add(topic)
      return true
    })
    .slice(0, 3)
}

export interface ReportEdit {
  key: string
  kind: 'vault' | 'bullet' | 'addition'
  title: string
  section: string
  sourceLabel: string
  jobEvidence?: SuggestionEvidence
  vaultSkill?: string
  vaultExcerpt?: string
  reason?: string | null
  before: string
  after: string
  fromVault: boolean
  onAccept: () => Promise<void>
  isApplying: boolean
}

export interface ReportChange {
  key: string
  text: string
  edit?: ReportEdit
  evaluation?: EvaluatedSuggestion
  requiredGap: boolean
  support: number
  priority: number
}

export function ownerReportChanges(result: AnalysisResult, edits: ReportEdit[], requirements: RequirementEvidence[]): ReportChange[] {
  const normalize = (value: string) => value.trim().replace(/\s+/g, ' ').toLowerCase()
  const changes = new Map<string, ReportChange>()
  const excluded = new Set<string>()
  const requiredGaps = requirements.filter(item => item.importance === 'required' && item.match_status !== 'potential_support')
  const blockers = new Set(result.application_readiness?.blockers.map(text => normalize(text).replace(/\.$/, '')))

  for (const evaluation of result.evaluated_suggestions ?? []) {
    const { suggestion } = evaluation
    const key = normalize(suggestion.text)
    if (!key) continue
    if (evaluation.verification_status === 'rejected' || isBogusEvaluatedSuggestion(evaluation) || PLACEHOLDER_RE.test(key)) {
      excluded.add(key)
      continue
    }
    const sources = getSourceEvidence(suggestion).filter(source => {
      const version = source.source === 'resume' ? result.requirement_evidence?.resume_version : result.requirement_evidence?.job_description_version
      return !source.citation || !version || source.source === 'user_input' || source.citation.document_version === version
    })
    const verified = evaluation.verification_status === 'verified' && result.suggestion_quality?.evaluator === 'azure_openai'
    const hasPersonal = sources.some(source => source.source !== 'job_description')
    const supported = evaluation.evaluation.passed && evaluation.verification_status !== 'unverified' && sources.length > 0
    const cited = sources.some(source => source.citation?.passage_id && source.citation.document_version)
    const support = supported ? 1 + Number(hasPersonal) + Number(cited) + Number(verified && hasPersonal) : 0
    const existing = changes.get(key)
    if (existing && existing.support >= support) continue
    changes.set(key, {
      key: `suggestion-${suggestion.id}`, text: suggestion.text, evaluation, support,
      requiredGap: requiredGaps.some(item => suggestion.requirement_ids?.includes(item.id))
        || blockers.has(`missing required skill: ${extractTopicKey(suggestion)}`),
      priority: PRIORITY_ORDER[suggestion.priority],
    })
  }

  for (const edit of edits) {
    const key = normalize(edit.after)
    if (!key || excluded.has(key) || PLACEHOLDER_RE.test(key)) continue
    const existing = changes.get(key)
    if (existing?.edit) continue
    const skill = edit.vaultSkill && normalize(edit.vaultSkill)
    const vaultMatch = Boolean(skill && (blockers.has(`missing required skill: ${skill}`) ||
      requiredGaps.some(item => normalize(item.topic) === skill)))
    const entry: ReportChange = existing ?? {
      key: edit.key, text: edit.after, priority: 3, requiredGap: false,
      support: edit.vaultExcerpt?.trim() ? 2 : 0,
    }
    entry.key = edit.key
    entry.edit = edit
    if (edit.vaultExcerpt?.trim()) entry.support = Math.max(entry.support, 2)
    entry.requiredGap ||= vaultMatch
    changes.set(key, entry)
  }
  for (const key of excluded) changes.delete(key)
  const seenTopics = new Set<string>()
  return [...changes.values()].sort((a, b) =>
    Number(b.support > 0) - Number(a.support > 0)
    || Number(b.requiredGap) - Number(a.requiredGap)
    || b.support - a.support || a.priority - b.priority,
  ).filter(change => {
    const topic = change.evaluation && extractTopicKey(change.evaluation.suggestion)
    if (!topic || change.edit) return true
    if (seenTopics.has(topic)) return false
    seenTopics.add(topic)
    return true
  })
}
