import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCheck,
  FileText,
  Lightbulb,
  Mail,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Upload,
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

export default function OutreachPage() {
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

  // Step 2: Job details & Recruiter info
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

  // Editable output state for real-time adjustments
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

  // Replace placeholders dynamically if user enters a recruiter name
  const applyRecruiterName = (text: string) => {
    if (!recruiterName.trim()) return text
    return text
      .replace(/\[Name\]/g, recruiterName.trim())
      .replace(/\[Recruiter\]/g, recruiterName.trim())
      .replace(/\[Hiring Manager\]/g, recruiterName.trim())
  }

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
    navigator.clipboard.writeText(applyRecruiterName(text))
    setCopiedKey(key)
    setTimeout(() => setCopiedKey(null), 2000)
  }

  // Pre-formatted LinkedIn search URL
  const targetCompanyClean = company.trim() || 'Tech'
  const targetRoleClean = role.trim() || 'Engineer'
  const linkedinSearchUrl = `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(
    `recruiter ${targetCompanyClean} ${targetRoleClean}`,
  )}`

  // Gmail launch URL
  const gmailSubject = encodeURIComponent(applyRecruiterName(customSubject))
  const gmailBody = encodeURIComponent(applyRecruiterName(activeTab === 'follow_up' ? customFollowUp : customEmail))
  const gmailTo = encodeURIComponent(recruiterEmail.trim())
  const gmailUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${gmailTo}&su=${gmailSubject}&body=${gmailBody}`
  const mailtoUrl = `mailto:${recruiterEmail.trim()}?subject=${gmailSubject}&body=${gmailBody}`

  return (
    <div className="mx-auto max-w-5xl py-4 sm:py-6">
      {/* Header */}
      <header className="max-w-3xl">
        <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50/70 px-3 py-1 text-xs font-semibold text-brand-700 dark:border-brand-800/60 dark:bg-brand-950/40 dark:text-brand-300">
          <Sparkles className="h-3.5 w-3.5 text-[#ff2d95]" aria-hidden="true" />
          <span>RECRUITER OUTREACH STUDIO</span>
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-white">
          Direct pitches that get read in 20 seconds.
        </h1>
        <p className="mt-3 text-base leading-7 text-slate-600 dark:text-slate-300">
          Skip the job board black hole. Generate personalized, punchy LinkedIn connection notes, recruiter InMails, and cold emails proven to convert.
        </p>
      </header>

      {/* Main Studio Grid */}
      <div className="mt-8 grid gap-8 lg:grid-cols-[1.1fr_1.3fr] lg:items-start">
        {/* Left: Input Form */}
        <form onSubmit={handleGenerate} className="grid gap-6">
          {/* Step 1: Resume Source */}
          <section className="card p-5 sm:p-6" aria-labelledby="resume-source-heading">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white shadow-sm">
                1
              </span>
              <h2 id="resume-source-heading" className="text-base font-semibold text-slate-900 dark:text-white">
                Select Source Resume
              </h2>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
              {reportId && (
                <button
                  type="button"
                  onClick={() => setSourceMode('report')}
                  className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                    sourceMode === 'report'
                      ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-800 dark:text-brand-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Report Resume
                </button>
              )}
              {user && (
                <button
                  type="button"
                  onClick={() => setSourceMode('existing')}
                  className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                    sourceMode === 'existing'
                      ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-800 dark:text-brand-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  Saved Resumes
                </button>
              )}
              <button
                type="button"
                onClick={() => setSourceMode('upload')}
                className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition ${
                  sourceMode === 'upload'
                    ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-800 dark:text-brand-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                Upload File
              </button>
            </div>

            <div className="mt-4">
              {sourceMode === 'report' && reportId && (
                <div className="rounded-xl border border-brand-200 bg-brand-50/50 p-3.5 text-sm dark:border-brand-800/60 dark:bg-brand-950/30">
                  <div className="flex items-center gap-2 font-medium text-brand-900 dark:text-brand-200">
                    <FileCheck className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                    <span>Using active analysis report</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    Your analyzed resume bullets and extracted skills will be synthesized into the pitch.
                  </p>
                </div>
              )}

              {sourceMode === 'existing' && (
                <div>
                  {resumesLoading ? (
                    <div className="text-xs text-slate-500">Loading saved resumes...</div>
                  ) : resumes.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800">
                      No saved resumes found. Switch to upload mode.
                    </div>
                  ) : (
                    <select
                      value={selectedResumeId}
                      onChange={(e) => setSelectedResumeId(e.target.value)}
                      className="input text-sm"
                    >
                      {resumes.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.display_name || r.full_name || 'Untitled Resume'}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              {sourceMode === 'upload' && (
                <label className="journey-upload">
                  <Upload className="h-6 w-6 text-slate-400" aria-hidden="true" />
                  <span className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {uploadedFile ? uploadedFile.name : 'Upload PDF or DOCX resume'}
                  </span>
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
                  {fileError && <p className="mt-1 text-xs text-rose-600">{fileError}</p>}
                </label>
              )}
            </div>
          </section>

          {/* Step 2: Target & Recruiter Details */}
          <section className="card p-5 sm:p-6" aria-labelledby="target-job-heading">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white shadow-sm">
                2
              </span>
              <h2 id="target-job-heading" className="text-base font-semibold text-slate-900 dark:text-white">
                Target Role & Recruiter Persona
              </h2>
            </div>

            <div className="mt-4 grid gap-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="outreach-target-company" className="label">Target Company</label>
                  <input
                    id="outreach-target-company"
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Acme Corp"
                    className="input text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="outreach-target-role" className="label">Target Role</label>
                  <input
                    id="outreach-target-role"
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. Software Engineer"
                    className="input text-sm"
                  />
                </div>
              </div>

              {/* Recruiter Persona Toggle */}
              <div>
                <span className="label">Who are you contacting?</span>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'recruiter', label: 'In-House Recruiter', desc: 'Screening fit' },
                    { id: 'hiring_manager', label: 'Hiring Manager', desc: 'Tech deep-dive' },
                    { id: 'alumni_peer', label: 'Alumni / Peer', desc: 'Culture & advice' },
                  ].map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setRecipientRole(p.id as RecipientPersona)}
                      className={`flex flex-col items-center rounded-xl border p-2.5 text-center transition ${
                        recipientRole === p.id
                          ? 'border-brand-500 bg-brand-50/70 text-brand-950 dark:border-brand-500 dark:bg-brand-950/50 dark:text-brand-200'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                      }`}
                    >
                      <span className="text-xs font-semibold">{p.label}</span>
                      <span className="mt-0.5 text-[10px] text-slate-400">{p.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Job Description */}
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="outreach-job-desc" className="label">Job Description</label>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setJobMode('url')}
                      className={`underline underline-offset-2 ${jobMode === 'url' ? 'font-semibold text-brand-600 dark:text-brand-400' : 'text-slate-400'}`}
                    >
                      URL
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setJobMode('text')}
                      className={`underline underline-offset-2 ${jobMode === 'text' ? 'font-semibold text-brand-600 dark:text-brand-400' : 'text-slate-400'}`}
                    >
                      Paste Text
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
                    className="input text-sm"
                  />
                ) : (
                  <textarea
                    id="outreach-job-desc"
                    rows={4}
                    value={jobText}
                    onChange={(e) => setJobText(e.target.value)}
                    placeholder="Paste the core requirements and tech stack..."
                    className="input text-sm"
                  />
                )}
              </div>

              {/* Optional Recruiter Name & Email */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-900/40">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Optional: Personalize Recipient
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="outreach-recruiter-name" className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Recruiter's First Name
                    </label>
                    <input
                      id="outreach-recruiter-name"
                      type="text"
                      value={recruiterName}
                      onChange={(e) => setRecruiterName(e.target.value)}
                      placeholder="e.g. Sarah"
                      className="input mt-1 text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="outreach-recruiter-email" className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Recruiter's Email (for Gmail link)
                    </label>
                    <input
                      id="outreach-recruiter-email"
                      type="email"
                      value={recruiterEmail}
                      onChange={(e) => setRecruiterEmail(e.target.value)}
                      placeholder="e.g. sarah@acme.com"
                      className="input mt-1 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Career Vault Option */}
              <label className="flex items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={useVault}
                  onChange={(e) => setUseVault(e.target.checked)}
                  className="rounded border-slate-300 text-brand-600 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900"
                />
                <span>Weave in high-impact quantified proof points from my Career Vault</span>
              </label>
            </div>

            {/* Error Message */}
            {generateError && (
              <div className="mt-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{generateError}</span>
              </div>
            )}

            {/* Generate Action Button */}
            <div className="mt-6">
              <button
                type="submit"
                disabled={generating}
                className="btn-primary w-full shadow-md"
              >
                {generating ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    <span>Synthesizing high-converting pitch...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    <span>Generate Recruiter Outreach Suite</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </form>

        {/* Right: Output Suite */}
        <div className="grid gap-4">
          {/* Smart LinkedIn Search Helper Box */}
          <div className="rounded-2xl border border-brand-200/80 bg-gradient-to-r from-brand-50/60 via-sky-50/40 to-slate-50 p-4 shadow-sm dark:border-brand-800/60 dark:from-brand-950/30 dark:via-sky-950/20 dark:to-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-brand-950 dark:text-brand-200">
                <Search className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                <span>Need to find who is hiring at {targetCompanyClean}?</span>
              </div>
              <a
                href={linkedinSearchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-brand-300 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 shadow-sm transition hover:bg-brand-50 dark:border-brand-700/60 dark:bg-slate-900 dark:text-brand-300 dark:hover:bg-brand-950/50"
              >
                <span>Find on LinkedIn</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Opens LinkedIn with pre-filtered terms. Copy their first name and enter it into the personalization box to customize your pitch instantly.
            </p>
          </div>

          {/* Results Card */}
          <section className="card p-5 sm:p-6" aria-label="Generated outreach suite">
            {!outreachKit ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                  <Send className="h-6 w-6" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                  Your Outreach Kit will appear here
                </h3>
                <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                  Select your resume, configure the target role, and click generate to create your 300-char LinkedIn note and cold emails.
                </p>
              </div>
            ) : (
              <div className="grid gap-4">
                {/* Preset Switcher Tabs */}
                <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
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
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activeTab === tab.id
                          ? 'bg-white text-brand-700 shadow-sm dark:bg-slate-800 dark:text-brand-300'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {/* Preset 1: LinkedIn Connection Note */}
                {activeTab === 'linkedin_note' && (
                  <div className="grid gap-3">
                    <div className="flex items-center justify-between text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        LinkedIn Connection Request Note
                      </div>
                      {/* Live Character Counter */}
                      <div
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          customNote.length > 300
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                            : customNote.length > 270
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300'
                        }`}
                      >
                        {customNote.length} / 300 chars
                      </div>
                    </div>

                    <textarea
                      rows={4}
                      value={customNote}
                      onChange={(e) => setCustomNote(e.target.value)}
                      className="input font-mono text-xs leading-relaxed"
                    />

                    {customNote.length > 300 && (
                      <p className="text-xs text-rose-600">
                        Warning: Note exceeds LinkedIn's 300-character limit. Trim a few characters before sending.
                      </p>
                    )}

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(customNote, 'note')}
                        className="btn-outline text-xs"
                      >
                        {copiedKey === 'note' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Copied to clipboard</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Note</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Preset 2: LinkedIn InMail / Short DM */}
                {activeTab === 'linkedin_inmail' && (
                  <div className="grid gap-3">
                    <div className="flex items-center justify-between text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        LinkedIn InMail / Short Direct Message
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {customInmail.split(/\s+/).filter(Boolean).length} words (under 100 recommended)
                      </div>
                    </div>

                    <textarea
                      rows={6}
                      value={customInmail}
                      onChange={(e) => setCustomInmail(e.target.value)}
                      className="input font-mono text-xs leading-relaxed"
                    />

                    <div className="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopy(customInmail, 'inmail')}
                        className="btn-outline text-xs"
                      >
                        {copiedKey === 'inmail' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Copied</span>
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
                  <div className="grid gap-3">
                    <div className="grid gap-1.5">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-slate-900 dark:text-white">
                          Subject Line
                        </label>
                        <button
                          type="button"
                          onClick={() => handleCopy(customSubject, 'subject')}
                          className="text-[11px] font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400"
                        >
                          {copiedKey === 'subject' ? 'Copied' : 'Copy Subject'}
                        </button>
                      </div>
                      <input
                        type="text"
                        value={customSubject}
                        onChange={(e) => setCustomSubject(e.target.value)}
                        className="input text-xs font-medium"
                      />
                    </div>

                    <div className="grid gap-1.5">
                      <label className="text-xs font-semibold text-slate-900 dark:text-white">
                        Email Body
                      </label>
                      <textarea
                        rows={8}
                        value={customEmail}
                        onChange={(e) => setCustomEmail(e.target.value)}
                        className="input font-mono text-xs leading-relaxed"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex gap-2">
                        <a
                          href={gmailUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>Open in Gmail</span>
                        </a>
                        <a
                          href={mailtoUrl}
                          className="btn-outline text-xs"
                        >
                          <span>Open Default Mail</span>
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(customEmail, 'email')}
                        className="btn-outline text-xs"
                      >
                        {copiedKey === 'email' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>Copy Body</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Preset 4: Follow-up Email */}
                {activeTab === 'follow_up' && (
                  <div className="grid gap-3">
                    <div className="flex items-center justify-between text-xs">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        Day 4 Follow-Up Email
                      </div>
                      <span className="text-[11px] text-slate-500">Send 3-5 business days later</span>
                    </div>

                    <textarea
                      rows={6}
                      value={customFollowUp}
                      onChange={(e) => setCustomFollowUp(e.target.value)}
                      className="input font-mono text-xs leading-relaxed"
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex gap-2">
                        <a
                          href={gmailUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          <span>Open in Gmail</span>
                        </a>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(customFollowUp, 'follow_up')}
                        className="btn-outline text-xs"
                      >
                        {copiedKey === 'follow_up' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            <span>Copied</span>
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

                {/* Vault Story Indicator */}
                {outreachKit.vault_story_used && (
                  <div className="flex items-center gap-2 rounded-xl border border-brand-200 bg-brand-50/60 p-2.5 text-xs text-brand-900 dark:border-brand-800/60 dark:bg-brand-950/40 dark:text-brand-300">
                    <Lightbulb className="h-4 w-4 shrink-0 text-[#ff2d95]" />
                    <span>
                      <strong>Career Vault proof point woven in:</strong> {outreachKit.vault_story_used}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Quick Best Practice Card */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              High-Response Outreach Rules:
            </div>
            <ul className="mt-2 list-disc space-y-1.5 pl-4">
              <li><strong>Send Window:</strong> Tuesday through Thursday between 8:00 AM – 11:00 AM in the recruiter's local time zone.</li>
              <li><strong>Soft Ask:</strong> Never demand a 30-minute call. Always ask for a 5-minute chat or ask if your resume aligns with their pipeline.</li>
              <li><strong>Follow-up Cap:</strong> Send exactly one follow-up 3–5 days later. Sending more than two notes risks hurting your brand.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
