import type { AnalysisResponse, AnalysisResult } from './types'

const STORAGE_KEY = 'resumeiq_transient_review_v1'

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isAnalysisResult(value: unknown): value is AnalysisResult {
  if (!isRecord(value)) return false
  const numberFields = [
    'resume_score',
    'ats_score',
    'experience_match',
    'overall_match',
    'interview_probability',
  ]
  const arrayFields = [
    'strengths',
    'missing_skills',
    'missing_projects',
    'bullet_improvements',
    'resume_additions',
    'roadmap',
    'interview_questions',
  ]
  return numberFields.every((field) => typeof value[field] === 'number')
    && arrayFields.every((field) => Array.isArray(value[field]))
    && typeof value.interview_risk === 'string'
    && typeof value.referral_ready === 'boolean'
    && typeof value.referral_recommendation === 'string'
    && typeof value.referral_reason === 'string'
    && typeof value.summary === 'string'
}

function isTransientReview(value: unknown): value is AnalysisResponse {
  return isRecord(value)
    && value.persisted === false
    && typeof value.created_at === 'string'
    && isAnalysisResult(value.result)
}

export function saveTransientReview(report: AnalysisResponse): boolean {
  if (!isTransientReview(report) || typeof window === 'undefined') return false
  try {
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({
      ...report,
      id: null,
      is_owner: false,
      persisted: false,
    }))
    return true
  } catch {
    return false
  }
}

export function loadTransientReview(): AnalysisResponse | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.sessionStorage.getItem(STORAGE_KEY)
    if (!value) return null
    const parsed: unknown = JSON.parse(value)
    if (isTransientReview(parsed)) {
      return { ...parsed, id: null, is_owner: false, persisted: false }
    }
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY)
    } catch {
      /* Browser storage may be unavailable. */
    }
  }
  return null
}

export function clearTransientReview(): void {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    /* Browser storage may be unavailable. */
  }
}