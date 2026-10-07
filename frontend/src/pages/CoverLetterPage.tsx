import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCheck,
  FileText,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import {
  generateCoverLetter,
  generateReportCoverLetter,
  getManualResume,
  getManualResumes,
  getResumeDocument,
  importManualResume,
} from '../api/client'
import { getAnalysisJdContext } from '../analysisJdStorage'
import { coverLetterDocxBlob } from '../components/ResumeEditor/coverLetterDocx'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import type { CoverLetter, ManualResumeSummary, ResumeEditorDocument } from '../types'

type ResumeSourceMode = 'report' | 'existing' | 'upload'
type JobInputMode = 'url' | 'text'
type ToneOption = 'formal' | 'conversational'
type LengthOption = 'short' | 'medium' | 'long'

export default function CoverLetterPage() {
  const { user, status, loading: authLoading, signIn } = useAuth()
  const location = useLocation()
  const [searchParams] = useSearchParams()

  const locationState = location.state as {
    reportId?: string | null
    targetCompany?: string | null
    targetRole?: string | null
    candidateName?: string | null
    jdText?: string
    jdUrl?: string
  } | null

  const reportId = locationState?.reportId || searchParams.get('reportId') || null
  const targetCompany =
    locationState?.targetCompany ||
    searchParams.get('company') ||
    searchParams.get('targetCompany') ||
    null
  const targetRole =
    locationState?.targetRole ||
    searchParams.get('role') ||
    searchParams.get('targetRole') ||
    null

  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [resumesLoading, setResumesLoading] = useState(true)
  const [resumesError, setResumesError] = useState<string | null>(null)

  // Report resume state
  const [reportResumeDoc, setReportResumeDoc] = useState<ResumeEditorDocument | null>(null)
  const [reportResumeLoading, setReportResumeLoading] = useState(Boolean(reportId))
  const [reportResumeError, setReportResumeError] = useState<string | null>(null)

  // Step 1: Resume selection
  const [sourceMode, setSourceMode] = useState<ResumeSourceMode>(reportId ? 'report' : 'existing')
  const [selectedResumeId, setSelectedResumeId] = useState<string>('')
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)

  // Step 2: Job details
  const [jobMode, setJobMode] = useState<JobInputMode>('url')
  const [jobUrl, setJobUrl] = useState('')
  const [jobText, setJobText] = useState('')
  const [tone, setTone] = useState<ToneOption>('formal')
  const [length, setLength] = useState<LengthOption>('medium')

  // Step 3: Generation & Output
  const [generating, setGenerating] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [generatedLetter, setGeneratedLetter] = useState<CoverLetter | null>(null)

  // Actions state
  const [copied, setCopied] = useState(false)

  // Prepopulate job details from route state, search params, or storage
  useEffect(() => {
    const stored = reportId ? getAnalysisJdContext(reportId) : getAnalysisJdContext()
    const initialUrl = locationState?.jdUrl || searchParams.get('jdUrl') || stored?.jdUrl
    const initialText = locationState?.jdText || searchParams.get('jdText') || stored?.jdText

    if (initialUrl && initialUrl.trim().length > 5) {
      setJobMode('url')
      setJobUrl(initialUrl.trim())
    } else if (initialText && initialText.trim().length > 0) {
      setJobMode('text')
      setJobText(initialText.trim())
    }
  }, [locationState, reportId, searchParams])

  // Load report resume when reportId is present
  useEffect(() => {
    if (!user || !reportId) {
      setReportResumeLoading(false)
      return
    }

    let active = true
    setReportResumeLoading(true)
    setReportResumeError(null)

    getResumeDocument(reportId)
      .then((doc) => {
        if (!active) return
        setReportResumeDoc(doc)
        setSourceMode('report')
      })
      .catch((caught: Error) => {
        if (!active) return
        setReportResumeError(caught.message || 'Could not load resume from report.')
        setSourceMode('existing')
      })
      .finally(() => {
        if (active) setReportResumeLoading(false)
      })

    return () => {
      active = false
    }
  }, [reportId, user])

  // Load user resumes
  useEffect(() => {
    if (!user) {
      setResumes([])
      setResumesLoading(false)
      return
    }

    let active = true
    setResumesLoading(true)
    setResumesError(null)

    getManualResumes()
      .then((data) => {
        if (!active) return
        setResumes(data)
        if (data.length > 0) {
          setSelectedResumeId(data[0].id)
          if (!reportId) {
            setSourceMode('existing')
          }
        } else if (!reportId) {
          setSourceMode('upload')
        }
      })
      .catch((caught: Error) => {
        if (!active) return
        setResumesError(caught.message || 'Could not load your saved resumes.')
        if (!reportId) {
          setSourceMode('upload')
        }
      })
      .finally(() => {
        if (active) setResumesLoading(false)
      })

    return () => {
      active = false
    }
  }, [reportId, user])

  function handleFileSelect(file: File | null) {
    setUploadedFile(null)
    setFileError(null)
    if (!file) return

    const validationError = getResumeFileError(file)
    if (validationError) {
      setFileError(validationError)
      return
    }
    setUploadedFile(file)
  }

  const hasResume =
    sourceMode === 'report'
      ? Boolean(reportId || reportResumeDoc?.document)
      : sourceMode === 'existing'
        ? Boolean(selectedResumeId)
        : Boolean(uploadedFile)

  const isReadyToGenerate =
    hasResume && (jobMode === 'url' ? jobUrl.trim().length > 5 : jobText.trim().length >= 30)

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isReadyToGenerate || generating) return

    setGenerating(true)
    setGenerateError(null)

    try {
      let result: CoverLetter

      if (sourceMode === 'report' && reportId) {
        result = await generateReportCoverLetter(reportId, reportResumeDoc?.document, {
          ...(jobMode === 'url' ? { jdUrl: jobUrl.trim() } : { jdText: jobText.trim() }),
          tone,
          length,
        })
      } else if (sourceMode === 'upload' && uploadedFile) {
        // Upload and parse the resume
        const imported = await importManualResume(uploadedFile)
        if (!imported.resume_id) {
          throw new Error('Could not create a resume from the uploaded file.')
        }
        if (!imported.document) {
          throw new Error('Resume content could not be prepared for generation.')
        }
        // Refresh resumes list in background
        void getManualResumes().then(setResumes)
        result = await generateCoverLetter(imported.resume_id, imported.document, {
          ...(jobMode === 'url' ? { jdUrl: jobUrl.trim() } : { jdText: jobText.trim() }),
          tone,
          length,
        })
      } else {
        // Load the document for the selected existing resume
        const fullResume = await getManualResume(selectedResumeId)
        const targetResumeId = fullResume.resume_id || selectedResumeId
        const targetDocument = fullResume.document

        if (!targetDocument) {
          throw new Error('Resume content could not be prepared for generation.')
        }

        result = await generateCoverLetter(targetResumeId, targetDocument, {
          ...(jobMode === 'url' ? { jdUrl: jobUrl.trim() } : { jdText: jobText.trim() }),
          tone,
          length,
        })
      }

      setGeneratedLetter(result)
    } catch (caught) {
      setGenerateError(caught instanceof Error ? caught.message : 'Could not generate your cover letter. Please try again.')
    } finally {
      setGenerating(false)
    }
  }

  async function handleCopy() {
    if (!generatedLetter) return
    try {
      await navigator.clipboard.writeText(generatedLetter.body)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  function handleDownload(extension: 'txt' | 'md') {
    if (!generatedLetter) return
    const blob = new Blob([generatedLetter.body], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `cover-letter.${extension}`
    anchor.click()
    URL.revokeObjectURL(url)
  }

  async function handleDownloadDocx() {
    if (!generatedLetter) return
    const blob = await coverLetterDocxBlob(generatedLetter.body)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'cover-letter.docx'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  if (authLoading) {
    return (
      <div className="grid place-items-center py-24 text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-500" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="relative min-h-[calc(100vh-10rem)] flex items-center justify-center px-4 py-8">
        <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
          <div className="absolute top-[8%] right-[12%] h-[400px] w-[400px] rounded-full bg-violet-100/35 blur-[120px]" />
          <div className="absolute bottom-[12%] left-[12%] h-[400px] w-[400px] rounded-full bg-brand-100/30 blur-[130px]" />
        </div>

        <section className="w-full max-w-lg rounded-3xl border border-slate-200/80 bg-white/95 p-7 sm:p-9 text-center shadow-xl shadow-slate-200/40 backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-50 text-violet-600 border border-violet-100 shadow-sm shadow-violet-500/10">
            <Mail className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 border border-violet-200/60 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-violet-700 mb-3">
            <Lock className="h-3 w-3 text-violet-500" aria-hidden="true" />
            AI Cover Letter Studio
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Sign in to write a cover letter</h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 max-w-sm mx-auto">
            We tailor each cover letter to your real experience, skills, and the exact job description you are applying for.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/70 p-5 text-left">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Generate tailored cover letters for any job link or description.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Ground content directly in your saved resumes or ATS analysis.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Export interview-ready DOCX and copyable text with one click.</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-violet-600 hover:bg-violet-700 active:bg-violet-800 text-white font-bold text-sm shadow-md shadow-violet-500/20 hover:shadow-lg hover:shadow-violet-500/30 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
            onClick={() => signIn(location.pathname + location.search)}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            <span>Private & encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="relative flex-1">
      {/* Background Glow */}
      <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
        <div className="absolute top-[-10%] right-[-10%] h-[500px] w-[500px] rounded-full bg-violet-200/40 blur-[130px]" />
        <div className="absolute bottom-[-10%] left-[-10%] h-[600px] w-[600px] rounded-full bg-brand-200/40 blur-[140px]" />
      </div>

      <div className="mx-auto max-w-5xl py-4">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800 transition-colors mb-4"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Dashboard
        </Link>

        {/* Header */}
        <header className="mb-8">
          <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-widest text-violet-600 uppercase mb-1.5">
            <Sparkles className="h-3.5 w-3.5" /> AI COVER LETTER STUDIO
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
            Generate a job-tailored cover letter
          </h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600">
            Select a saved resume or upload one, provide the job description, and get a compelling, ready-to-send cover letter.
          </p>
        </header>

        {/* Report Context Banner */}
        {(targetRole || targetCompany || reportId) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-violet-200/80 bg-violet-50/80 p-3.5 sm:px-5 backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-violet-200 text-violet-700 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <p className="text-xs sm:text-sm text-slate-800">
                Tailoring cover letter for{' '}
                <strong className="font-semibold text-violet-900">
                  {targetRole || 'Target Role'}
                </strong>
                {targetCompany && (
                  <>
                    {' '}at{' '}
                    <strong className="font-semibold text-violet-900">
                      {targetCompany}
                    </strong>
                  </>
                )}
                {' '}based on your report.
              </p>
            </div>
            {reportId && (
              <Link
                to={`/report/${reportId}`}
                className="text-xs font-bold text-violet-700 hover:text-violet-900 transition-colors"
              >
                Back to report →
              </Link>
            )}
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Column: Configuration Form */}
          <div className="lg:col-span-5 space-y-6">
            <form onSubmit={handleGenerate} className="space-y-6">
              {/* Step 1: Resume Source */}
              <div className="rounded-3xl border border-white/80 bg-white/70 p-6 backdrop-blur-xl shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">1</span>
                    Resume Source
                  </h2>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs">
                    {(reportResumeDoc || reportResumeLoading || reportId) && (
                      <button
                        type="button"
                        aria-pressed={sourceMode === 'report'}
                        onClick={() => setSourceMode('report')}
                        className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
                          sourceMode === 'report'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        From report
                      </button>
                    )}
                    <button
                      type="button"
                      aria-pressed={sourceMode === 'existing'}
                      onClick={() => setSourceMode('existing')}
                      disabled={resumes.length === 0}
                      className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
                        sourceMode === 'existing'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900 disabled:opacity-40'
                      }`}
                    >
                      Saved ({resumes.length})
                    </button>
                    <button
                      type="button"
                      aria-pressed={sourceMode === 'upload'}
                      onClick={() => setSourceMode('upload')}
                      className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
                        sourceMode === 'upload' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Upload new
                    </button>
                  </div>
                </div>

                {sourceMode === 'report' && (
                  <div className="space-y-3">
                    {reportResumeLoading && !reportResumeDoc && (
                      <p className="text-xs text-slate-500 py-4 text-center">Loading resume from report...</p>
                    )}
                    {reportResumeError && (
                      <div className="p-3 rounded-2xl border border-rose-200 bg-rose-50 text-xs text-rose-700">
                        {reportResumeError}
                      </div>
                    )}
                    {(reportResumeDoc || reportId) && (
                      <div className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-violet-500 bg-violet-50/60 shadow-sm shadow-violet-500/10">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-violet-100 text-violet-600">
                            <FileText className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-sm truncate">
                              {reportResumeDoc?.document?.contact?.full_name
                                ? `${reportResumeDoc.document.contact.full_name}'s resume`
                                : locationState?.candidateName
                                  ? `${locationState.candidateName}'s resume`
                                  : 'Analyzed report resume'}
                            </div>
                            <div className="text-xs text-violet-700 font-medium truncate mt-0.5">
                              {targetRole ? `Aligned to ${targetRole}${targetCompany ? ` at ${targetCompany}` : ''}` : 'Grounded in ATS report'}
                            </div>
                          </div>
                        </div>
                        <Check className="h-4 w-4 text-violet-600 shrink-0" />
                      </div>
                    )}
                  </div>
                )}

                {sourceMode === 'existing' && (
                  <div className="space-y-2">
                    {resumesLoading && (
                      <p className="text-xs text-slate-500 py-4 text-center">Loading your saved resumes...</p>
                    )}
                    {!resumesLoading && resumes.length === 0 && (
                      <div className="text-center py-4">
                        <p className="text-xs text-slate-500">No saved resumes found.</p>
                        <button
                          type="button"
                          onClick={() => setSourceMode('upload')}
                          className="mt-2 text-xs font-bold text-brand-600 hover:underline"
                        >
                          Upload a resume file instead
                        </button>
                      </div>
                    )}
                    {!resumesLoading && resumes.length > 0 && (
                      <div
                        className="max-h-72 overflow-y-auto space-y-2 pr-1.5 focus:outline-none rounded-xl"
                        tabIndex={0}
                        aria-label="Saved resumes"
                      >
                        {resumes.map((resume) => {
                          const isSelected = selectedResumeId === resume.id
                          return (
                            <label
                              key={resume.id}
                              className={`flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                                isSelected
                                  ? 'border-violet-500 bg-violet-50/50 shadow-sm shadow-violet-500/10'
                                  : 'border-slate-200 bg-white/50 hover:bg-white hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <input
                                  type="radio"
                                  name="resume-selection"
                                  value={resume.id}
                                  checked={isSelected}
                                  onChange={() => setSelectedResumeId(resume.id)}
                                  className="sr-only"
                                />
                                <FileText className={`h-4 w-4 shrink-0 ${isSelected ? 'text-violet-600' : 'text-slate-400'}`} />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 truncate">{resume.display_name}</p>
                                  <p className="text-[11px] text-slate-500">Updated {new Date(resume.updated_at).toLocaleDateString()}</p>
                                </div>
                              </div>
                              {isSelected && <Check className="h-4 w-4 text-violet-600 shrink-0" />}
                            </label>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}

                {sourceMode === 'upload' && (
                  <div className="space-y-3">
                    <label className="block">
                      <input
                        type="file"
                        accept={RESUME_FILE_ACCEPT}
                        onChange={(event) => handleFileSelect(event.target.files?.[0] ?? null)}
                        className="block w-full text-xs text-slate-500 file:mr-3 file:rounded-full file:border-0 file:bg-violet-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-violet-700 hover:file:bg-violet-100 transition-colors file:cursor-pointer cursor-pointer border-2 border-dashed border-slate-300 p-4 rounded-2xl bg-white/50 hover:bg-slate-50/50 hover:border-violet-400 focus:outline-none"
                      />
                    </label>
                    <p className="text-[11px] text-slate-500">PDF, DOCX, TXT, or MD. Maximum 10 MB.</p>
                    {fileError && <p className="text-xs font-medium text-rose-700">{fileError}</p>}
                    {uploadedFile && (
                      <p className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
                        <FileCheck className="h-4 w-4" /> Ready: {uploadedFile.name}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Step 2: Job Description */}
              <div className="rounded-3xl border border-white/80 bg-white/70 p-6 backdrop-blur-xl shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">2</span>
                    Target Job
                  </h2>
                  <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100/80 p-0.5 text-xs">
                    <button
                      type="button"
                      aria-pressed={jobMode === 'url'}
                      onClick={() => setJobMode('url')}
                      className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
                        jobMode === 'url' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Job link
                    </button>
                    <button
                      type="button"
                      aria-pressed={jobMode === 'text'}
                      onClick={() => setJobMode('text')}
                      className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
                        jobMode === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Paste text
                    </button>
                  </div>
                </div>

                {jobMode === 'url' ? (
                  <div>
                    <label htmlFor="cover-job-url" className="sr-only">Job posting URL</label>
                    <input
                      id="cover-job-url"
                      type="url"
                      placeholder="https://careers.company.com/job/12345"
                      value={jobUrl}
                      onChange={(event) => setJobUrl(event.target.value)}
                      className="w-full rounded-2xl border-2 border-slate-200 bg-white/70 px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10 transition-all"
                    />
                  </div>
                ) : (
                  <div>
                    <label htmlFor="cover-job-text" className="sr-only">Job description text</label>
                    <textarea
                      id="cover-job-text"
                      rows={5}
                      placeholder="Paste the full job description or responsibilities..."
                      value={jobText}
                      onChange={(event) => setJobText(event.target.value)}
                      className="w-full rounded-2xl border-2 border-slate-200 bg-white/70 p-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-violet-500 focus:bg-white focus:outline-none focus:ring-4 focus:ring-violet-500/10 transition-all resize-y"
                    />
                  </div>
                )}

                {/* Tone & Length */}
                <div className="grid grid-cols-2 gap-4 mt-4">
                  <div>
                    <label htmlFor="cover-tone" className="block text-xs font-semibold text-slate-700 mb-1">Tone</label>
                    <select
                      id="cover-tone"
                      value={tone}
                      onChange={(event) => setTone(event.target.value as ToneOption)}
                      className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs font-medium text-slate-800 focus:border-violet-500 focus:outline-none"
                    >
                      <option value="formal">Formal & Professional</option>
                      <option value="conversational">Modern & Conversational</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cover-length" className="block text-xs font-semibold text-slate-700 mb-1">Length</label>
                    <select
                      id="cover-length"
                      value={length}
                      onChange={(event) => setLength(event.target.value as LengthOption)}
                      className="w-full rounded-xl border border-slate-200 bg-white/80 px-3 py-2 text-xs font-medium text-slate-800 focus:border-violet-500 focus:outline-none"
                    >
                      <option value="short">Short (3-4 paragraphs)</option>
                      <option value="medium">Medium (Standard)</option>
                      <option value="long">Long (Detailed)</option>
                    </select>
                  </div>
                </div>

                {generateError && (
                  <div className="mt-4 rounded-xl bg-rose-50 p-3 text-xs font-medium text-rose-700 flex items-start gap-2" role="alert">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{generateError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!isReadyToGenerate || generating}
                  className="mt-5 w-full inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 font-bold text-white shadow-lg shadow-violet-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-violet-500/40 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
                >
                  {generating ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" /> Generating cover letter...
                    </>
                  ) : generatedLetter ? (
                    <>
                      <Sparkles className="h-4 w-4" /> Regenerate Cover Letter
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Generate Cover Letter
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Letter Document Preview */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-white/80 bg-white/80 p-6 sm:p-8 backdrop-blur-xl shadow-lg shadow-slate-200/50 min-h-[520px] flex flex-col justify-between">
              {generatedLetter ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="flex-1 flex flex-col justify-between"
                >
                  <div>
                    {/* Header with Export Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-5">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900">Your Tailored Cover Letter</h2>
                        <p className="text-xs text-slate-500">Personalize and review before sending.</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopy()}
                          className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all ${
                            copied
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied ? 'Copied to clipboard' : 'Copy text'}
                        </button>
                        <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => void handleDownloadDocx()}
                            className="rounded-lg px-2 py-1 font-semibold text-slate-700 hover:bg-white hover:text-slate-900 transition-all"
                            title="Download Word Document (.docx)"
                          >
                            .docx
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload('txt')}
                            className="rounded-lg px-2 py-1 font-semibold text-slate-700 hover:bg-white hover:text-slate-900 transition-all"
                            title="Download Text (.txt)"
                          >
                            .txt
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload('md')}
                            className="rounded-lg px-2 py-1 font-semibold text-slate-700 hover:bg-white hover:text-slate-900 transition-all"
                            title="Download Markdown (.md)"
                          >
                            .md
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Letter Content Paper Area */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap font-serif">
                      {generatedLetter.body}
                    </div>
                  </div>

                  <p className="mt-4 text-[11px] text-slate-400 text-center">
                    💡 Tip: Proofread the company details and greeting before submitting your application.
                  </p>
                </motion.div>
              ) : (
                <div className="flex flex-col items-center justify-center py-20 text-center my-auto">
                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-violet-50 border border-violet-100 text-violet-500 mb-4">
                    <Mail className="h-8 w-8" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-800">Your cover letter will appear here</h3>
                  <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
                    Select your resume and enter the target job details on the left, then click Generate to craft a tailored letter.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
