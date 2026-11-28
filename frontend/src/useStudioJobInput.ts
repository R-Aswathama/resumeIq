import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { getAnalysisJdContext, saveAnalysisJdContext } from './analysisJdStorage'

function withoutJobInput(params: URLSearchParams) {
  const clean = new URLSearchParams(params)
  clean.delete('jdText')
  clean.delete('jdUrl')
  return clean.toString()
}

export function useStudioJobInput(userId: string | undefined, reportId: string | null, sourceReady: boolean, authLoading: boolean) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const resumeId = params.get('resumeId')
  const kind = reportId ? 'report' : 'resume'
  const id = reportId ?? resumeId
  const initialized = useRef<string | null>(null)
  const [jobMode, setJobMode] = useState<'url' | 'text'>('url')
  const [jobText, setJobText] = useState('')
  const [jobUrl, setJobUrl] = useState('')

  useEffect(() => {
    if (!userId) {
      if (!authLoading && (params.has('jdText') || params.has('jdUrl'))) {
        navigate({ pathname: location.pathname, search: withoutJobInput(params), hash: location.hash }, { replace: true })
      }
      return
    }
    const scope = JSON.stringify([userId, kind, id])
    const legacyText = params.get('jdText')?.trim()
    const legacyUrl = params.get('jdUrl')?.trim()
    const fromLink = Boolean(legacyText || legacyUrl)
    if (id && !sourceReady) return
    if (!fromLink && initialized.current === scope) return

    const job = fromLink
      ? { jdText: legacyText, jdUrl: legacyUrl }
      : getAnalysisJdContext(userId, kind, id)
    initialized.current = scope
    setJobText(job?.jdText ?? '')
    setJobUrl(job?.jdUrl ?? '')
    setJobMode(job?.jdText ? 'text' : 'url')

    if (fromLink && job) {
      // Consume old links once. Subsequent history navigation contains only the document reference.
      saveAnalysisJdContext(userId, kind, id, job)
      navigate({ pathname: location.pathname, search: withoutJobInput(params), hash: location.hash }, { replace: true })
    }
  }, [authLoading, userId, kind, id, params, sourceReady, location.pathname, location.hash, navigate])

  const documentSearch = id ? '?' + new URLSearchParams({ [kind + 'Id']: id }).toString() : ''
  return { documentSearch, jobMode, setJobMode, jobText, setJobText, jobUrl, setJobUrl }
}
