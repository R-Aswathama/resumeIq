export interface AnalysisJdContext {
  reportId?: string | null
  jdText?: string
  jdUrl?: string
  targetCompany?: string | null
  targetRole?: string | null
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

type DocumentKind = 'report' | 'resume'
type Id = string | null | undefined
const PREFIX = 'resumeiq_job_context_v2:'

function accountPrefix(userId: string) {
  return PREFIX + encodeURIComponent(userId) + ':'
}

function documentKey(userId: Id, kind: DocumentKind, id: Id) {
  return userId && id ? accountPrefix(userId) + kind + ':' + encodeURIComponent(id) : null
}

type EditorEntry = 'guidance' | 'highlight' | 'appliedDraft'

export function editorHandoffStorage(userId: Id, kind: DocumentKind, id: Id) {
  const key = documentKey(userId, kind, id)
  return {
    getItem(entry: EditorEntry) {
      try { return key ? sessionStorage.getItem(key + ':' + entry) : null } catch { return null }
    },
    setItem(entry: EditorEntry, value: string) {
      try { if (key) sessionStorage.setItem(key + ':' + entry, value) } catch { /* Storage may be disabled. */ }
    },
    removeItem(entry: EditorEntry) {
      try { if (key) sessionStorage.removeItem(key + ':' + entry) } catch { /* Storage may be disabled. */ }
    },
  }
}
