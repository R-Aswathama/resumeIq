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
  Lightbulb,
  Lock,
  Mail,
  RefreshCw,
  Send,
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
  const [useVault, setUseVault] = useState(true)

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
          useVault,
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
          useVault,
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
          useVault,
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

  async function handleDownloadPdf() {
    if (!generatedLetter) return
    const { coverLetterPdfBlob } = await import('../components/ResumeEditor/coverLetterPdf')
    const blob = await coverLetterPdfBlob(generatedLetter.body)
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'cover-letter.pdf'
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
          <div className="absolute top-[8%] right-[12%] h-[400px] w-[400px] rounded-full bg-[#ff2d95]/15 blur-[120px]" />
          <div className="absolute bottom-[12%] left-[12%] h-[400px] w-[400px] rounded-full bg-brand-100/30 blur-[130px]" />
        </div>

        <section className="w-full max-w-lg rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-7 sm:p-9 text-center shadow-xl shadow-slate-200/40 dark:shadow-slate-950/60 backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-pink-50 dark:bg-rose-950/60 text-[#ff2d95] dark:text-[#ff2d95] border border-pink-100 dark:border-pink-800/60 shadow-sm shadow-pink-500/10">
            <Mail className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-pink-50 dark:bg-rose-950/60 border border-pink-200/60 dark:border-pink-800/60 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#ff2d95] dark:text-pink-300 mb-3">
            <Lock className="h-3 w-3 text-[#ff2d95] dark:text-pink-400" aria-hidden="true" />
            AI Cover Letter Studio
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">Sign in to write a cover letter</h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
            We tailor each cover letter to your real experience, skills, and the exact job description you are applying for.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-5 text-left">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Generate tailored cover letters for any job link or description.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Ground content directly in your saved resumes or ATS analysis.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Export interview-ready PDF, DOCX, and copyable text with one click.</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-[#ff2d95] hover:bg-pink-600 active:bg-pink-700 text-white font-bold text-sm shadow-md shadow-pink-500/20 hover:shadow-lg hover:shadow-pink-500/30 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
            onClick={() => signIn(location.pathname + location.search)}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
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
        <div className="absolute top-[-10%] right-[-10%] h-[500px] w-[500px] rounded-full bg-[#ff2d95]/15 blur-[130px]" />
        <div className="absolute bottom-[-10%] left-[-10%] h-[600px] w-[600px] rounded-full bg-brand-200/40 blur-[140px]" />
      </div>

      <div className="w-full py-2 sm:py-3">
        {/* Compact Navigation & Header */}
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
            <span className="text-slate-300 dark:text-slate-700">/</span>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#ff2d95] dark:text-pink-400">
              <Sparkles className="h-3 w-3" />
              AI Cover Letter Studio
            </span>
          </div>

          <Link
            to={reportId ? `/outreach?reportId=${reportId}` : '/outreach'}
            state={locationState}
            className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/80 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors"
          >
            <Send className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Recruiter outreach kit →</span>
          </Link>
        </header>

        {/* Page Title & Subtitle */}
        <div className="mb-4">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Generate a job-tailored cover letter
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Select a saved resume or upload one, provide the job description, and get a compelling, ready-to-send cover letter.
          </p>
        </div>

        {/* Report Context Banner */}
        {(targetRole || targetCompany || reportId) && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-pink-200/80 dark:border-pink-900/60 bg-pink-50/80 dark:bg-rose-950/40 p-3 sm:px-4 backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-100 dark:bg-rose-900 text-[#ff2d95] dark:text-pink-300 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                Tailoring cover letter for{' '}
                <strong className="font-semibold text-pink-900 dark:text-pink-300">
                  {targetRole || 'Target Role'}
                </strong>
                {targetCompany && (
                  <>
                    {' '}at{' '}
                    <strong className="font-semibold text-pink-900 dark:text-pink-300">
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
                className="text-xs font-bold text-[#ff2d95] dark:text-pink-400 hover:text-pink-900 dark:hover:text-pink-300 transition-colors"
              >
                Back to report →
              </Link>
            )}
          </div>
        )}

        {/* 3-Column Command Center */}
        <form onSubmit={handleGenerate} className="grid gap-5 lg:grid-cols-12 items-start w-full">
          {/* COLUMN 1: LEFT (Target Job) */}
          <div className="order-1 lg:order-1 lg:col-span-3 space-y-4">
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-4 sm:p-5 backdrop-blur-xl shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#ff2d95]/15 dark:bg-[#ff2d95]/20 text-[11px] font-bold text-[#ff2d95]">1</span>
                  Target Job
                </h2>
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
                  <button
                    type="button"
                    aria-pressed={jobMode === 'url'}
                    onClick={() => setJobMode('url')}
                    className={`min-h-7 rounded-lg px-2.5 py-0.5 text-xs font-semibold transition-all ${
                      jobMode === 'url' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Job link
                  </button>
                  <button
                    type="button"
                    aria-pressed={jobMode === 'text'}
                    onClick={() => setJobMode('text')}
                    className={`min-h-7 rounded-lg px-2.5 py-0.5 text-xs font-semibold transition-all ${
                      jobMode === 'text' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 px-3.5 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#ff2d95] focus:outline-none focus:ring-2 focus:ring-[#ff2d95]/20 transition-all"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="cover-job-text" className="sr-only">Job description text</label>
                  <textarea
                    id="cover-job-text"
                    rows={6}
                    placeholder="Paste the full job description or responsibilities..."
                    value={jobText}
                    onChange={(event) => setJobText(event.target.value)}
                    className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-3 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#ff2d95] focus:outline-none focus:ring-2 focus:ring-[#ff2d95]/20 transition-all resize-y"
                  />
                </div>
              )}

              {/* Tone & Length */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-200/60 dark:border-slate-800/60">
                <div>
                  <label htmlFor="cover-tone" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Tone</label>
                  <select
                    id="cover-tone"
                    value={tone}
                    onChange={(event) => setTone(event.target.value as ToneOption)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-[#ff2d95] focus:outline-none"
                  >
                    <option value="formal">Formal & Professional</option>
                    <option value="conversational">Modern & Conversational</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="cover-length" className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">Length</label>
                  <select
                    id="cover-length"
                    value={length}
                    onChange={(event) => setLength(event.target.value as LengthOption)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-[#ff2d95] focus:outline-none"
                  >
                    <option value="short">Short (3-4 paragraphs)</option>
                    <option value="medium">Medium (Standard)</option>
                    <option value="long">Long (Detailed)</option>
                  </select>
                </div>
              </div>

              {/* Career Vault Story Toggle */}
              <div className="rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 p-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    id="cover-page-use-vault"
                    checked={useVault}
                    onChange={(event) => setUseVault(event.target.checked)}
                    className="mt-0.5 h-3.5 w-3.5 rounded border-rose-300 dark:border-rose-700 text-[#ff2d95] focus:ring-[#ff2d95]"
                  />
                  <div className="grid gap-0.5">
                    <span className="text-[11px] font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                      <span aria-hidden="true">🗄️</span> Weave Career Vault war stories
                    </span>
                    <span className="text-[10px] text-rose-700 dark:text-rose-300/80 leading-tight">
                      Cross-reference your Career Vault master notes to cherry-pick authentic achievements matching this role.
                    </span>
                  </div>
                </label>
              </div>

              {/* Cover Letter Strategy Pro-Tip */}
              <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-slate-50/60 dark:bg-slate-800/30 p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 dark:text-slate-200">
                  <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                  <span>Cover Letter Strategy</span>
                </div>
                <ul className="text-[10px] space-y-1 text-slate-500 dark:text-slate-400 list-disc list-inside">
                  <li>Align the hook to the company's core mission.</li>
                  <li>Spotlight 2-3 quantified wins from your real work.</li>
                  <li>Keep it crisp and under 400 words for recruiters.</li>
                </ul>
              </div>
            </div>
          </div>

          {/* COLUMN 2: MIDDLE (Generated Data Canvas) */}
          <div className="order-3 lg:order-2 lg:col-span-6 space-y-4">
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-5 sm:p-6 backdrop-blur-xl shadow-lg shadow-slate-200/40 dark:shadow-slate-950/40 min-h-[540px] flex flex-col justify-between">
              {generatedLetter ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="flex-1 flex flex-col justify-between"
                >
                  <div>
                    {/* Header with Export Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3.5 mb-4">
                      <div>
                        <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">Your Tailored Cover Letter</h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">Personalize and review before sending.</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopy()}
                          className={`inline-flex min-h-8 items-center gap-1.5 rounded-xl border px-3 py-1 text-xs font-bold transition-all ${
                            copied
                              ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                          }`}
                        >
                          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                          {copied ? 'Copied to clipboard' : 'Copy text'}
                        </button>
                        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-0.5 text-xs">
                          <button
                            type="button"
                            onClick={() => void handleDownloadPdf()}
                            className="rounded-lg px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-all"
                            title="Download PDF (.pdf)"
                          >
                            .pdf
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDownloadDocx()}
                            className="rounded-lg px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-all"
                            title="Download Word Document (.docx)"
                          >
                            .docx
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload('txt')}
                            className="rounded-lg px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-all"
                            title="Download Text (.txt)"
                          >
                            .txt
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownload('md')}
                            className="rounded-lg px-2 py-0.5 font-semibold text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white transition-all"
                            title="Download Markdown (.md)"
                          >
                            .md
                          </button>
                        </div>
                      </div>
                    </div>

                    {generatedLetter.vault_story_used && (
                      <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-rose-200/80 dark:border-rose-800/70 bg-gradient-to-r from-rose-50/80 via-pink-50/50 to-rose-50/80 dark:from-rose-950/40 dark:via-pink-950/30 dark:to-rose-950/40 p-3 text-xs text-rose-900 dark:text-rose-200 shadow-sm">
                        <span className="text-base select-none" aria-hidden="true">🗄️</span>
                        <div className="min-w-0">
                          <span className="font-semibold text-rose-800 dark:text-rose-300">Enhanced with Career Vault Story:</span>
                          <p className="mt-0.5 text-slate-700 dark:text-slate-300 italic">"{generatedLetter.vault_story_used}"</p>
                        </div>
                      </div>
                    )}

                    {/* Letter Content Paper Area */}
                    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/80 p-5 sm:p-6 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap font-serif">
                      {generatedLetter.body}
                    </div>
                  </div>

                  <div className="mt-5 space-y-3 pt-3 border-t border-slate-200/60 dark:border-slate-800/60">
                    <button
                      type="submit"
                      disabled={!isReadyToGenerate || generating}
                      className="w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff2d95] via-pink-600 to-[#ff2d95] px-6 py-2.5 font-bold text-xs sm:text-sm text-white shadow-md shadow-pink-500/20 transition-all hover:scale-[1.01] hover:shadow-lg hover:shadow-pink-500/30 focus:outline-none focus:ring-2 focus:ring-pink-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
                    >
                      {generating ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" /> Generating cover letter...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" /> Regenerate Cover Letter
                        </>
                      )}
                    </button>

                    {generateError && (
                      <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 p-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2" role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{generateError}</span>
                      </div>
                    )}

                    <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 text-center">
                      <Lightbulb className="h-3 w-3 text-amber-500 shrink-0" />
                      <span>Tip: Proofread the company details and greeting before submitting your application.</span>
                    </p>
                  </div>
                </motion.div>
              ) : (
                <div className="flex flex-col items-center justify-center py-10 sm:py-16 text-center my-auto">
                  <div className="flex h-14 w-14 items-center justify-center rounded-3xl bg-pink-50 dark:bg-rose-950/60 border border-pink-100 dark:border-pink-900/60 text-[#ff2d95] mb-4 shadow-sm shadow-pink-500/10">
                    <Mail className="h-7 w-7" />
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-200">Your cover letter will appear here</h3>
                  <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Select your resume on the right and enter the target job details on the left, then click Generate to craft a tailored letter.
                  </p>

                  <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-2.5 w-full max-w-md text-left">
                    <div className="p-3 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                      <div className="text-[10px] font-bold text-[#ff2d95]">01 Opening Hook</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">Aligned to role & team.</div>
                    </div>
                    <div className="p-3 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                      <div className="text-[10px] font-bold text-[#ff2d95]">02 Real Metrics</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">Career Vault war stories.</div>
                    </div>
                    <div className="p-3 rounded-2xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40">
                      <div className="text-[10px] font-bold text-[#ff2d95]">03 1-Click Export</div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">PDF, Word, TXT, MD.</div>
                    </div>
                  </div>

                  <div className="mt-6 w-full max-w-sm space-y-2">
                    <button
                      type="submit"
                      disabled={!isReadyToGenerate || generating}
                      className="w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#ff2d95] via-pink-600 to-[#ff2d95] px-6 py-2.5 font-bold text-xs sm:text-sm text-white shadow-lg shadow-pink-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-pink-500/40 focus:outline-none focus:ring-2 focus:ring-pink-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
                    >
                      {generating ? (
                        <>
                          <RefreshCw className="h-4 w-4 animate-spin" /> Generating cover letter...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" /> Generate Cover Letter
                        </>
                      )}
                    </button>

                    {generateError && (
                      <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 p-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2" role="alert">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span>{generateError}</span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* COLUMN 3: RIGHT (Resume Selection) */}
          <div className="order-2 lg:order-3 lg:col-span-3 space-y-4">
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-4 sm:p-5 backdrop-blur-xl shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#ff2d95]/15 dark:bg-[#ff2d95]/20 text-[11px] font-bold text-[#ff2d95]">2</span>
                  Resume Source
                </h2>
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
                  {(reportResumeDoc || reportResumeLoading || reportId) && (
                    <button
                      type="button"
                      aria-pressed={sourceMode === 'report'}
                      onClick={() => setSourceMode('report')}
                      className={`min-h-7 rounded-lg px-2 py-0.5 text-xs font-semibold transition-all ${
                        sourceMode === 'report'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    className={`min-h-7 rounded-lg px-2 py-0.5 text-xs font-semibold transition-all ${
                      sourceMode === 'existing'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white disabled:opacity-40'
                    }`}
                  >
                    Saved ({resumes.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={sourceMode === 'upload'}
                    onClick={() => setSourceMode('upload')}
                    className={`min-h-7 rounded-lg px-2 py-0.5 text-xs font-semibold transition-all ${
                      sourceMode === 'upload' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Upload new
                  </button>
                </div>
              </div>

              {sourceMode === 'report' && (
                <div className="space-y-3">
                  {reportResumeLoading && !reportResumeDoc && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">Loading resume from report...</p>
                  )}
                  {reportResumeError && (
                    <div className="p-3 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 text-xs text-rose-700 dark:text-rose-300">
                      {reportResumeError}
                    </div>
                  )}
                  {(reportResumeDoc || reportId) && (
                    <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-[#ff2d95]/60 bg-[#ff2d95]/10 dark:bg-[#ff2d95]/15 shadow-sm shadow-pink-500/10">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ff2d95]/20 dark:bg-[#ff2d95]/25 text-[#ff2d95]">
                          <FileText className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white text-xs truncate">
                            {reportResumeDoc?.document?.contact?.full_name
                              ? `${reportResumeDoc.document.contact.full_name}'s resume`
                              : locationState?.candidateName
                                ? `${locationState.candidateName}'s resume`
                                : 'Analyzed report resume'}
                          </div>
                          <div className="text-[11px] text-[#ff2d95] font-medium truncate mt-0.5">
                            {targetRole ? `Aligned to ${targetRole}${targetCompany ? ` at ${targetCompany}` : ''}` : 'Grounded in ATS report'}
                          </div>
                        </div>
                      </div>
                      <Check className="h-4 w-4 text-[#ff2d95] shrink-0" />
                    </div>
                  )}
                </div>
              )}

              {sourceMode === 'existing' && (
                <div className="space-y-2">
                  {resumesLoading && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">Loading your saved resumes...</p>
                  )}
                  {!resumesLoading && resumes.length === 0 && (
                    <div className="text-center py-4">
                      <p className="text-xs text-slate-500 dark:text-slate-400">No saved resumes found.</p>
                      <button
                        type="button"
                        onClick={() => setSourceMode('upload')}
                        className="mt-2 text-xs font-bold text-brand-600 dark:text-brand-400 hover:underline"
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
                            className={`flex items-center justify-between gap-2.5 p-2.5 rounded-2xl border cursor-pointer transition-all ${
                              isSelected
                                ? 'border-[#ff2d95] bg-[#ff2d95]/10 dark:bg-[#ff2d95]/15 shadow-sm shadow-pink-500/10'
                                : 'border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <input
                                type="radio"
                                name="resume-selection"
                                value={resume.id}
                                checked={isSelected}
                                onChange={() => setSelectedResumeId(resume.id)}
                                className="sr-only"
                              />
                              <FileText className={`h-4 w-4 shrink-0 ${isSelected ? 'text-[#ff2d95]' : 'text-slate-400'}`} />
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{resume.display_name}</p>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400">Updated {new Date(resume.updated_at).toLocaleDateString()}</p>
                              </div>
                            </div>
                            {isSelected && <Check className="h-4 w-4 text-[#ff2d95] shrink-0" />}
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
                      className="block w-full text-xs text-slate-500 dark:text-slate-400 file:mr-2.5 file:rounded-full file:border-0 file:bg-rose-50 dark:file:bg-rose-950/80 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-rose-700 dark:file:text-rose-300 hover:file:bg-rose-100 dark:hover:file:bg-rose-900/60 transition-colors file:cursor-pointer cursor-pointer border-2 border-dashed border-slate-300 dark:border-slate-700 p-3 rounded-2xl bg-white/50 dark:bg-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800 hover:border-[#ff2d95]/60 dark:hover:border-[#ff2d95] focus:outline-none"
                    />
                  </label>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">PDF, DOCX, TXT, or MD. Maximum 10 MB.</p>
                  {fileError && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{fileError}</p>}
                  {uploadedFile && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                      <FileCheck className="h-4 w-4" /> Ready: {uploadedFile.name}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Quick Outreach Link & Security reassurance */}
            <div className="rounded-2xl border border-slate-200/60 dark:border-slate-800/60 bg-slate-50/60 dark:bg-slate-800/30 p-3 space-y-2">
              <Link
                to={reportId ? `/outreach?reportId=${reportId}` : '/outreach'}
                state={locationState}
                className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-[#ff2d95] dark:hover:text-pink-400 transition-colors"
              >
                <span>Direct recruiter pitches</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <div className="flex items-center gap-1.5 text-[10px] text-slate-400 dark:text-slate-500 border-t border-slate-200/60 dark:border-slate-800/60 pt-2">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                <span>Private & encrypted career workspace</span>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
