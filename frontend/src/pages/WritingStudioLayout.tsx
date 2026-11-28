import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation, useOutletContext, useSearchParams } from 'react-router-dom'
import { getManualResume, getManualResumes, getResumeDocument, importManualResume } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { getResumeFileError } from '../resumeUpload'
import { isSafeHttpUrl, resolveJdUrlFallback, type JdUrlFallbackInfo } from '../jobUrlFallback'
import { useStudioJobInput } from '../useStudioJobInput'
import type { CoverLetter, ManualResumeSummary, OutreachKit, ResumeEditorDocument } from '../types'

interface Sources {
  resumes: ManualResumeSummary[]
  loading: boolean
  error: string | null
  retry: () => void
  reportId: string | null
  resumeId: string | null
  upload: boolean
}

export default function WritingStudioLayout() {
  const { user } = useAuth()
  const [params] = useSearchParams()
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    let active = true
    setLoading(true)
    setError(null)
    getManualResumes(undefined, user).then(items => {
      if (active) setResumes(items)
    }).catch(() => {
      if (active) setError('Could not load your saved resumes.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [userId, attempt])

  const reportId = params.get('reportId')
  const upload = !reportId && (params.get('source') === 'upload' ||
    (!params.has('resumeId') && !loading && !error && resumes.length === 0))
  const resumeId = reportId || upload ? null : params.get('resumeId') || resumes[0]?.id || null
  return <WritingSession key={JSON.stringify([userId, reportId, resumeId, upload])}
    sources={{ resumes, loading, error, retry: () => setAttempt(n => n + 1), reportId, resumeId, upload }} />
}

function useJobOutput<T>(job: string, file: File | null) {
  const [result, setResult] = useState<{ job: string, file: File | null, value: T } | null>(null)
  const value = result?.job === job && result.file === file ? result.value : null
  return [value, (value: T) => setResult({ job, file, value })] as const
}

function useWritingSession(sources: Sources) {
  const { user, loading: authLoading } = useAuth()
  const { reportId, resumeId, upload, resumes } = sources
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const [report, setReport] = useState<ResumeEditorDocument | null>(null)
  const [reportError, setReportError] = useState(false)
  const [reportAttempt, setReportAttempt] = useState(0)
  const userId = user?.id
  useEffect(() => {
    if (!reportId || !userId) return
    let active = true
    setReportError(false)
    getResumeDocument(reportId).then(doc => {
      if (active) setReport(doc)
    }).catch(() => {
      if (active) setReportError(true)
    })
    return () => { active = false }
  }, [reportId, userId, reportAttempt])

  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const imported = useRef<{ file: File, promise: Promise<ResumeEditorDocument> } | null>(null)
  function selectFile(next: File | null) {
    if (upload && !params.has('source')) setParams({ source: 'upload' }, { replace: true, state: location.state })
    const error = next && getResumeFileError(next)
    setFileError(error)
    setFile(error ? null : next)
  }
  const resume = resumes.find(item => item.id === resumeId)
  const sourceReady = Boolean(report || resume || file)
  const job = useStudioJobInput(userId, reportId, resumeId, sourceReady || upload, authLoading)
  const jobValue = (job.jobMode === 'url' ? job.jobUrl : job.jobText).trim()
  const jobKey = JSON.stringify([job.jobMode, jobValue])
  const letter = useJobOutput<CoverLetter>(jobKey, file)
  const kit = useJobOutput<OutreachKit>(jobKey, file)
  const [urlFallback, setUrlFallback] = useState<JdUrlFallbackInfo | null>(null)
  const path = location.pathname
  const currentInput = useRef<{ jobKey: string, file: File | null, path: string } | null>(null)
  useEffect(() => {
    currentInput.current = { jobKey, file, path }
    return () => { currentInput.current = null }
  }, [jobKey, file, path])

  function generationError(error: unknown, message: string) {
    const current = currentInput.current
    if (!current || current.jobKey !== jobKey || current.file !== file || current.path !== path) return null
    const fallback = job.jobMode === 'url' && resolveJdUrlFallback(error, job.jobUrl)
    if (!fallback) return error instanceof Error ? error.message : message
    setUrlFallback(fallback)
    job.setJobMode('text')
    job.setTargetRole(fallback.role ?? '')
    job.setTargetCompany(fallback.company ?? '')
    return null
  }

  const [recipientRole, setRecipientRole] = useState<'recruiter' | 'hiring_manager' | 'alumni_peer'>('recruiter')
  const [tone, setTone] = useState<'formal' | 'conversational'>('formal')
  const [length, setLength] = useState<'short' | 'medium' | 'long'>('medium')
  const [letterVault, setLetterVault] = useState(true)
  const [outreachVault, setOutreachVault] = useState(true)
  const [activeTab, setActiveTab] = useState<'linkedin_note' | 'linkedin_inmail' | 'cold_email' | 'follow_up'>('linkedin_note')
  const [letterBusy, setLetterBusy] = useState(false)
  const [outreachBusy, setOutreachBusy] = useState(false)
  const documentSearch = reportId ? '?' + new URLSearchParams({ reportId })
    : resumeId ? '?' + new URLSearchParams({ resumeId }) : upload ? '?source=upload' : ''
  const handoff = reportId && location.state?.ownerId === userId && location.state?.reportId === reportId
    ? location.state : null
  const person = report?.document?.contact?.full_name || handoff?.candidateName
  const sourceName = reportId ? report?.display_name || (person ? `${person}'s resume` : 'Analyzed report resume')
    : upload ? file?.name : resume?.display_name
  const availableReportId: string | null = reportId || (location.state?.ownerId === userId && location.state?.availableReportId) || null
  const linkState = handoff || (availableReportId ? { ownerId: userId, availableReportId } : null)

  function selectSource(value: string) {
    const options = { state: { ownerId: userId, availableReportId, focusSource: true } }
    if (value === 'report' && availableReportId) setParams({ reportId: availableReportId }, options)
    else if (value === 'upload') setParams({ source: 'upload' }, options)
    else if (value.startsWith('resume:')) setParams({ resumeId: value.slice(7) }, options)
  }

  async function resolveResume() {
    if (reportId && report) return { kind: 'report' as const, id: reportId, document: report.document }
    let doc: ResumeEditorDocument
    if (upload && file) {
      if (imported.current?.file !== file) {
        const promise = importManualResume(file).then(doc => {
          if (!doc.resume_id || !doc.document) throw new Error('Could not prepare the uploaded resume.')
          sources.retry()
          return doc
        })
        imported.current = { file, promise }
      }
      const request = imported.current
      try {
        doc = await request.promise
      } catch (error) {
        if (imported.current === request) imported.current = null
        throw error
      }
    } else if (resume) {
      doc = await getManualResume(resume.id)
    } else {
      throw new Error('Choose a resume to continue.')
    }
    const id = doc.resume_id || resumeId
    if (!id || !doc.document) throw new Error('Could not load the selected resume.')
    return { kind: 'resume' as const, id, document: doc.document }
  }

  return {
    ...sources, ...job, file, fileError, selectFile, selectSource, sourceName, resolveResume, documentSearch, generationError,
    reportError, retryReport: () => setReportAttempt(n => n + 1), sourceReady, linkState, availableReportId, focusSource: Boolean(location.state?.focusSource),
    urlFallback, setUrlFallback, letter, kit, recipientRole, setRecipientRole, activeTab, setActiveTab,
    tone, setTone, length, setLength, letterVault, setLetterVault, outreachVault, setOutreachVault,
    letterBusy, setLetterBusy, outreachBusy, setOutreachBusy,
    jobOptions: job.jobMode === 'url' ? { jdUrl: jobValue } : { jdText: jobValue },
    isReadyToGenerate: sourceReady && (job.jobMode === 'url' ? isSafeHttpUrl(jobValue) : jobValue.length >= 30),
    jobValue,
  }
}

function WritingSession({ sources }: { sources: Sources }) {
  const studio = useWritingSession(sources)
  return <Outlet context={studio} />
}

export function useWritingStudio() {
  return useOutletContext<ReturnType<typeof useWritingSession>>()
}
