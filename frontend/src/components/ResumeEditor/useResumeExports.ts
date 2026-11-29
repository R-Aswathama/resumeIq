import { useRef, useState, type MutableRefObject } from 'react'
import { downloadGuestResumePdf, downloadManualResumePdf, downloadResumePdf, recordReportReviewEvent } from '../../api/client'
import { clearFlow, startFlow } from '../../api/tracing'
import type { ResumePresentation, ResumeProposalDecision, StructuredResume } from '../../types'
import { safeLocalFilename } from './editorUtils'
import { prepareResumeForSubmission } from './resumeDraft'
import type { EditorTab } from './types'

interface ExportInputs {
  draft: StructuredResume | null
  decisions: ResumeProposalDecision[]
  presentation?: ResumePresentation | null
  resumeDisplayName: string
  id?: string
  guestMode: boolean
  standalone: boolean
  signedIn: boolean
  editRevision: MutableRefObject<number>
  setError: (message: string | null) => void
  showDraftIssue: (issue: { section: EditorTab; message: string }) => void
}

export function useResumeExports({
  draft, decisions, presentation, resumeDisplayName, id, guestMode, standalone, signedIn, editRevision, setError, showDraftIssue,
}: ExportInputs) {
  const [downloaded, setDownloaded] = useState<'current' | 'earlier' | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadingDocx, setDownloadingDocx] = useState(false)
  const downloadRequest = useRef<symbol | null>(null)
  const wordRequest = useRef<symbol | null>(null)

  async function download() {
    if (!draft || downloadRequest.current) return
    if (!guestMode && !id) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    const request = Symbol('download')
    const revision = editRevision.current
    downloadRequest.current = request
    setError(null)
    setDownloading(true)
    const flowId = startFlow('export_pdf')
    try {
      const result = guestMode
        ? await downloadGuestResumePdf(prepared.document, presentation)
        : await (standalone ? downloadManualResumePdf : downloadResumePdf)(id as string, prepared.document, decisions, presentation)
      if (downloadRequest.current !== request) return
      if (!result.blob) {
        throw new Error('PDF download payload was empty.')
      }
      const url = URL.createObjectURL(result.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = result.filename ?? safeLocalFilename(resumeDisplayName || prepared.document.contact.full_name)
      anchor.click()
      if (id && signedIn && !standalone && !guestMode) void recordReportReviewEvent(id, 'pdf_export')
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setDownloaded(editRevision.current === revision ? 'current' : 'earlier')
    } catch (caught) {
      if (downloadRequest.current !== request) return
      setError(caught instanceof Error ? caught.message : 'Could not download the PDF.')
    } finally {
      if (downloadRequest.current === request) {
        downloadRequest.current = null
        setDownloading(false)
      }
      clearFlow(flowId)
    }
  }

  async function downloadDocx() {
    if (!draft || wordRequest.current) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    setError(null)
    const request = Symbol('downloadWord')
    wordRequest.current = request
    setDownloadingDocx(true)
    const flowId = startFlow('export_docx')
    try {
      const { resumeDocxBlob } = await import('./resumeDocx')
      const blob = await resumeDocxBlob(prepared.document, presentation)
      if (wordRequest.current !== request) return
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = safeLocalFilename(resumeDisplayName || prepared.document.contact.full_name, 'docx')
      anchor.click()
      if (id && signedIn && !standalone && !guestMode) void recordReportReviewEvent(id, 'docx_export')
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (caught) {
      if (wordRequest.current !== request) return
      setError(caught instanceof Error ? caught.message : 'Could not download the Word (.docx) file.')
    } finally {
      if (wordRequest.current === request) {
        wordRequest.current = null
        setDownloadingDocx(false)
      }
      clearFlow(flowId)
    }
  }

  function cancelExports() {
    downloadRequest.current = null
    wordRequest.current = null
  }

  function resetExports() {
    setDownloading(false)
    setDownloadingDocx(false)
    setDownloaded(null)
  }

  return { download, downloadDocx, downloaded, downloading, downloadingDocx, clearDownloaded: () => setDownloaded(null), resetExports, cancelExports }
}
