import type { ResumePresentation, StructuredResume } from '../../types'

const STORAGE_PREFIX = 'resumeiq_draft_backup_v1:'
const MAX_BACKUP_AGE_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

export interface LocalDraftBackup {
  savedAt: number
  baseSignature: string
  document: StructuredResume
  presentation: ResumePresentation | null
}

export function localDraftBackupKey(scopeId: string): string {
  return `${STORAGE_PREFIX}${scopeId}`
}

export function saveLocalDraftBackup(scopeId: string, backup: LocalDraftBackup): void {
  if (!scopeId) return
  try {
    localStorage.setItem(localDraftBackupKey(scopeId), JSON.stringify(backup))
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function readLocalDraftBackup(scopeId: string, now = Date.now()): LocalDraftBackup | null {
  if (!scopeId) return null
  try {
    const raw = localStorage.getItem(localDraftBackupKey(scopeId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LocalDraftBackup>
    if (
      !parsed ||
      typeof parsed.savedAt !== 'number' ||
      !parsed.document ||
      typeof parsed.document !== 'object' ||
      !parsed.document.contact
    ) {
      localStorage.removeItem(localDraftBackupKey(scopeId))
      return null
    }
    if (now - parsed.savedAt > MAX_BACKUP_AGE_MS) {
      localStorage.removeItem(localDraftBackupKey(scopeId))
      return null
    }
    return {
      savedAt: parsed.savedAt,
      baseSignature: typeof parsed.baseSignature === 'string' ? parsed.baseSignature : '',
      document: parsed.document,
      presentation: parsed.presentation ?? null,
    }
  } catch {
    return null
  }
}

export function clearLocalDraftBackup(scopeId: string): void {
  if (!scopeId) return
  try {
    localStorage.removeItem(localDraftBackupKey(scopeId))
  } catch {
    // Ignore storage access errors
  }
}

export function formatBackupAge(savedAt: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - savedAt) / 1000))
  if (diffSec < 60) return 'just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} min ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr} hr${diffHr === 1 ? '' : 's'} ago`
  const diffDays = Math.floor(diffHr / 24)
  return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`
}
