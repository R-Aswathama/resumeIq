import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { previewGuestResumePdf, previewManualResumePdf, previewResumePdf } from '../../api/client'
import type { ResumeEditorDocument, ResumeProposalDecision, StructuredResume } from '../../types'
import { prepareResumeForPreview } from './resumeDraft'

interface PreviewInputs {
  draft: StructuredResume | null
  editor: ResumeEditorDocument | null
  decisions: ResumeProposalDecision[]
  id?: string
  guestMode: boolean
  standalone: boolean
  currentDraftSignature: string
}

export function useResumePreview({ draft, editor, decisions, id, guestMode, standalone, currentDraftSignature }: PreviewInputs) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'updating' | 'current' | 'error'>('idle')
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [pageCount, setPageCount] = useState<1 | 2 | null>(null)
  const [previewWarning, setPreviewWarning] = useState<string | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)
  const renderedSignatureRef = useRef<string>('')
  const renderedNonceRef = useRef<number>(-1)
  const lastEtagRef = useRef<string | null>(null)

  useEffect(() => {
    lastEtagRef.current = null
    renderedSignatureRef.current = ''
    renderedNonceRef.current = -1
    setPreviewUrl(null)
    setPreviewError(null)
    setPreviewWarning(null)
    setPageCount(null)
    setPreviewStatus('idle')
    setPreviewNonce(0)
  }, [id, guestMode, standalone])

  useEffect(() => {
    if (!draft || !editor || editor.status !== 'ready') return
    if (!guestMode && !id) return
    const previewDocument = prepareResumeForPreview(draft)
    if (!previewDocument) {
      setPreviewStatus('idle')
      setPreviewError(null)
      return
    }
    const isRetry = previewNonce !== renderedNonceRef.current && previewNonce > 0
    if (!isRetry && currentDraftSignature === renderedSignatureRef.current && previewUrl && previewStatus === 'current') {
      return
    }
    const controller = new AbortController()
    setPreviewStatus('updating')
    setPreviewError(null)
    const delay = isRetry ? 0 : 750
    const timeout = window.setTimeout(() => {
      const etag = lastEtagRef.current
      const request = guestMode
        ? previewGuestResumePdf(previewDocument, editor.presentation, controller.signal, ...(etag ? [etag] : []))
        : (standalone ? previewManualResumePdf : previewResumePdf)(
            id as string,
            previewDocument,
            decisions,
            editor.presentation,
            controller.signal,
            ...(etag ? [etag] : []),
          )
      request
        .then((result) => {
          if (controller.signal.aborted) return
          renderedSignatureRef.current = currentDraftSignature
          renderedNonceRef.current = previewNonce
          if (result.etag) {
            lastEtagRef.current = result.etag
          }
          if (!result.notModified && result.blob) {
            const nextUrl = URL.createObjectURL(result.blob)
            setPreviewUrl(nextUrl)
          }
          setPageCount(result.pageCount)
          setPreviewWarning(result.warning ?? null)
          setPreviewStatus('current')
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted || axios.isCancel(caught)) return
          const message = axios.isAxiosError(caught)
            ? caught.response?.data?.detail?.message ||
              (typeof caught.response?.data?.detail === 'string' ? caught.response.data.detail : null) ||
              caught.response?.data?.message ||
              caught.message
            : caught instanceof Error
              ? caught.message
              : 'Could not update the preview.'
          setPreviewError(message)
          setPreviewStatus('error')
        })
    }, delay)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [decisions, draft, editor, guestMode, id, previewNonce, standalone, currentDraftSignature])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  return { previewUrl, previewStatus, previewError, pageCount, previewWarning, retryPreview: () => setPreviewNonce(n => n + 1) }
}
