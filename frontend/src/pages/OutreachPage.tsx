import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck,
  FileText,
  Lightbulb,
  Lock,
  Mail,
  RefreshCw,
  Scissors,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
  UserCheck,
  Users,
} from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import {
  generateOutreach,
  generateReportOutreach,
  getManualResume,
  getManualResumes,
  getResumeDocument,
  importManualResume,
} from '../api/client'
import { clearFlow, startFlow } from '../api/tracing'
import { getAnalysisJdContext } from '../analysisJdStorage'
import { resolveJdUrlFallback, type JdUrlFallbackInfo } from '../jobUrlFallback'
import JdUrlFallbackBanner from '../components/JdUrlFallbackBanner'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import type { ManualResumeSummary, OutreachKit, ResumeEditorDocument } from '../types'

type ResumeSourceMode = 'report' | 'existing' | 'upload'
type JobInputMode = 'url' | 'text'
type RecipientPersona = 'recruiter' | 'hiring_manager' | 'alumni_peer'
type ActiveTab = 'linkedin_note' | 'linkedin_inmail' | 'cold_email' | 'follow_up'

function applyReplacements(text: string, comp: string): string {
  let res = text
  if (comp.trim()) {
    res = res
      .replace(/\[Company\]/gi, comp.trim())
      .replace(/\[Target Company\]/gi, comp.trim())
  }
  return res
}

function findPlaceholders(text: string): string[] {
  const matches = text.match(/\[[A-Za-z0-9_\s/-]+\]/g)
  return matches ? Array.from(new Set(matches)) : []
}

function autoTrimToLimit(text: string, limit = 300): string {
  if (text.length <= limit) return text
  const trimmed = text.trim()
  if (trimmed.length <= limit) return trimmed
  const sub = trimmed.slice(0, limit)
  const lastPunct = Math.max(sub.lastIndexOf('.'), sub.lastIndexOf('!'), sub.lastIndexOf('?'))
  if (lastPunct > limit - 60) {
    return sub.slice(0, lastPunct + 1).trim()
  }
  const lastSpace = sub.lastIndexOf(' ')
  if (lastSpace > limit - 30) {
    return sub.slice(0, lastSpace).trim()
  }
  return sub
}

export default function OutreachPage() {
  const { user, status: _authStatus, loading: authLoading, signIn } = useAuth()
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
  const initialCompany =
    locationState?.targetCompany ||
    searchParams.get('company') ||
    searchParams.get('targetCompany') ||
    ''
  const initialRole =
    locationState?.targetRole ||
    searchParams.get('role') ||
    searchParams.get('targetRole') ||
    ''

  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [resumesLoading, setResumesLoading] = useState(true)

  const [reportResumeDoc, setReportResumeDoc] = useState<ResumeEditorDocument | null>(null)
  const [reportResumeLoading, setReportResumeLoading] = useState(Boolean(reportId))

  // Step 1: Resume selection
  const [sourceMode, setSourceMode] = useState<ResumeSourceMode>(reportId ? 'report' : 'existing')
  const [selectedResumeId, setSelectedResumeId] = useState<string>('')
  const [uploadedFile, setUploadedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)

  // Step 2: Target & Recruiter info
  const jobTextRef = useRef<HTMLTextAreaElement>(null)
  const [company, setCompany] = useState(initialCompany)
  const [role, setRole] = useState(initialRole)
  const [jobMode, setJobMode] = useState<JobInputMode>('url')
  const [jobUrl, setJobUrl] = useState('')
  const [jobText, setJobText] = useState('')
  const [urlFallback, setUrlFallback] = useState<JdUrlFallbackInfo | null>(null)
  const [recipientRole, setRecipientRole] = useState<RecipientPersona>('recruiter')
  const [useVault, setUseVault] = useState(true)

  // Step 3: Generation & Output
  const [generating, setGenerating] = useState(false)
  const [generateError, setGenerateError] = useState<string | null>(null)
  const [outreachKit, setOutreachKit] = useState<OutreachKit | null>(null)
  const [activeTab, setActiveTab] = useState<ActiveTab>('linkedin_note')
  const [isEditing, setIsEditing] = useState(false)

  // Editable output state for adjustments
  const [customNote, setCustomNote] = useState('')
  const [customInmail, setCustomInmail] = useState('')
  const [customSubject, setCustomSubject] = useState('')
  const [customEmail, setCustomEmail] = useState('')
  const [customFollowUp, setCustomFollowUp] = useState('')

  // Copy state
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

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

  // Load report's linked resume document if reportId is provided
  useEffect(() => {
    if (!reportId || !user) {
      setReportResumeLoading(false)
      return
    }

    let active = true
    setReportResumeLoading(true)

    getResumeDocument(reportId)
      .then((doc) => {
        if (active) {
          setReportResumeDoc(doc)
          setReportResumeLoading(false)
        }
      })
      .catch(() => {
        if (active) {
          setReportResumeLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [reportId, user])

  // Load user's saved resumes
  useEffect(() => {
    if (!user) {
      setResumesLoading(false)
      return
    }

    let active = true
    setResumesLoading(true)

    getManualResumes()
      .then((data) => {
        if (active) {
          setResumes(data)
          const initialResumeId = searchParams.get('resumeId')
          if (data.length > 0) {
            if (initialResumeId && data.some((r) => r.id === initialResumeId)) {
              setSelectedResumeId(initialResumeId)
              setSourceMode('existing')
            } else if (!selectedResumeId) {
              setSelectedResumeId(data[0].id)
            }
          }
          setResumesLoading(false)
        }
      })
      .catch(() => {
        if (active) {
          setResumesLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [user, selectedResumeId])

  // When kit is generated, populate the editable views
  useEffect(() => {
    if (outreachKit) {
      setCustomNote(outreachKit.linkedin_connection_note)
      setCustomInmail(outreachKit.linkedin_inmail)
      setCustomSubject(outreachKit.email_subject)
      setCustomEmail(outreachKit.cold_email_body)
      setCustomFollowUp(outreachKit.follow_up_email_body)
    }
  }, [outreachKit])

  // Computed live formatted strings
  const activeNote = applyReplacements(customNote, company)
  const activeInmail = applyReplacements(customInmail, company)
  const activeSubject = applyReplacements(customSubject, company)
  const activeEmail = applyReplacements(customEmail, company)
  const activeFollowUp = applyReplacements(customFollowUp, company)

  const activeDisplayText =
    activeTab === 'linkedin_note'
      ? activeNote
      : activeTab === 'linkedin_inmail'
      ? activeInmail
      : activeTab === 'cold_email'
      ? activeEmail
      : activeFollowUp

  const remainingPlaceholders = findPlaceholders(activeDisplayText)

  const isReadyToGenerate =
    (sourceMode === 'report' ? Boolean(reportResumeDoc || reportId) : sourceMode === 'existing' ? Boolean(selectedResumeId) : Boolean(uploadedFile)) &&
    (jobMode === 'url' ? jobUrl.trim().length > 5 : jobText.trim().length >= 30)

  const handleGenerate = async (e: FormEvent) => {
    e.preventDefault()
    setGenerateError(null)

    if (jobMode === 'url' && !jobUrl.trim()) {
      setGenerateError('Please enter a valid job posting URL.')
      return
    }
    if (jobMode === 'text' && (!jobText.trim() || jobText.trim().length < 30)) {
      setGenerateError('Job description text must be at least 30 characters.')
      return
    }

    setGenerating(true)
    const flowId = startFlow('outreach')

    try {
      let result: OutreachKit

      if (sourceMode === 'report' && reportId) {
        result = await generateReportOutreach(reportId, reportResumeDoc?.document, {
          jdText: jobMode === 'text' ? jobText.trim() : undefined,
          jdUrl: jobMode === 'url' ? jobUrl.trim() : undefined,
          recipientRole,
          useVault,
        })
      } else if (sourceMode === 'upload' && uploadedFile) {
        const imported = await importManualResume(uploadedFile)
        if (!imported.resume_id) {
          throw new Error('Could not create a resume from the uploaded file.')
        }
        if (!imported.document) {
          throw new Error('Resume content could not be prepared for generation.')
        }
        void getManualResumes().then(setResumes)
        result = await generateOutreach(imported.resume_id, imported.document, {
          jdText: jobMode === 'text' ? jobText.trim() : undefined,
          jdUrl: jobMode === 'url' ? jobUrl.trim() : undefined,
          recipientRole,
          useVault,
        })
      } else if (sourceMode === 'existing' && selectedResumeId) {
        const fullResume = await getManualResume(selectedResumeId)
        const targetResumeId = fullResume.resume_id || selectedResumeId
        const targetDocument = fullResume.document

        if (!targetDocument) {
          throw new Error('Resume content could not be prepared for generation.')
        }

        result = await generateOutreach(targetResumeId, targetDocument, {
          jdText: jobMode === 'text' ? jobText.trim() : undefined,
          jdUrl: jobMode === 'url' ? jobUrl.trim() : undefined,
          recipientRole,
          useVault,
        })
      } else {
        throw new Error('Please select or upload a resume.')
      }

      setOutreachKit(result)
    } catch (err: unknown) {
      if (jobMode === 'url') {
        const fallback = resolveJdUrlFallback(err, jobUrl)
        if (fallback) {
          setUrlFallback(fallback)
          setJobMode('text')
          if (!company.trim() && fallback.company) setCompany(fallback.company)
          if (!role.trim() && fallback.role) setRole(fallback.role)
          setGenerateError(null)
          window.setTimeout(() => jobTextRef.current?.focus(), 0)
          return
        }
      }
      const msg = err instanceof Error ? err.message : 'Could not generate outreach kit right now.'
      setGenerateError(msg)
    } finally {
      setGenerating(false)
      clearFlow(flowId)
    }
  }

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  const handleAutoTrimNote = () => {
    const trimmed = autoTrimToLimit(customNote, 300)
    setCustomNote(trimmed)
  }

  // Pre-formatted LinkedIn search URL
  const targetCompanyClean = company.trim()
  const targetRoleClean = role.trim()
  const linkedinSearchKeywords =
    outreachKit?.search_query_linkedin ||
    `recruiter ${targetCompanyClean || 'tech'} ${targetRoleClean || ''}`.trim()
  const linkedinSearchUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
    linkedinSearchKeywords,
  )}`

  // Gmail launch URL
  const gmailSubject = encodeURIComponent(activeSubject)
  const gmailBody = encodeURIComponent(activeTab === 'follow_up' ? activeFollowUp : activeEmail)
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&su=${gmailSubject}&body=${gmailBody}`
  const mailtoUrl = `mailto:?subject=${gmailSubject}&body=${gmailBody}`

  // Auth Guard
  if (authLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-brand-600 dark:text-brand-400" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="relative min-h-[calc(100dvh-10rem)] flex items-center justify-center px-4 py-8">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-7 sm:p-9 text-center shadow-sm dark:shadow-none">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 dark:bg-zinc-800 text-brand-600 dark:text-brand-400 border border-brand-100 dark:border-zinc-700">
            <Send className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 dark:bg-zinc-800 border border-brand-200/60 dark:border-zinc-700 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-zinc-300 mb-3">
            <Lock className="h-3 w-3 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            Recruiter Outreach Studio
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Sign in for Recruiter Outreach
          </h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-zinc-400 max-w-sm mx-auto">
            Generate tailored LinkedIn connection notes, InMails, and cold emails proven to convert.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 p-5 text-left">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Generate punchy notes under LinkedIn's strict 300-character limit.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Ground hooks directly in your saved resumes and verified achievements.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Open directly in Gmail or copy clean formatted pitches with one click.</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-slate-900 hover:bg-brand-600 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            onClick={() => signIn(location.pathname + location.search)}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
            <span>Private & encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

  const personaLabel =
    recipientRole === 'alumni_peer'
      ? 'Alumni / Peer'
      : recipientRole === 'hiring_manager'
      ? 'Hiring Manager'
      : 'In-House Recruiter'

  return (
    <div className="relative flex-1">
      <div className="w-full py-2 sm:py-3">
        {/* Compact Top Navigation & Breadcrumbs */}
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Dashboard
            </Link>
            <span className="text-slate-300 dark:text-zinc-700">/</span>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
              <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
              <span>Recruiter Outreach Studio</span>
            </div>
          </div>
          <Link
            to={reportId ? `/cover-letter?reportId=${reportId}` : '/cover-letter'}
            state={locationState}
            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-zinc-700 bg-rose-50/70 dark:bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-rose-800 dark:text-zinc-200 hover:bg-rose-100 dark:hover:bg-zinc-800 transition-colors"
          >
            <Mail className="h-3.5 w-3.5 text-rose-600 dark:text-rose-400" />
            AI Cover Letter Studio →
          </Link>
        </header>

        {/* Compact Title Strip */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Direct pitches that get read in 20 seconds.
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Skip the job board black hole with punchy LinkedIn notes, recruiter InMails, and cold emails.
            </p>
          </div>
          {(role || company) && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 px-3 py-1 text-xs text-slate-800 dark:text-zinc-200">
              <Sparkles className="h-3 w-3 text-brand-600 dark:text-brand-400" />
              Targeting: <strong>{role || 'Role'}</strong> {company ? `at ${company}` : ''}
            </span>
          )}
        </div>

        {/* 2-Panel Layout: Inputs Panel (Left) & Outreach Suite Canvas (Right) */}
        <form onSubmit={handleGenerate} className="grid gap-6 lg:grid-cols-12 items-start w-full">
          {/* ======================================================== */}
          {/* LEFT PANEL: INPUTS & CONTROLS (col-span-12 lg:col-span-5) */}
          {/* ======================================================== */}
          <div className="lg:col-span-5 space-y-4">
            {/* Step 1: Source Resume Card */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-4 sm:p-5 backdrop-blur-xl shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-500/15 text-[11px] font-bold text-brand-600 dark:text-brand-400">1</span>
                  Source Resume
                </span>
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
                  {reportId && (
                    <button
                      type="button"
                      onClick={() => setSourceMode('report')}
                      className={`min-h-7 rounded-lg px-2.5 py-0.5 text-xs font-semibold transition-all ${
                        sourceMode === 'report' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      Report
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSourceMode('existing')}
                    className={`min-h-7 rounded-lg px-2.5 py-0.5 text-xs font-semibold transition-all ${
                      sourceMode === 'existing' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Saved ({resumes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceMode('upload')}
                    className={`min-h-7 rounded-lg px-2.5 py-0.5 text-xs font-semibold transition-all ${
                      sourceMode === 'upload' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Upload new
                  </button>
                </div>
              </div>

              {sourceMode === 'existing' && (
                <div className="relative">
                  <select
                    id="outreach-source-resume"
                    value={selectedResumeId}
                    onChange={(e) => setSelectedResumeId(e.target.value)}
                    className="w-full appearance-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 py-2.5 pl-9 pr-8 text-xs font-semibold text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none shadow-sm cursor-pointer"
                    aria-label="Select Source Resume"
                  >
                    {resumes.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.display_name || r.full_name || 'Untitled Resume'}
                      </option>
                    ))}
                  </select>
                  <FileText className="pointer-events-none absolute left-2.5 top-3 h-4 w-4 text-brand-600 dark:text-brand-400" />
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-3 h-4 w-4 text-slate-400" />
                </div>
              )}

              {sourceMode === 'report' && (
                <div className="flex items-center justify-between gap-2 rounded-2xl border border-brand-200 bg-brand-50/70 dark:border-brand-800/60 dark:bg-brand-950/40 p-3 text-xs font-semibold text-brand-900 dark:text-brand-300">
                  <div className="flex items-center gap-2 truncate">
                    <FileCheck className="h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" />
                    <span className="truncate">{locationState?.candidateName ? `${locationState.candidateName}'s resume` : 'Active report resume'}</span>
                  </div>
                  <Check className="h-4 w-4 text-brand-600 shrink-0" />
                </div>
              )}

              {sourceMode === 'upload' && (
                <div>
                  <label className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white/50 dark:bg-slate-800/40 p-3 text-xs font-medium text-slate-600 dark:text-slate-400 hover:border-brand-500 cursor-pointer">
                    <Upload className="h-4 w-4 text-slate-400" />
                    <span>{uploadedFile ? uploadedFile.name : 'Choose PDF or DOCX file'}</span>
                    <input
                      type="file"
                      accept={RESUME_FILE_ACCEPT}
                      onChange={(e) => {
                        const file = e.target.files?.[0] || null
                        setFileError(file ? getResumeFileError(file) : null)
                        setUploadedFile(file)
                      }}
                      className="sr-only"
                    />
                  </label>
                  {fileError && <p className="mt-1.5 text-xs text-rose-600">{fileError}</p>}
                </div>
              )}
            </div>

            {/* Step 2: Target Opportunity Card */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-4 sm:p-5 backdrop-blur-xl shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-500/15 text-[11px] font-bold text-brand-600 dark:text-brand-400">2</span>
                  Target Opportunity
                </span>
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
                  <button
                    type="button"
                    aria-pressed={jobMode === 'url'}
                    onClick={() => {
                      setJobMode('url')
                      setUrlFallback(null)
                    }}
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

              {jobMode === 'text' && urlFallback && (
                <JdUrlFallbackBanner
                  fallback={urlFallback}
                  compact
                  onPasteText={(pasted) => {
                    setJobText(pasted)
                    setGenerateError(null)
                    window.setTimeout(() => jobTextRef.current?.focus(), 0)
                  }}
                  onTryUrlAgain={() => {
                    setJobMode('url')
                    setUrlFallback(null)
                  }}
                />
              )}

              <div>
                <label htmlFor="outreach-job-desc" className="sr-only">
                  Job Description
                </label>
                {jobMode === 'url' ? (
                  <input
                    id="outreach-job-desc"
                    type="url"
                    value={jobUrl}
                    onChange={(e) => setJobUrl(e.target.value)}
                    placeholder="https://jobs.lever.co/company/..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
                  />
                ) : (
                  <textarea
                    ref={jobTextRef}
                    id="outreach-job-desc"
                    rows={4}
                    value={jobText}
                    onChange={(e) => setJobText(e.target.value)}
                    placeholder="Paste core requirements and tech stack..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-900/90 p-3 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-brand-500 focus:outline-none resize-none"
                  />
                )}
              </div>
            </div>

            {/* Step 3: Recipient Persona */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-4 sm:p-5 backdrop-blur-xl shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-500/15 text-[11px] font-bold text-brand-600 dark:text-brand-400">3</span>
                  Recipient Persona
                </span>
                <a
                  href={linkedinSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-6 items-center gap-1 text-[11px] font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 transition-colors"
                >
                  <span>Find on LinkedIn</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {[
                  { id: 'recruiter', label: 'In-House Recruiter', desc: 'Focuses on YOE & skill match', icon: Users },
                  { id: 'hiring_manager', label: 'Hiring Manager', desc: 'Focuses on team impact & depth', icon: UserCheck },
                  { id: 'alumni_peer', label: 'Alumni / Peer', desc: 'Warm, collaborative connection', icon: Sparkles },
                ].map((p) => {
                  const isSelected = recipientRole === p.id
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setRecipientRole(p.id as RecipientPersona)}
                      className={`flex items-start gap-2.5 p-2.5 rounded-2xl border text-left transition-[transform,background-color,border-color,box-shadow] duration-150 ease-out active:scale-[0.98] ${
                        p.id === 'alumni_peer' ? 'sm:col-span-2' : ''
                      } ${
                        isSelected
                          ? 'border-brand-500 bg-brand-50/80 dark:bg-brand-950/50 text-brand-950 dark:text-brand-200 shadow-sm ring-1 ring-brand-500/20'
                          : 'border-slate-200 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                      }`}
                    >
                      <p.icon className={`h-4 w-4 shrink-0 mt-0.5 ${isSelected ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{p.label}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{p.desc}</div>
                      </div>
                    </button>
                  )
                })}
              </div>

              {/* Career Vault Option */}
              <div className="border-t border-slate-200/60 dark:border-slate-800/60 pt-3">
                <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useVault}
                    onChange={(e) => setUseVault(e.target.checked)}
                    className="h-3.5 w-3.5 mt-0.5 rounded border-slate-300 dark:border-slate-700 text-brand-600 focus:ring-brand-500"
                  />
                  <div>
                    <span className="text-[11px] font-semibold leading-tight block text-slate-900 dark:text-white">
                      Weave in quantified achievements from Career Vault
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight block mt-0.5">
                      Pulls validated metrics from your Career Vault notes.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Primary Action Button & Error */}
            <div className="space-y-2">
              <button
                type="submit"
                disabled={!isReadyToGenerate || generating}
                className="w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-slate-900 hover:bg-brand-600 px-6 py-2.5 font-bold text-xs sm:text-sm text-white shadow-xs transition-colors duration-150 ease-out active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {generating ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" /> Synthesizing high-converting pitch...
                  </>
                ) : outreachKit ? (
                  <>
                    <Sparkles className="h-4 w-4" /> Regenerate Outreach Suite
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Generate Recruiter Outreach Suite
                  </>
                )}
              </button>

              {generateError && (
                <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 p-2.5 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-1.5" role="alert">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{generateError}</span>
                </div>
              )}

              {!isReadyToGenerate && !outreachKit && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
                  Select a resume and enter target role or job link to activate.
                </p>
              )}
            </div>
          </div>

          {/* ======================================================== */}
          {/* RIGHT PANEL: OUTREACH SUITE CANVAS (col-span-12 lg:col-span-7) */}
          {/* ======================================================== */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-5 sm:p-7 backdrop-blur-xl shadow-lg shadow-slate-200/40 dark:shadow-slate-950/40 min-h-[580px] lg:min-h-[700px] flex flex-col justify-between">
              {outreachKit ? (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
                  className="flex-1 flex flex-col justify-between space-y-3.5"
                >
                  <div>
                    {/* Presets Segmented Bar & Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                      <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
                        {[
                          { id: 'linkedin_note', label: 'LinkedIn Note (<300)' },
                          { id: 'linkedin_inmail', label: 'LinkedIn InMail' },
                          { id: 'cold_email', label: 'Cold Email' },
                          { id: 'follow_up', label: 'Day 4 Follow-Up' },
                        ].map((tab) => {
                          const isActive = activeTab === tab.id
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setActiveTab(tab.id as ActiveTab)}
                              className={`relative min-h-7 rounded-lg px-2.5 py-1 font-semibold transition-colors active:scale-[0.97] ${
                                isActive
                                  ? 'text-brand-700 dark:text-brand-300'
                                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              {isActive && (
                                <motion.div
                                  layoutId="outreachTabPill"
                                  className="absolute inset-0 rounded-lg bg-white dark:bg-slate-900 shadow-sm"
                                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                                />
                              )}
                              <span className="relative z-10">{tab.label}</span>
                            </button>
                          )
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setIsEditing(!isEditing)}
                          className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all"
                        >
                          {isEditing ? (
                            <>
                              <Eye className="h-3 w-3 text-brand-600 dark:text-brand-400" />
                              <span>Preview</span>
                            </>
                          ) : (
                            <>
                              <Edit3 className="h-3 w-3 text-slate-500" />
                              <span>Edit</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Career Vault Story Badge */}
                    {outreachKit.vault_story_used && (
                      <div className="my-2.5 flex items-start gap-2 rounded-xl border border-brand-200/80 dark:border-brand-800/70 bg-brand-50/70 dark:bg-brand-950/30 p-2 text-xs text-brand-900 dark:text-brand-200">
                        <span className="text-sm select-none" aria-hidden="true">🗄️</span>
                        <div className="min-w-0">
                          <span className="font-semibold text-brand-800 dark:text-brand-300">Vault War Story:</span>
                          <span className="ml-1 text-slate-700 dark:text-slate-300 italic">"{outreachKit.vault_story_used}"</span>
                        </div>
                      </div>
                    )}

                    {/* Placeholder Warning */}
                    {remainingPlaceholders.length > 0 && (
                      <div className="mb-2.5 flex items-center gap-1.5 rounded-xl border border-amber-200/80 bg-amber-50/90 dark:border-amber-900/60 dark:bg-amber-950/40 p-2 text-xs text-amber-900 dark:text-amber-300">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>
                          <strong>Placeholder detected:</strong> {remainingPlaceholders.join(', ')}. Fill in name on the left or edit before sending.
                        </span>
                      </div>
                    )}

                    {/* Preset 1: LinkedIn Connection Note */}
                    {activeTab === 'linkedin_note' && (
                      <div className="space-y-3 pt-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">
                            LinkedIn Connection Request Note
                          </span>
                          <div className="flex items-center gap-2">
                            {activeNote.length > 300 && (
                              <button
                                type="button"
                                onClick={handleAutoTrimNote}
                                className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300"
                              >
                                <Scissors className="h-3 w-3" />
                                <span>Auto-trim to 300</span>
                              </button>
                            )}
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                activeNote.length > 300
                                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                  : activeNote.length > 270
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              }`}
                            >
                              {activeNote.length} / 300 chars
                            </span>
                          </div>
                        </div>

                        {isEditing ? (
                          <textarea
                            rows={5}
                            value={customNote}
                            onChange={(e) => setCustomNote(e.target.value)}
                            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-3.5 text-xs text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none transition-all leading-relaxed"
                          />
                        ) : (
                          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/80 p-4 shadow-inner">
                            <div className="mb-2.5 flex items-center gap-2.5">
                              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0077b5] text-xs font-bold text-white shadow-sm">
                                <User className="h-4 w-4" />
                              </div>
                              <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                  To: {personaLabel}
                                </div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400">
                                  LinkedIn Invitation Note • 300 char limit
                                </div>
                              </div>
                            </div>
                            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200 shadow-sm font-sans whitespace-pre-wrap">
                              {activeNote}
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(activeNote, 'note')}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-4 py-2 shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
                          >
                            <AnimatePresence mode="wait" initial={false}>
                              {copiedKey === 'note' ? (
                                <motion.span
                                  key="copied"
                                  initial={{ opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.8 }}
                                  transition={{ duration: 0.12 }}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <Check className="h-3.5 w-3.5 text-white" />
                                  <span>Copied for LinkedIn!</span>
                                </motion.span>
                              ) : (
                                <motion.span
                                  key="copy"
                                  initial={{ opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.8 }}
                                  transition={{ duration: 0.12 }}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy for LinkedIn</span>
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Preset 2: LinkedIn InMail / Short DM */}
                    {activeTab === 'linkedin_inmail' && (
                      <div className="space-y-3 pt-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">
                            LinkedIn InMail / Direct Message
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            {activeInmail.split(/\s+/).filter(Boolean).length} words
                          </span>
                        </div>

                        {isEditing ? (
                          <textarea
                            rows={6}
                            value={customInmail}
                            onChange={(e) => setCustomInmail(e.target.value)}
                            className="w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-3.5 text-xs text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none transition-all leading-relaxed"
                          />
                        ) : (
                          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/80 p-4 shadow-inner">
                            <div className="mb-2.5 flex items-center gap-2.5">
                              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-sm">
                                <User className="h-4 w-4" />
                              </div>
                              <div className="text-xs font-bold text-slate-900 dark:text-white">
                                To: {personaLabel}
                              </div>
                            </div>
                            <div className="rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 text-xs leading-relaxed text-slate-800 dark:text-slate-200 shadow-sm font-sans whitespace-pre-wrap">
                              {activeInmail}
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(activeInmail, 'inmail')}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-4 py-2 shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
                          >
                            <AnimatePresence mode="wait" initial={false}>
                              {copiedKey === 'inmail' ? (
                                <motion.span
                                  key="copied"
                                  initial={{ opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.8 }}
                                  transition={{ duration: 0.12 }}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <Check className="h-3.5 w-3.5 text-white" />
                                  <span>Copied InMail</span>
                                </motion.span>
                              ) : (
                                <motion.span
                                  key="copy"
                                  initial={{ opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.8 }}
                                  transition={{ duration: 0.12 }}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy InMail</span>
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Preset 3: Cold Email */}
                    {activeTab === 'cold_email' && (
                      <div className="space-y-3 pt-2">
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                          <div className="border-b border-slate-100 dark:border-slate-800/80 p-3 bg-slate-50/50 dark:bg-slate-800/60">
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-1">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">To:</span>
                              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                {targetCompanyClean ? `hiring@${targetCompanyClean.toLowerCase().replace(/\s+/g, '')}.com` : '[Recipient Email]'}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex flex-1 items-center gap-1.5 min-w-0">
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 shrink-0">Subject:</span>
                                {isEditing ? (
                                  <input
                                    type="text"
                                    value={customSubject}
                                    onChange={(e) => setCustomSubject(e.target.value)}
                                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-xs font-medium text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none"
                                  />
                                ) : (
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                    {activeSubject}
                                  </span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCopy(activeSubject, 'subject')}
                                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400"
                              >
                                {copiedKey === 'subject' ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copy Subject</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>

                          <div className="p-3.5">
                            {isEditing ? (
                              <textarea
                                rows={6}
                                value={customEmail}
                                onChange={(e) => setCustomEmail(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs leading-relaxed text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none"
                              />
                            ) : (
                              <div className="text-xs leading-relaxed text-slate-800 dark:text-slate-200 font-sans whitespace-pre-wrap max-h-48 overflow-y-auto pr-1">
                                {activeEmail}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <div className="flex gap-2">
                            <a
                              href={gmailUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-3.5 py-1.5 shadow-sm transition-all"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>Open in Gmail</span>
                            </a>
                            <a
                              href={mailtoUrl}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
                            >
                              <span>Default Mail</span>
                            </a>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopy(`${activeSubject}\n\n${activeEmail}`, 'full_email')}
                              className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] shadow-sm"
                            >
                              <AnimatePresence mode="wait" initial={false}>
                                {copiedKey === 'full_email' ? (
                                  <motion.span
                                    key="copied"
                                    initial={{ opacity: 0, scale: 0.8 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.8 }}
                                    transition={{ duration: 0.12 }}
                                    className="inline-flex items-center gap-1"
                                  >
                                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                                    <span>Copied Full Email</span>
                                  </motion.span>
                                ) : (
                                  <motion.span
                                    key="copy"
                                    initial={{ opacity: 0, scale: 0.8 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.8 }}
                                    transition={{ duration: 0.12 }}
                                    className="inline-flex items-center gap-1"
                                  >
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy Full Email</span>
                                  </motion.span>
                                )}
                              </AnimatePresence>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(activeEmail, 'email')}
                              className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-4 py-1.5 shadow-sm transition-all"
                            >
                              {copiedKey === 'email' ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-white" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy Body Only</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Preset 4: Follow-up Email */}
                    {activeTab === 'follow_up' && (
                      <div className="space-y-3 pt-2">
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                          <div className="border-b border-slate-100 dark:border-slate-800/80 p-3 bg-slate-50/50 dark:bg-slate-800/60 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              Re: {activeSubject}
                            </span>
                            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                              Send 3-5 days after initial note
                            </span>
                          </div>
                          <div className="p-3.5">
                            {isEditing ? (
                              <textarea
                                rows={5}
                                value={customFollowUp}
                                onChange={(e) => setCustomFollowUp(e.target.value)}
                                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 text-xs leading-relaxed text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none"
                              />
                            ) : (
                              <div className="text-xs leading-relaxed text-slate-800 dark:text-slate-200 font-sans whitespace-pre-wrap max-h-48 overflow-y-auto pr-1">
                                {activeFollowUp}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <a
                            href={gmailUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-3.5 py-1.5 shadow-sm transition-all"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            <span>Open in Gmail</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy(activeFollowUp, 'follow_up')}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-4 py-1.5 shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
                          >
                            <AnimatePresence mode="wait" initial={false}>
                              {copiedKey === 'follow_up' ? (
                                <motion.span
                                  key="copied"
                                  initial={{ opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.8 }}
                                  transition={{ duration: 0.12 }}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <Check className="h-3.5 w-3.5 text-white" />
                                  <span>Copied Follow-Up</span>
                                </motion.span>
                              ) : (
                                <motion.span
                                  key="copy"
                                  initial={{ opacity: 0, scale: 0.8 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.8 }}
                                  transition={{ duration: 0.12 }}
                                  className="inline-flex items-center gap-1.5"
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy Follow-Up</span>
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="flex items-center justify-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 text-center pt-2">
                    <Lightbulb className="h-3 w-3 text-amber-500 shrink-0" />
                    <span>Tip: Tuesday to Thursday between 8:00 AM to 11:00 AM local time has 3x higher response rate.</span>
                  </p>
                </motion.div>
              ) : (
                /* Empty Canvas State */
                <div className="flex flex-col items-center justify-center py-12 sm:py-20 text-center my-auto">
                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-gradient-to-br from-brand-50 to-brand-100/60 dark:from-brand-950/80 dark:to-brand-900/40 border border-brand-200/60 dark:border-brand-800/60 text-brand-600 dark:text-brand-400 mb-4 shadow-lg shadow-brand-500/10">
                    <Send className="h-8 w-8" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white">Your outreach suite will appear here</h3>
                  <p className="mt-1.5 max-w-md text-xs sm:text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                    Select your resume and enter the target role on the left, then click Generate to craft your 300-char LinkedIn note and cold emails.
                  </p>

                  {/* 4 Feature Previews Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-lg my-8 text-left">
                    <div className="rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-white/60 dark:bg-slate-800/40 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <span className="text-sky-600 dark:text-sky-400 font-mono">01</span>
                        <span>LinkedIn Note (&lt;300)</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Punchy hook that fits LinkedIn's invite limit.</p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-white/60 dark:bg-slate-800/40 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <span className="text-indigo-600 dark:text-indigo-400 font-mono">02</span>
                        <span>InMail / DM Pitch</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">150-word direct message tailored to persona.</p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-white/60 dark:bg-slate-800/40 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <span className="text-pink-600 dark:text-pink-400 font-mono">03</span>
                        <span>Cold Email Template</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">One-click launch directly in Gmail or Mail.</p>
                    </div>

                    <div className="rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-white/60 dark:bg-slate-800/40 p-3.5">
                      <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200">
                        <span className="text-amber-600 dark:text-amber-400 font-mono">04</span>
                        <span>Day 4 Follow-Up</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">Gentle bump that doubles your reply rate.</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
