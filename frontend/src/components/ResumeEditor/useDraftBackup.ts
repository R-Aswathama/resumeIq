import { useEffect } from 'react'
import type { ResumeEditorDocument, StructuredResume } from '../../types'
import { clearLocalDraftBackup, saveLocalDraftBackup, type LocalDraftBackup } from './draftRecovery'

export function useDraftBackup(
  recoveryScopeId: string | null, draft: StructuredResume | null, editor: ResumeEditorDocument | null,
  pendingRecoveryBackup: LocalDraftBackup | null, dirty: boolean, savedSignature: string,
) {
  // Crash-safe local draft backup scoped per resume/report while there are unsaved changes
  useEffect(() => {
    if (!recoveryScopeId || !draft || !editor || editor.status !== 'ready') return
    if (pendingRecoveryBackup) return
    if (!dirty) {
      clearLocalDraftBackup(recoveryScopeId)
      return
    }
    const timeout = window.setTimeout(() => {
      saveLocalDraftBackup(recoveryScopeId, {
        savedAt: Date.now(),
        baseSignature: savedSignature,
        document: draft,
        presentation: editor.presentation ?? null,
      })
    }, 1200)
    return () => window.clearTimeout(timeout)
  }, [dirty, draft, editor, pendingRecoveryBackup, recoveryScopeId, savedSignature])
}
