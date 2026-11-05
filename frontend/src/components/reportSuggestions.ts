import type { EvaluatedSuggestion, QualitySuggestion, SuggestionEvidence } from '../types'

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

export function getSourceEvidence(suggestion: QualitySuggestion): SuggestionEvidence[] {
  return suggestion.evidence.filter((evidence) => (
    evidence.source !== 'inference'
    && Boolean(evidence.excerpt?.trim())
    && !isJobPageConfiguration(evidence.source, evidence.excerpt ?? '')
    && !isBogusJobExcerpt(evidence.source, evidence.excerpt)
  ))
}

export function getNextImprovements(suggestions: EvaluatedSuggestion[]): EvaluatedSuggestion[] {
  const seenIds = new Set<string>()
  const seenTexts = new Set<string>()

  return suggestions
    .filter((item) => (
      !isBogusEvaluatedSuggestion(item)
      && (item.verification_status === 'verified' || item.verification_status === 'needs_review')
      && item.evaluation.passed
      && Boolean(item.suggestion.id.trim() && item.suggestion.text.trim() && item.suggestion.reason.trim())
      && getSourceEvidence(item.suggestion).length > 0
    ))
    .sort((left, right) => (
      PRIORITY_ORDER[left.suggestion.priority] - PRIORITY_ORDER[right.suggestion.priority]
      || Number(left.verification_status !== 'verified') - Number(right.verification_status !== 'verified')
    ))
    .filter(({ suggestion }) => {
      const text = suggestion.text.trim().replace(/\s+/g, ' ').toLowerCase()
      if (seenIds.has(suggestion.id) || seenTexts.has(text)) return false
      seenIds.add(suggestion.id)
      seenTexts.add(text)
      return true
    })
    .slice(0, 3)
}
