export interface AnalysisJdContext {
  jdText?: string
  jdUrl?: string
  targetCompany?: string | null
  targetRole?: string | null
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

export function saveAnalysisJdContext(userId: Id, kind: DocumentKind, id: Id, context: AnalysisJdContext) {
  const key = documentKey(userId, kind, id)
  if (!key) return false
  try {
    sessionStorage.setItem(key, JSON.stringify(context))
    return true
  } catch {
    return false
  }
}

export function getAnalysisJdContext(userId: Id, kind: DocumentKind, id: Id): AnalysisJdContext | null {
  const key = documentKey(userId, kind, id)
  if (!key) return null
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    const data = JSON.parse(raw)
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null
    for (const field of ['jdText', 'jdUrl', 'targetCompany', 'targetRole']) {
      if (data[field] != null && typeof data[field] !== 'string') return null
    }
    return data
  } catch {
    return null
  }
}

export function clearAnalysisJdContext(userId: Id, kind: DocumentKind, id: Id) {
  const key = documentKey(userId, kind, id)
  if (key) {
    try { sessionStorage.removeItem(key) } catch { /* Storage may be disabled. */ }
  }
}

// Legacy entries have no owner. Never assign them to the next account to sign in.
export function clearOtherAccountsJobContexts(currentUserId: Id) {
  const keep = currentUserId ? accountPrefix(currentUserId) : null
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const key = sessionStorage.key(i)
      if (!key) continue
      if (['resumeEditor_preloadedGuidance', 'resumeEditor_highlightTarget', 'resumeEditor_appliedDraft'].includes(key) ||
          key === 'resumeiq_latest_analysis_jd' || key.startsWith('resumeiq_analysis_jd_') ||
          (key.startsWith(PREFIX) && !(keep && key.startsWith(keep)))) {
        sessionStorage.removeItem(key)
      }
    }
  } catch { /* Storage may be disabled. */ }
}
