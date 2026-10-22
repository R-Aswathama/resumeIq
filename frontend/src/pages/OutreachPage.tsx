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
import { getAnalysisJdContext } from '../analysisJdStorage'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import type { ManualResumeSummary, OutreachKit, ResumeEditorDocument } from '../types'

type ResumeSourceMode = 'report' | 'existing' | 'upload'
type JobInputMode = 'url' | 'text'
type RecipientPersona = 'recruiter' | 'hiring_manager' | 'alumni_peer'
type ActiveTab = 'linkedin_note' | 'linkedin_inmail' | 'cold_email' | 'follow_up'

function applyReplacements(text: string, name: string, comp: string): string {
  let res = text
  if (name.trim()) {
    res = res
      .replace(/\[Name\]/gi, name.trim())
      .replace(/\[Recruiter(?:'s)?(?:\s+Name)?\]/gi, name.trim())
      .replace(/\[Hiring Manager(?:'s)?(?:\s+Name)?\]/gi, name.trim())
      .replace(/\[Contact(?:'s)?(?:\s+Name)?\]/gi, name.trim())
  }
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
  const [company, setCompany] = useState(initialCompany)
  const [role, setRole] = useState(initialRole)
  const [jobMode, setJobMode] = useState<JobInputMode>('url')
  const [jobUrl, setJobUrl] = useState('')
  const [jobText, setJobText] = useState('')
  const [recipientRole, setRecipientRole] = useState<RecipientPersona>('recruiter')
  const [recruiterName, setRecruiterName] = useState('')
  const [recruiterEmail, setRecruiterEmail] = useState('')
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
          if (data.length > 0 && !selectedResumeId) {
            setSelectedResumeId(data[0].id)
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
  const activeNote = applyReplacements(customNote, recruiterName, company)
  const activeInmail = applyReplacements(customInmail, recruiterName, company)
  const activeSubject = applyReplacements(customSubject, recruiterName, company)
  const activeEmail = applyReplacements(customEmail, recruiterName, company)
  const activeFollowUp = applyReplacements(customFollowUp, recruiterName, company)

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
      const msg = err instanceof Error ? err.message : 'Could not generate outreach kit right now.'
      setGenerateError(msg)
    } finally {
      setGenerating(false)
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
  const targetCompanyClean = company.trim() || 'Tech'
  const targetRoleClean = role.trim() || 'Engineer'
  const linkedinSearchUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
    `recruiter ${targetCompanyClean} ${targetRoleClean}`,
  )}`

  // Gmail launch URL
  const gmailSubject = encodeURIComponent(activeSubject)
  const gmailBody = encodeURIComponent(activeTab === 'follow_up' ? activeFollowUp : activeEmail)
  const gmailTo = encodeURIComponent(recruiterEmail.trim())
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${gmailTo}&su=${gmailSubject}&body=${gmailBody}`
  const mailtoUrl = `mailto:${recruiterEmail.trim()}?subject=${gmailSubject}&body=${gmailBody}`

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
      <div className="relative min-h-[calc(100vh-10rem)] flex items-center justify-center px-4 py-8">
        <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
          <div className="absolute top-[8%] right-[12%] h-[400px] w-[400px] rounded-full bg-brand-500/15 blur-[120px]" />
          <div className="absolute bottom-[12%] left-[12%] h-[400px] w-[400px] rounded-full bg-[#ff2d95]/15 blur-[130px]" />
        </div>

        <section className="w-full max-w-lg rounded-3xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-7 sm:p-9 text-center shadow-xl shadow-slate-200/40 dark:shadow-slate-950/60 backdrop-blur-xl">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 dark:bg-brand-950/60 text-brand-600 dark:text-brand-400 border border-brand-100 dark:border-brand-800/60 shadow-sm shadow-brand-500/10">
            <Send className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 dark:bg-brand-950/60 border border-brand-200/60 dark:border-brand-800/60 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300 mb-3">
            <Lock className="h-3 w-3 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            Recruiter Outreach Studio
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Sign in for Recruiter Outreach
          </h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
            Generate tailored LinkedIn connection notes, InMails, and cold emails proven to convert.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 p-5 text-left">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Generate punchy notes under LinkedIn's strict 300-character limit.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Ground hooks directly in your saved resumes and verified achievements.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Open directly in Gmail or copy clean formatted pitches with one click.</span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-sm shadow-md shadow-brand-500/20 hover:shadow-lg hover:shadow-brand-500/30 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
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

  const recipientInitial = recruiterName.trim() ? recruiterName.trim().charAt(0).toUpperCase() : null

  return (
    <div className="relative flex-1">
      {/* Background Ambient Glow */}
      <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
        <div className="absolute top-[-10%] right-[-10%] h-[500px] w-[500px] rounded-full bg-brand-400/15 dark:bg-brand-500/10 blur-[130px]" />
        <div className="absolute bottom-[-10%] left-[-10%] h-[600px] w-[600px] rounded-full bg-sky-400/15 dark:bg-sky-500/10 blur-[140px]" />
      </div>

      <div className="mx-auto max-w-5xl py-4 sm:py-6">
        <Link
          to="/"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 transition-colors mb-4"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Dashboard
        </Link>

        {/* Header */}
        <header className="mb-8 flex flex-col md:flex-row md:items-end md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-widest text-brand-600 dark:text-brand-400 uppercase mb-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#ff2d95]" /> RECRUITER OUTREACH STUDIO
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl">
              Direct pitches that get read in 20 seconds
            </h1>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
              Skip the job board black hole. Generate personalized, punchy LinkedIn connection notes, recruiter InMails, and cold emails proven to convert.
            </p>
          </div>
          <Link
            to={reportId ? `/cover-letter?reportId=${reportId}` : '/cover-letter'}
            state={locationState}
            className="inline-flex items-center gap-2 rounded-xl border border-pink-200 dark:border-pink-800/70 bg-pink-50/70 dark:bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-pink-800 dark:text-pink-300 hover:bg-pink-100 dark:hover:bg-rose-900/50 transition-colors shrink-0"
          >
            <Mail className="h-3.5 w-3.5 text-[#ff2d95]" />
            AI Cover Letter Studio →
          </Link>
        </header>

        {/* Report Context Banner */}
        {(role || company || reportId) && (
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200/80 dark:border-brand-900/60 bg-brand-50/80 dark:bg-brand-950/40 p-3.5 sm:px-5 backdrop-blur-md">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 dark:bg-brand-900 text-brand-600 dark:text-brand-300 text-xs">
                <Sparkles className="h-3.5 w-3.5" />
              </span>
              <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                Tailoring recruiter pitch for{' '}
                <strong className="font-semibold text-brand-900 dark:text-brand-300">
                  {role || 'Target Role'}
                </strong>
                {company && (
                  <>
                    {' '}at{' '}
                    <strong className="font-semibold text-brand-900 dark:text-brand-300">
                      {company}
                    </strong>
                  </>
                )}
                {' '}based on your report.
              </p>
            </div>
            {reportId && (
              <Link
                to={`/report/${reportId}`}
                className="text-xs font-bold text-brand-600 dark:text-brand-400 hover:text-brand-800 dark:hover:text-brand-300 transition-colors"
              >
                Back to report →
              </Link>
            )}
          </div>
        )}

        {/* Main Studio Grid */}
        <div className="grid gap-8 lg:grid-cols-12">
          {/* Left Column: Input Form (5 cols) */}
          <div className="lg:col-span-5 space-y-6">
            <form onSubmit={handleGenerate} className="space-y-6">
              {/* Step 1: Resume Source */}
              <div className="rounded-3xl border border-white/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-sm">
                <div className="flex items-center justify-between gap-2 mb-4">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-500/15 dark:bg-brand-500/20 text-xs font-bold text-brand-600 dark:text-brand-400">1</span>
                    Select Source Resume
                  </h2>
                  <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
                    {(reportResumeDoc || reportResumeLoading || reportId) && (
                      <button
                        type="button"
                        aria-pressed={sourceMode === 'report'}
                        onClick={() => setSourceMode('report')}
                        className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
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
                      className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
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
                      className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
                        sourceMode === 'upload'
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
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
                    {(reportResumeDoc || reportId) && (
                      <div className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-brand-500/60 bg-brand-50/70 dark:bg-brand-950/40 shadow-sm shadow-brand-500/10">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 dark:bg-brand-900 text-brand-600 dark:text-brand-400">
                            <FileText className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white text-sm truncate">
                              {reportResumeDoc?.document?.contact?.full_name
                                ? `${reportResumeDoc.document.contact.full_name}'s resume`
                                : locationState?.candidateName
                                  ? `${locationState.candidateName}'s resume`
                                  : 'Analyzed report resume'}
                            </div>
                            <div className="text-xs text-brand-600 dark:text-brand-400 font-medium truncate mt-0.5">
                              {role ? `Aligned to ${role}${company ? ` at ${company}` : ''}` : 'Grounded in ATS report'}
                            </div>
                          </div>
                        </div>
                        <Check className="h-4 w-4 text-brand-600 dark:text-brand-400 shrink-0" />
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
                              className={`flex items-center justify-between gap-3 p-3 rounded-2xl border cursor-pointer transition-all ${
                                isSelected
                                  ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 shadow-sm shadow-brand-500/10'
                                  : 'border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-800/50 hover:bg-white dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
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
                                <FileText className={`h-4 w-4 shrink-0 ${isSelected ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`} />
                                <div className="min-w-0">
                                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                    {resume.display_name || resume.full_name || 'Untitled Resume'}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                    Updated {new Date(resume.updated_at).toLocaleDateString()}
                                  </p>
                                </div>
                              </div>
                              {isSelected && <Check className="h-4 w-4 text-brand-600 dark:text-brand-400 shrink-0" />}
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
                        onChange={(e) => {
                          const file = e.target.files?.[0] || null
                          setFileError(file ? getResumeFileError(file) : null)
                          setUploadedFile(file)
                        }}
                        className="block w-full text-xs text-slate-500 dark:text-slate-400 file:mr-3 file:rounded-full file:border-0 file:bg-brand-50 dark:file:bg-brand-950/80 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-700 dark:file:text-brand-300 hover:file:bg-brand-100 dark:hover:file:bg-brand-900/60 transition-colors file:cursor-pointer cursor-pointer border-2 border-dashed border-slate-300 dark:border-slate-700 p-4 rounded-2xl bg-white/50 dark:bg-slate-800/50 hover:bg-slate-50/50 dark:hover:bg-slate-800 hover:border-brand-500 focus:outline-none"
                      />
                    </label>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">PDF or DOCX. Maximum 10 MB.</p>
                    {fileError && <p className="text-xs font-medium text-rose-700 dark:text-rose-400">{fileError}</p>}
                    {uploadedFile && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                        <FileCheck className="h-4 w-4" /> Ready: {uploadedFile.name}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Step 2: Target & Recruiter Persona */}
              <div className="rounded-3xl border border-white/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 p-6 backdrop-blur-xl shadow-sm space-y-4">
                <div className="flex items-center gap-2 mb-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-500/15 dark:bg-brand-500/20 text-xs font-bold text-brand-600 dark:text-brand-400">2</span>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    Target Role & Recruiter Persona
                  </h2>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="outreach-target-company" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Target Company
                    </label>
                    <input
                      id="outreach-target-company"
                      type="text"
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder="e.g. Acme Corp"
                      className="w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-brand-500 focus:outline-none transition-all"
                    />
                  </div>
                  <div>
                    <label htmlFor="outreach-target-role" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Target Role
                    </label>
                    <input
                      id="outreach-target-role"
                      type="text"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                      placeholder="e.g. Software Engineer"
                      className="w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-brand-500 focus:outline-none transition-all"
                    />
                  </div>
                </div>

                {/* Persona Selection Cards */}
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">Who are you contacting?</span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'recruiter', label: 'In-House Recruiter', desc: 'Screening fit', icon: Users },
                      { id: 'hiring_manager', label: 'Hiring Manager', desc: 'Tech deep-dive', icon: UserCheck },
                      { id: 'alumni_peer', label: 'Alumni / Peer', desc: 'Culture & advice', icon: Sparkles },
                    ].map((p) => {
                      const isSelected = recipientRole === p.id
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setRecipientRole(p.id as RecipientPersona)}
                          className={`flex flex-col items-center justify-center p-2.5 rounded-2xl border text-center transition-all ${
                            isSelected
                              ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-950/40 text-brand-950 dark:text-brand-200 shadow-sm shadow-brand-500/10 ring-1 ring-brand-500/20'
                              : 'border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                          }`}
                        >
                          <p.icon className={`h-4 w-4 mb-1 ${isSelected ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400'}`} />
                          <span className="text-xs font-bold leading-tight">{p.label}</span>
                          <span className="mt-0.5 text-[10px] text-slate-400">{p.desc}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* Job Description */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="outreach-job-desc" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Job Description
                    </label>
                    <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
                      <button
                        type="button"
                        aria-pressed={jobMode === 'url'}
                        onClick={() => setJobMode('url')}
                        className={`min-h-7 rounded-lg px-2.5 py-0.5 font-semibold transition-all ${
                          jobMode === 'url' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Job link
                      </button>
                      <button
                        type="button"
                        aria-pressed={jobMode === 'text'}
                        onClick={() => setJobMode('text')}
                        className={`min-h-7 rounded-lg px-2.5 py-0.5 font-semibold transition-all ${
                          jobMode === 'text' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Paste text
                      </button>
                    </div>
                  </div>

                  {jobMode === 'url' ? (
                    <input
                      id="outreach-job-desc"
                      type="url"
                      value={jobUrl}
                      onChange={(e) => setJobUrl(e.target.value)}
                      placeholder="https://jobs.lever.co/company/..."
                      className="w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 px-4 py-2.5 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-brand-500 focus:outline-none transition-all"
                    />
                  ) : (
                    <textarea
                      id="outreach-job-desc"
                      rows={4}
                      value={jobText}
                      onChange={(e) => setJobText(e.target.value)}
                      placeholder="Paste the core requirements and tech stack..."
                      className="w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-3 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-brand-500 focus:outline-none transition-all resize-y"
                    />
                  )}
                </div>

                {/* Recruiter Details Card */}
                <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-4">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    <UserCheck className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                    <span>Recipient Personalization</span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    Updates template greetings live and personalizes Gmail links.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="outreach-recruiter-name" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Recruiter's First Name
                      </label>
                      <input
                        id="outreach-recruiter-name"
                        type="text"
                        value={recruiterName}
                        onChange={(e) => setRecruiterName(e.target.value)}
                        placeholder="e.g. Maneet"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="outreach-recruiter-email" className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Recruiter's Email (for Gmail link)
                      </label>
                      <input
                        id="outreach-recruiter-email"
                        type="email"
                        value={recruiterEmail}
                        onChange={(e) => setRecruiterEmail(e.target.value)}
                        placeholder="e.g. maneet@acme.com"
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-brand-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                {/* Career Vault Option */}
                <div className="rounded-2xl border border-brand-200 dark:border-brand-900/60 bg-brand-50/50 dark:bg-brand-950/20 p-3.5">
                  <label className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useVault}
                      onChange={(e) => setUseVault(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-brand-300 dark:border-brand-700 text-brand-600 focus:ring-brand-500"
                    />
                    <div className="grid gap-0.5">
                      <span className="text-xs font-semibold text-brand-900 dark:text-brand-200 flex items-center gap-1.5">
                        <span aria-hidden="true">🗄️</span> Weave Career Vault war stories
                      </span>
                      <span className="text-xs text-brand-700 dark:text-brand-300/80">
                        Cherry-pick quantified achievements from your Career Vault to craft an irresistible hook.
                      </span>
                    </div>
                  </label>
                </div>

                {generateError && (
                  <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 p-3 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2" role="alert">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{generateError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!isReadyToGenerate || generating}
                  className="w-full inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-600 px-6 py-3 font-bold text-white shadow-lg shadow-brand-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-brand-500/40 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
                >
                  {generating ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" /> Synthesizing high-converting pitch...
                    </>
                  ) : outreachKit ? (
                    <>
                      <Sparkles className="h-4 w-4" /> Regenerate Recruiter Outreach Suite
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" /> Generate Recruiter Outreach Suite
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Right Column: Output Canvas (7 cols) */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-white/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-900/80 p-6 sm:p-8 backdrop-blur-xl shadow-lg shadow-slate-200/50 dark:shadow-slate-950/50 min-h-[520px] flex flex-col justify-between">
              {outreachKit ? (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4 }}
                  className="flex-1 flex flex-col justify-between space-y-4"
                >
                  <div>
                    {/* Header with Preset Title & Top Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 mb-4">
                      <div>
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                          Your Recruiter Outreach Suite
                        </h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Personalize, review, and send in 20 seconds.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={linkedinSearchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
                        >
                          <span>Find on LinkedIn</span>
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      </div>
                    </div>

                    {/* Presets Segmented Bar & Edit Mode Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
                        {[
                          { id: 'linkedin_note', label: 'LinkedIn Note (<300)' },
                          { id: 'linkedin_inmail', label: 'LinkedIn InMail' },
                          { id: 'cold_email', label: 'Cold Email' },
                          { id: 'follow_up', label: 'Day 4 Follow-Up' },
                        ].map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveTab(tab.id as ActiveTab)}
                            className={`min-h-8 rounded-lg px-2.5 py-1 font-semibold transition-all ${
                              activeTab === tab.id
                                ? 'bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-300 shadow-sm'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsEditing(!isEditing)}
                        className="inline-flex min-h-8 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-800/70 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-all"
                      >
                        {isEditing ? (
                          <>
                            <Eye className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                            <span>Preview view</span>
                          </>
                        ) : (
                          <>
                            <Edit3 className="h-3.5 w-3.5 text-slate-500" />
                            <span>Edit text</span>
                          </>
                        )}
                      </button>
                    </div>

                    {/* Quick Recipient Personalization Input Bar */}
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-850 p-3">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                        <UserCheck className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" />
                        <span>Quick Personalize:</span>
                      </div>
                      <div className="flex flex-1 flex-wrap items-center gap-2 sm:justify-end">
                        <input
                          type="text"
                          placeholder="Recruiter Name (e.g. Maneet)"
                          value={recruiterName}
                          onChange={(e) => setRecruiterName(e.target.value)}
                          className="h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-brand-500 focus:outline-none w-full sm:w-44"
                          aria-label="Recipient First Name"
                        />
                        <input
                          type="email"
                          placeholder="Email (for Gmail launch)"
                          value={recruiterEmail}
                          onChange={(e) => setRecruiterEmail(e.target.value)}
                          className="h-8 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-brand-500 focus:outline-none w-full sm:w-48"
                          aria-label="Recipient Email"
                        />
                      </div>
                    </div>

                    {/* Career Vault Story Badge */}
                    {outreachKit.vault_story_used && (
                      <div className="mb-4 flex items-start gap-2.5 rounded-2xl border border-brand-200/80 dark:border-brand-800/70 bg-gradient-to-r from-brand-50/80 via-sky-50/50 to-brand-50/80 dark:from-brand-950/40 dark:via-sky-950/30 dark:to-brand-950/40 p-3.5 text-xs text-brand-900 dark:text-brand-200 shadow-sm">
                        <span className="text-base select-none" aria-hidden="true">🗄️</span>
                        <div className="min-w-0">
                          <span className="font-semibold text-brand-800 dark:text-brand-300">Enhanced with Career Vault Story:</span>
                          <p className="mt-0.5 text-slate-700 dark:text-slate-300 italic">"{outreachKit.vault_story_used}"</p>
                        </div>
                      </div>
                    )}

                    {/* Placeholder Warning */}
                    {remainingPlaceholders.length > 0 && (
                      <div className="mb-4 flex items-center gap-2 rounded-2xl border border-amber-200/80 bg-amber-50/90 dark:border-amber-900/60 dark:bg-amber-950/40 p-3 text-xs text-amber-900 dark:text-amber-300">
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span>
                          <strong>Placeholder detected:</strong> {remainingPlaceholders.join(', ')}. Enter recruiter name above or edit text before sending.
                        </span>
                      </div>
                    )}

                    {/* Preset 1: LinkedIn Connection Note */}
                    {activeTab === 'linkedin_note' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">
                            LinkedIn Connection Request Note
                          </span>
                          <div className="flex items-center gap-2">
                            {activeNote.length > 300 && (
                              <button
                                type="button"
                                onClick={handleAutoTrimNote}
                                className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100 dark:bg-rose-950/60 dark:text-rose-300 transition-colors"
                                title="Auto-trim note to 300 characters"
                              >
                                <Scissors className="h-3 w-3" />
                                <span>Auto-trim to 300</span>
                              </button>
                            )}
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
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
                            rows={4}
                            value={customNote}
                            onChange={(e) => setCustomNote(e.target.value)}
                            className="w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-4 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none transition-all leading-relaxed"
                            placeholder="Write your connection request..."
                          />
                        ) : (
                          /* Realistic LinkedIn Message Bubble */
                          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/80 p-5 shadow-inner">
                            <div className="mb-3 flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0077b5] text-xs font-bold text-white shadow-sm">
                                {recipientInitial || <User className="h-4 w-4" />}
                              </div>
                              <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                  To: {recruiterName.trim() || 'Recruiter'}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Invitation note on LinkedIn • Strict 300 char limit
                                </div>
                              </div>
                            </div>
                            <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-850 p-4 text-sm leading-relaxed text-slate-800 dark:text-slate-100 shadow-sm font-sans whitespace-pre-wrap">
                              {activeNote}
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                          <a
                            href={linkedinSearchUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-brand-600 dark:text-slate-400 dark:hover:text-brand-300 transition-colors"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Search {targetCompanyClean} recruiters on LinkedIn</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy(activeNote, 'note')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-5 py-2.5 shadow-md shadow-brand-500/20 hover:shadow-lg hover:shadow-brand-500/30 transition-all active:scale-[0.98]"
                          >
                            {copiedKey === 'note' ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-white" />
                                <span>Copied for LinkedIn!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copy for LinkedIn</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Preset 2: LinkedIn InMail / Short DM */}
                    {activeTab === 'linkedin_inmail' && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-slate-900 dark:text-white">
                            LinkedIn InMail / Direct Message
                          </span>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {activeInmail.split(/\s+/).filter(Boolean).length} words (under 100 recommended)
                          </span>
                        </div>

                        {isEditing ? (
                          <textarea
                            rows={6}
                            value={customInmail}
                            onChange={(e) => setCustomInmail(e.target.value)}
                            className="w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/60 p-4 text-sm text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none transition-all leading-relaxed"
                          />
                        ) : (
                          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/80 p-5 shadow-inner">
                            <div className="mb-3 flex items-center gap-3">
                              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white shadow-sm">
                                {recipientInitial || <User className="h-4 w-4" />}
                              </div>
                              <div>
                                <div className="text-xs font-bold text-slate-900 dark:text-white">
                                  To: {recruiterName.trim() || 'Hiring Manager'}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                  InMail Direct Message
                                </div>
                              </div>
                            </div>
                            <div className="rounded-xl border border-slate-200/90 dark:border-slate-700/80 bg-white dark:bg-slate-850 p-4 text-sm leading-relaxed text-slate-800 dark:text-slate-100 shadow-sm font-sans whitespace-pre-wrap">
                              {activeInmail}
                            </div>
                          </div>
                        )}

                        <div className="flex justify-end pt-2">
                          <button
                            type="button"
                            onClick={() => handleCopy(activeInmail, 'inmail')}
                            className="inline-flex min-h-10 items-center gap-2 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-5 py-2.5 shadow-md shadow-brand-500/20 hover:shadow-lg hover:shadow-brand-500/30 transition-all active:scale-[0.98]"
                          >
                            {copiedKey === 'inmail' ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-white" />
                                <span>Copied InMail</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copy InMail</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Preset 3: Cold Email */}
                    {activeTab === 'cold_email' && (
                      <div className="space-y-4">
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                          {/* Email Header */}
                          <div className="border-b border-slate-100 dark:border-slate-800/80 p-4 bg-slate-50/50 dark:bg-slate-850/60">
                            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 mb-2">
                              <span className="font-semibold text-slate-700 dark:text-slate-300">To:</span>
                              <span className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                                {recruiterEmail.trim() || (recruiterName.trim() ? `${recruiterName.toLowerCase()}@${targetCompanyClean.toLowerCase().replace(/\s+/g, '')}.com` : 'recruiter@company.com')}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                              <div className="flex flex-1 items-center gap-2">
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Subject:</span>
                                {isEditing ? (
                                  <input
                                    type="text"
                                    value={customSubject}
                                    onChange={(e) => setCustomSubject(e.target.value)}
                                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1 text-xs font-medium text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none"
                                  />
                                ) : (
                                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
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

                          {/* Email Body */}
                          <div className="p-5">
                            {isEditing ? (
                              <textarea
                                rows={8}
                                value={customEmail}
                                onChange={(e) => setCustomEmail(e.target.value)}
                                className="w-full rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm leading-relaxed text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none"
                              />
                            ) : (
                              <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 font-sans whitespace-pre-wrap">
                                {activeEmail}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                          <div className="flex flex-wrap gap-2">
                            <a
                              href={gmailUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-4 py-2 shadow-sm transition-all"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              <span>Open in Gmail</span>
                            </a>
                            <a
                              href={mailtoUrl}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
                            >
                              <span>Default Mail</span>
                            </a>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleCopy(`${activeSubject}\n\n${activeEmail}`, 'full_email')}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
                            >
                              {copiedKey === 'full_email' ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                                  <span>Copied Full Email</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" />
                                  <span>Copy Full Email</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(activeEmail, 'email')}
                              className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-5 py-2 shadow-sm transition-all"
                            >
                              {copiedKey === 'email' ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-white" />
                                  <span>Copied Body</span>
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
                      <div className="space-y-4">
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
                          <div className="border-b border-slate-100 dark:border-slate-800/80 p-4 bg-slate-50/50 dark:bg-slate-850/60 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              Re: {activeSubject}
                            </span>
                            <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                              Send 3-5 days after initial note
                            </span>
                          </div>
                          <div className="p-5">
                            {isEditing ? (
                              <textarea
                                rows={6}
                                value={customFollowUp}
                                onChange={(e) => setCustomFollowUp(e.target.value)}
                                className="w-full rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm leading-relaxed text-slate-900 dark:text-white focus:border-brand-500 focus:outline-none"
                              />
                            ) : (
                              <div className="text-sm leading-relaxed text-slate-800 dark:text-slate-200 font-sans whitespace-pre-wrap">
                                {activeFollowUp}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                          <a
                            href={gmailUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-4 py-2 shadow-sm transition-all"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            <span>Open in Gmail</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopy(activeFollowUp, 'follow_up')}
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold text-xs px-5 py-2 shadow-sm transition-all"
                          >
                            {copiedKey === 'follow_up' ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-white" />
                                <span>Copied Follow-Up</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                <span>Copy Follow-Up</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 text-center">
                    <Lightbulb className="h-3 w-3 text-amber-500 shrink-0" />
                    <span>Tip: Tuesday to Thursday between 8:00 AM to 11:00 AM local time has 3x higher response rate.</span>
                  </p>
                </motion.div>
              ) : (
                /* Empty Canvas State */
                <div className="flex flex-col items-center justify-center py-20 text-center my-auto">
                  <div className="flex h-16 w-16 items-center justify-center rounded-3xl bg-brand-50 dark:bg-brand-950/60 border border-brand-100 dark:border-brand-900/60 text-brand-600 dark:text-brand-400 mb-4 shadow-sm shadow-brand-500/10">
                    <Send className="h-8 w-8" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">Your outreach suite will appear here</h3>
                  <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    Select your resume and enter the target role on the left, then click Generate to craft your 300-char LinkedIn note and cold emails.
                  </p>
                  <div className="mt-5">
                    <a
                      href={linkedinSearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 transition-all shadow-sm"
                    >
                      <span>Find on LinkedIn</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
