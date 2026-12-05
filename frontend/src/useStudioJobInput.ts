import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { getAnalysisJdContext, saveAnalysisJdContext } from './analysisJdStorage'

export function useStudioJobInput(userId: string | undefined, reportId: string | null, resumeId: string | null, sourceReady: boolean, authLoading: boolean) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const kind = reportId ? 'report' : 'resume'
  const id = reportId ?? resumeId
  const initialized = useRef(false)
  const [jobMode, setMode] = useState<'url' | 'text'>('url')
  const [jobText, setText] = useState('')
  const [jobUrl, setUrl] = useState('')
  const [targetRole, setTargetRole] = useState('')
  const [targetCompany, setTargetCompany] = useState('')

  useEffect(() => {
    if (authLoading) return
    const legacy = params.has('jdText') || params.has('jdUrl')
    if (userId) {
      if (!sourceReady || (initialized.current && !legacy)) return
      const handoff = reportId && location.state?.ownerId === userId && location.state?.reportId === reportId ? location.state : null
      const linkedDocument = params.has('reportId') || params.has('resumeId')
      const savedJob = linkedDocument ? getAnalysisJdContext(userId, kind, id) : null
      const job = legacy ? {
        jdText: params.get('jdText')?.trim(),
        jdUrl: params.get('jdUrl')?.trim(),
      } : savedJob
      const role = handoff?.targetRole || params.get('targetRole') || params.get('role') || job?.targetRole || ''
      const company = handoff?.targetCompany || params.get('targetCompany') || params.get('company') || job?.targetCompany || ''
      setTargetRole(role)
      setTargetCompany(company)
      setText(job?.jdText ?? '')
      setUrl(job?.jdUrl ?? '')
      setMode(job?.jdText ? 'text' : 'url')
      initialized.current = true
      if (legacy && linkedDocument) {
        saveAnalysisJdContext(userId, kind, id, { ...job, targetRole: role, targetCompany: company })
      }
    }
    if (legacy) {
      const clean = new URLSearchParams(params)
      clean.delete('jdText')
      clean.delete('jdUrl')
      navigate({ pathname: location.pathname, search: clean.toString(), hash: location.hash }, { replace: true, state: location.state })
    }
  }, [authLoading, userId, kind, id, params, reportId, sourceReady, location, navigate])

  function clearJobLabels() {
    setTargetRole('')
    setTargetCompany('')
  }

  function setJobMode(mode: 'url' | 'text') {
    if (mode !== jobMode) clearJobLabels()
    setMode(mode)
  }

  function setJobText(text: string) {
    clearJobLabels()
    setText(text)
  }

  function setJobUrl(url: string) {
    clearJobLabels()
    setUrl(url)
  }

  return { jobMode, setJobMode, jobText, setJobText, jobUrl, setJobUrl, targetRole, targetCompany, setTargetRole, setTargetCompany }
}
