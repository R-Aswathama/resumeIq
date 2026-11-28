import type { AnalysisResult, EvaluatedSuggestion, QualitySuggestion, SuggestionEvidence } from '../types'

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
