export interface AnalysisJdContext {
  reportId?: string | null
  jdText?: string
  jdUrl?: string
  targetCompany?: string | null
  targetRole?: string | null
  atsScore?: number | null
}

const STORAGE_PREFIX = 'resumeiq_analysis_jd_'
const LATEST_KEY = 'resumeiq_latest_analysis_jd'

export function saveAnalysisJdContext(context: AnalysisJdContext): boolean {
  if (typeof window === 'undefined') return false
  try {
    const serialized = JSON.stringify(context)
    window.sessionStorage.setItem(LATEST_KEY, serialized)
    if (context.reportId) {
      window.sessionStorage.setItem(`${STORAGE_PREFIX}${context.reportId}`, serialized)
    }
    return true
  } catch {
    return false
  }
}

export function getAnalysisJdContext(reportId?: string | null): AnalysisJdContext | null {
  if (typeof window === 'undefined') return null
  try {
    if (reportId) {
      const stored = window.sessionStorage.getItem(`${STORAGE_PREFIX}${reportId}`)
      if (stored) return JSON.parse(stored) as AnalysisJdContext
    }
    const latest = window.sessionStorage.getItem(LATEST_KEY)
    if (latest) {
      const parsed = JSON.parse(latest) as AnalysisJdContext
      if (!reportId || !parsed.reportId || parsed.reportId === reportId) {
        return parsed
      }
    }
    return null
  } catch {
    return null
  }
}

export function clearAnalysisJdContext(reportId?: string | null): void {
  if (typeof window === 'undefined') return
  try {
    if (reportId) {
      window.sessionStorage.removeItem(`${STORAGE_PREFIX}${reportId}`)
    }
    window.sessionStorage.removeItem(LATEST_KEY)
  } catch {
    // sessionStorage unavailable
  }
}
