import type { ResumeEditorDocument, ResumePresentation, ResumeProposalDecision, StructuredResume } from '../../types'
import { clearLocalDraftBackup, readLocalDraftBackup } from './draftRecovery'
import { prepareResumeForPreview, synchronizeResumeSectionOrder } from './resumeDraft'

export function restoreEditorSession(
  document: StructuredResume,
  editor: ResumeEditorDocument,
  id: string,
  pathname: string,
  storage: { getItem(key: 'appliedDraft'): string | null },
) {
  let draft = synchronizeResumeSectionOrder(document)
  let decisions = editor.decisions
  const savedSignature = signature(draft, decisions, editor.presentation)
  let error: string | null = null
  try {
    const pending = readPendingEditorDraft(pathname)
    if (pending) {
      draft = pending.document
      decisions = pending.decisions
    }
  } catch (caught) {
    if (!(caught instanceof SyntaxError || caught instanceof TypeError || caught instanceof DOMException)) throw caught
    error = 'The draft from sign-in could not be restored. Your saved resume is unchanged.'
    if (!(caught instanceof DOMException)) clearPendingEditorHandoff()
  }
  try {
    const appliedRaw = storage.getItem('appliedDraft')
    if (appliedRaw) {
      const applied = JSON.parse(appliedRaw)
      if (applied.document && (!applied.reportId || applied.reportId === id)) {
        draft = synchronizeResumeSectionOrder(applied.document)
      }
    }
  } catch {}

  const scopeId = editor.resume_id || editor.report_id || id
  let backup = readLocalDraftBackup(scopeId)
  if (backup && documentSignature(synchronizeResumeSectionOrder(backup.document)) === documentSignature(draft)) {
    clearLocalDraftBackup(scopeId)
    backup = null
  }
  return { draft, decisions, savedSignature, backup, error }
}

export function pendingHandoffMatches(pathname: string): boolean {
  const storedPath = sessionStorage.getItem('resumeEditor_pendingPath')
  return !storedPath || storedPath === pathname
}

export function readPendingEditorDraft(pathname: string) {
  if (!hasPendingEditorHandoff(pathname)) return null
  const value = sessionStorage.getItem('resumeEditor_pendingDraft')
  if (!value) return null
  const restored = synchronizeResumeSectionOrder(JSON.parse(value) as StructuredResume)
  prepareResumeForPreview(restored)
  const decisionsValue = sessionStorage.getItem('resumeEditor_pendingDecisions')
  const restoredDecisions = decisionsValue ? JSON.parse(decisionsValue) as ResumeProposalDecision[] : []
  if (!Array.isArray(restoredDecisions)) throw new TypeError('Invalid resume decisions.')
  return { document: restored, decisions: restoredDecisions }
}

export function hasPendingEditorHandoff(pathname: string): boolean {
  return pendingHandoffMatches(pathname)
    && Boolean(sessionStorage.getItem('resumeEditor_pendingAction'))
    && Boolean(sessionStorage.getItem('resumeEditor_pendingDraft'))
}

export function clearPendingEditorHandoff() {
  for (const key of ['resumeEditor_pendingDraft', 'resumeEditor_pendingDecisions', 'resumeEditor_pendingAction', 'resumeEditor_pendingPath']) {
    sessionStorage.removeItem(key)
  }
}

export function signature(
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  presentation?: ResumePresentation | null,
): string {
  return JSON.stringify(canonicalize({ document, decisions, presentation: presentation ?? null }))
}

export function documentSignature(document: StructuredResume): string {
  return JSON.stringify(canonicalize(document))
}

export function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    )
  }
  return value
}
