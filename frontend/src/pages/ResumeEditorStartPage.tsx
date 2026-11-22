import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownAZ,
  ArrowRight,
  ArrowUpAZ,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileEdit,
  FilePlus2,
  FileText,
  Filter,
  FolderKanban,
  LayoutGrid,
  List,
  Lock,
  Mail,
  Pencil,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  User,
  X,
  Zap,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { Link, useSearchParams } from 'react-router-dom'
import {
  createManualResume,
  downloadManualResumePdf,
  getCareerVault,
  getManualResume,
  getManualResumes,
  getOwnedReports,
  renameManualResume,
} from '../api/client'
import { clearFlow, startFlow } from '../api/tracing'
import { useAuth } from '../auth/AuthContext'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import type { ManualResumeSummary, ReportSummary, ResumeEditorDocument } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || 'Resume readiness report'
}

function AnimatedScore({ value, fallback = 'Ready' }: { value: number | null; fallback?: string }) {
  const [displayValue, setDisplayValue] = useState<string | number>(() => {
    if (value === null) return fallback
    return process.env.NODE_ENV === 'test' ? `${value}%` : 0
  })

  useEffect(() => {
    if (value === null) {
      setDisplayValue(fallback)
      return
    }

    if (
      process.env.NODE_ENV === 'test' ||
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    ) {
      setDisplayValue(`${value}%`)
      return
    }

    const duration = 400
    const start = performance.now()
    let frameId: number

    const step = (now: number) => {
      const elapsed = now - start
      const progress = Math.min(elapsed / duration, 1)
      const easeOut = 1 - Math.pow(1 - progress, 3)
      setDisplayValue(`${Math.round(easeOut * value)}%`)

      if (progress < 1) {
        frameId = requestAnimationFrame(step)
      }
    }

    frameId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frameId)
  }, [value, fallback])

  return <>{displayValue}</>
}

function SavedWorkLoading() {
  return (
    <div className="py-8" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading saved resumes and reports</span>
      <div className="animate-pulse space-y-4">
        {[0, 1, 2].map((item) => (
          <div key={item} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/70 p-5 dark:border-slate-800 dark:bg-slate-900/60">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="h-3 w-1/4 rounded bg-slate-100 dark:bg-slate-700" />
            </div>
            <div className="h-9 w-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>
    </div>
  )
}

const PAGE_SIZE = 8

export default function ResumeEditorStartPage() {
  const { user, status, loading, signIn } = useAuth()
  const [searchParams] = useSearchParams()
  const initialView = searchParams.get('view')
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reportsLoading, setReportsLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [renameSaving, setRenameSaving] = useState(false)
  const [vaultModalOpen, setVaultModalOpen] = useState(false)
  const [vaultWordCount, setVaultWordCount] = useState<number | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTabFilter, setActiveTabFilter] = useState<'all' | 'resumes' | 'reports'>(
    initialView === 'reports' ? 'reports' : initialView === 'resumes' ? 'resumes' : 'all'
  )

  // Interactive enhancements state
  const [sortBy, setSortBy] = useState<'recent' | 'name_asc' | 'name_desc' | 'match_desc'>('recent')
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [companyFilter, setCompanyFilter] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState(1)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [cloningId, setCloningId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  // Quick Preview Slide-over Drawer
  const [previewResumeId, setPreviewResumeId] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<ResumeEditorDocument | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setPreviewResumeId(null)
      }
    }
    if (previewResumeId) {
      window.addEventListener('keydown', handleKeyDown)
      return () => window.removeEventListener('keydown', handleKeyDown)
    }
  }, [previewResumeId])

  useEffect(() => {
    const view = searchParams.get('view')
    if (view === 'reports' || view === 'resumes' || view === 'all') {
      setActiveTabFilter(view)
    }
  }, [searchParams])

  function showToast(msg: string) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3500)
  }

  function beginRename(resume: ManualResumeSummary) {
    setRenamingId(resume.id)
    setNameDraft(resume.display_name)
    setRenameError(null)
  }

  function cancelRename() {
    setRenamingId(null)
    setNameDraft('')
    setRenameError(null)
  }

  async function saveRename(resume: ManualResumeSummary) {
    const displayName = nameDraft.trim()
    if (!displayName) {
      setRenameError('Enter a name to help you identify this resume.')
      return
    }
    setRenameSaving(true)
    setRenameError(null)
    try {
      const updated = await renameManualResume(resume.id, displayName)
      setResumes((current) => current.map((item) => (item.id === resume.id ? { ...item, ...updated } : item)))
      cancelRename()
      showToast('Resume name updated successfully.')
    } catch (caught) {
      setRenameError(caught instanceof Error ? caught.message : 'Could not rename this resume.')
    } finally {
      setRenameSaving(false)
    }
  }

  // Duplicate / Branch Resume
  async function handleDuplicateResume(resume: ManualResumeSummary) {
    const flowId = startFlow('duplicate_resume')
    try {
      setCloningId(resume.id)
      const full = await getManualResume(resume.id)
      if (!full.document) throw new Error('No resume content to duplicate.')
      const copyName = `${resume.display_name} (Copy)`
      const created = await createManualResume(full.document.contact.full_name || resume.full_name, full.document)
      if (created.resume_id) {
        await renameManualResume(created.resume_id, copyName)
      }
      const updatedList = await getManualResumes()
      setResumes(updatedList)
      showToast(`Duplicated as "${copyName}"`)
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not duplicate resume.')
    } finally {
      setCloningId(null)
      clearFlow(flowId)
    }
  }

  // Direct PDF Download
  async function handleDownloadPdf(resume: ManualResumeSummary) {
    const flowId = startFlow('export_pdf')
    try {
      setDownloadingId(resume.id)
      showToast(`Preparing PDF for "${resume.display_name}"...`)
      const full = await getManualResume(resume.id)
      if (!full.document) throw new Error('No resume content to download.')
      const res = await downloadManualResumePdf(
        resume.id,
        full.document,
        full.decisions || [],
        full.presentation,
      )
      if (res.blob) {
        const url = URL.createObjectURL(res.blob)
        const a = document.createElement('a')
        a.href = url
        a.download = res.filename || `${resume.display_name.replace(/\s+/g, '_')}.pdf`
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
        showToast(`Downloaded "${resume.display_name}.pdf"`)
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not generate PDF right now.')
    } finally {
      setDownloadingId(null)
      clearFlow(flowId)
    }
  }

  // Open Quick Preview Drawer
  function openQuickPreview(resumeId: string) {
    setPreviewResumeId(resumeId)
    setPreviewLoading(true)
    setPreviewDoc(null)
    getManualResume(resumeId)
      .then((doc) => {
        setPreviewDoc(doc)
      })
      .catch(() => {
        showToast('Could not load preview details.')
      })
      .finally(() => {
        setPreviewLoading(false)
      })
  }

  function loadVaultStatus() {
    getCareerVault()
      .then((vault) => {
        const trimmed = (vault?.raw_content ?? '').trim()
        setVaultWordCount(trimmed ? trimmed.split(/\s+/).length : 0)
      })
      .catch(() => {
        setVaultWordCount(null)
      })
  }

  useEffect(() => {
    if (!user || !status?.resume_editor_available) return
    let active = true
    setReportsLoading(true)
    setLoadError(null)
    Promise.all([getOwnedReports(), getManualResumes()])
      .then(([ownedReports, manualResumes]) => {
        if (!active) return
        setReports(ownedReports)
        setResumes(manualResumes)
      })
      .catch((caught: Error) => {
        if (active) setLoadError(caught.message || 'Could not load your saved work.')
      })
      .finally(() => {
        if (active) setReportsLoading(false)
      })
    getCareerVault()
      .then((vault) => {
        if (!active) return
        const trimmed = (vault?.raw_content ?? '').trim()
        setVaultWordCount(trimmed ? trimmed.split(/\s+/).length : 0)
      })
      .catch(() => {
        if (active) setVaultWordCount(null)
      })
    return () => {
      active = false
    }
  }, [reloadToken, status?.resume_editor_available, user])

  // Extract detected target companies from reports for interactive filters
  const detectedCompanies = useMemo(() => {
    const set = new Set<string>()
    reports.forEach((r) => {
      if (r.target_company && r.target_company.trim()) {
        set.add(r.target_company.trim())
      }
    })
    return Array.from(set).sort()
  }, [reports])

  // High-level stats
  const matchScores = reports
    .map((r) => r.overall_match)
    .filter((s): s is number => s !== null && s !== undefined)
  const highestMatch = matchScores.length > 0 ? Math.max(...matchScores) : null
  const averageMatch = matchScores.length > 0 ? Math.round(matchScores.reduce((a, b) => a + b, 0) / matchScores.length) : null

  // Most recent resume for Hero Continue Working banner
  const mostRecentResume = useMemo(() => {
    if (resumes.length === 0) return null
    return [...resumes].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0]
  }, [resumes])

  // Search & Company Filter
  const query = searchQuery.trim().toLowerCase()
  const activeCompany = companyFilter?.trim().toLowerCase()

  const filteredResumes = useMemo(() => {
    let list = resumes.filter((r) => {
      if (activeCompany) {
        const matches = r.display_name.toLowerCase().includes(activeCompany)
        if (!matches) return false
      }
      if (!query) return true
      return (
        r.display_name.toLowerCase().includes(query) ||
        (r.full_name && r.full_name.toLowerCase().includes(query))
      )
    })

    if (sortBy === 'recent') {
      list = [...list].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    } else if (sortBy === 'name_asc') {
      list = [...list].sort((a, b) => a.display_name.localeCompare(b.display_name))
    } else if (sortBy === 'name_desc') {
      list = [...list].sort((a, b) => b.display_name.localeCompare(a.display_name))
    }
    return list
  }, [resumes, activeCompany, query, sortBy])

  const filteredReports = useMemo(() => {
    let list = reports.filter((r) => {
      if (activeCompany) {
        const matches = r.target_company && r.target_company.toLowerCase().includes(activeCompany)
        if (!matches) return false
      }
      if (!query) return true
      return (
        (r.target_role && r.target_role.toLowerCase().includes(query)) ||
        (r.target_company && r.target_company.toLowerCase().includes(query))
      )
    })

    if (sortBy === 'recent') {
      list = [...list].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    } else if (sortBy === 'match_desc') {
      list = [...list].sort((a, b) => (b.overall_match || 0) - (a.overall_match || 0))
    } else if (sortBy === 'name_asc') {
      list = [...list].sort((a, b) => reportLabel(a).localeCompare(reportLabel(b)))
    } else if (sortBy === 'name_desc') {
      list = [...list].sort((a, b) => reportLabel(b).localeCompare(reportLabel(a)))
    }
    return list
  }, [reports, activeCompany, query, sortBy])

  // Pagination for resumes when filtered
  const totalPages = Math.ceil(filteredResumes.length / PAGE_SIZE) || 1
  const paginatedResumes = useMemo(() => {
    if (activeTabFilter === 'all') {
      // In 'all' view, show top 6 resumes
      return filteredResumes.slice(0, 6)
    }
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredResumes.slice(start, start + PAGE_SIZE)
  }, [filteredResumes, activeTabFilter, currentPage])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500 dark:text-slate-400">Checking your account...</div>
  }

  if (!status?.resume_editor_available) {
    return (
      <section className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Resume Builder is temporarily unavailable</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-300">Please try again later.</p>
        <Link to="/" className="btn-primary mt-7">
          Back to analysis
        </Link>
      </section>
    )
  }

  if (!user) {
    return (
      <div className="relative min-h-[calc(100dvh-10rem)] flex items-center justify-center px-4 py-8">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-9 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 border border-brand-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-brand-400">
            <FileEdit className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-3 dark:bg-zinc-800 dark:text-zinc-300">
            <Lock className="h-3 w-3 text-slate-500 dark:text-zinc-400" aria-hidden="true" />
            Private Resume Editor
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight dark:text-white">Sign in to improve your resume</h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 max-w-sm mx-auto dark:text-zinc-400">
            Build from a conventional single-column template or improve an existing resume beside an exact PDF preview, then save and download it securely.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/70 p-5 text-left dark:border-zinc-800 dark:bg-zinc-950/60">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Save resume drafts and continue from any signed-in session.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Tailor a resume to job links and review ATS suggestions.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Generate an exact PDF after confirming every claim.</span>
              </li>
            </ul>
            <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center gap-2 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400 shrink-0" aria-hidden="true" />
              <span>AI changes stay as suggestions until you review and apply them.</span>
            </div>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-slate-900 hover:bg-brand-600 text-white font-bold text-sm shadow-xs transition-colors flex items-center justify-center gap-2 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            onClick={() => signIn('/resume-editor')}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <p className="mt-4 text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
            Just want a quick PDF?{' '}
            <Link to="/resume-editor/guest" className="font-semibold text-brand-700 hover:text-brand-800 hover:underline dark:text-brand-400 dark:hover:text-brand-300">
              Try it without an account →
            </Link>
          </p>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
            <span>Private & encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="relative w-full">
      {/* Floating Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-2xl border border-zinc-800 bg-slate-900 dark:bg-zinc-900 text-white px-4 py-3 text-xs font-semibold shadow-2xl backdrop-blur-md"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Header & Fast Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-5 dark:border-zinc-800">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-semibold tracking-wider text-slate-700 uppercase dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
            RESUME WORKSPACE • COMMAND CENTER
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">My resumes</h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-zinc-400">
            Manage your saved drafts, tailored job reports, and career accomplishments in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setVaultModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs transition-colors duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.97] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
          >
            <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" /> Career Vault
          </button>
          <Link
            to="/analyze"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs transition-colors duration-150 ease-out hover:border-slate-300 hover:bg-slate-50 active:scale-[0.97] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
          >
            <Target className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" /> Analyze for a job
          </Link>
          <Link
            to="/resume-editor/new"
            className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-brand-600 px-4 py-2.5 text-sm font-bold text-white shadow-xs transition-colors duration-150 ease-out active:scale-[0.97] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Create new resume
          </Link>
        </div>
      </div>

      {/* Interactive Top Stat Metrics Banner */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Metric 1: Resumes */}
        <button
          type="button"
          onClick={() => {
            setActiveTabFilter('resumes')
            setCompanyFilter(null)
            setCurrentPage(1)
          }}
          className={`text-left rounded-2xl border p-4 shadow-sm backdrop-blur-sm transition-[transform,box-shadow,border-color] duration-150 ease-out hover:scale-[1.01] hover:shadow-md active:scale-[0.98] ${
            activeTabFilter === 'resumes'
              ? 'border-brand-500 bg-brand-50/80 dark:bg-brand-950/40 ring-2 ring-brand-500/20'
              : 'border-slate-200/80 bg-white/70 dark:border-slate-800/80 dark:bg-slate-900/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Resumes</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">{resumes.length}</div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Saved editable drafts • Filter</p>
        </button>

        {/* Metric 2: Target Roles */}
        <button
          type="button"
          onClick={() => {
            setActiveTabFilter('reports')
            setCompanyFilter(null)
            setCurrentPage(1)
          }}
          className={`text-left rounded-2xl border p-4 shadow-sm backdrop-blur-sm transition-[transform,box-shadow,border-color] duration-150 ease-out hover:scale-[1.01] hover:shadow-md active:scale-[0.98] ${
            activeTabFilter === 'reports'
              ? 'border-sky-500 bg-sky-50/80 dark:bg-sky-950/40 ring-2 ring-sky-500/20'
              : 'border-slate-200/80 bg-white/70 dark:border-slate-800/80 dark:bg-slate-900/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Target Roles</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <Briefcase className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">{reports.length}</div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Readiness reports • Filter</p>
        </button>

        {/* Metric 3: Top Match Score */}
        <button
          type="button"
          onClick={() => {
            setActiveTabFilter('reports')
            setSortBy('match_desc')
            setCompanyFilter(null)
            setCurrentPage(1)
          }}
          className={`text-left rounded-2xl border p-4 shadow-sm backdrop-blur-sm transition-[transform,box-shadow,border-color] duration-150 ease-out hover:scale-[1.01] hover:shadow-md active:scale-[0.98] ${
            sortBy === 'match_desc' && activeTabFilter === 'reports'
              ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 ring-2 ring-emerald-500/20'
              : 'border-slate-200/80 bg-white/70 dark:border-slate-800/80 dark:bg-slate-900/60'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Top Match Score</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Zap className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            <AnimatedScore value={highestMatch} fallback="--" />
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {averageMatch !== null ? `Average match: ${averageMatch}% • Sort` : 'No reports yet'}
          </p>
        </button>

        {/* Metric 4: Brag Sheet */}
        <button
          type="button"
          onClick={() => setVaultModalOpen(true)}
          className="text-left rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm transition-[transform,box-shadow,border-color] duration-150 ease-out hover:scale-[1.01] hover:shadow-md hover:border-purple-500/50 active:scale-[0.98] dark:border-slate-800/80 dark:bg-slate-900/60"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Career Vault</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {vaultWordCount === null ? '--' : vaultWordCount > 0 ? `${vaultWordCount} words` : 'Empty'}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {vaultWordCount && vaultWordCount > 0 ? 'Master accomplishments • Open' : 'Add accomplishments • Open'}
          </p>
        </button>
      </div>

      {/* Main 3-Panel Command Center Layout */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Nav Rail (Col 1 to 2 on XL / Col 1 to 3 on LG) */}
        <aside className="lg:col-span-3 xl:col-span-2 space-y-4">
          <nav aria-label="Dashboard views" className="rounded-2xl border border-slate-200/80 bg-white/70 p-2.5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/60 space-y-1">
            <button
              type="button"
              onClick={() => {
                setActiveTabFilter('all')
                setCompanyFilter(null)
                setCurrentPage(1)
              }}
              className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition-colors active:scale-[0.98] ${
                activeTabFilter === 'all' && !companyFilter
                  ? 'text-brand-700 dark:text-brand-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {activeTabFilter === 'all' && !companyFilter && (
                <motion.div
                  layoutId="navRailActivePill"
                  className="absolute inset-0 rounded-xl bg-brand-50/90 dark:bg-brand-950/60 border border-brand-200/60 dark:border-brand-800/60"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                />
              )}
              <div className="relative z-10 flex items-center gap-2.5">
                <FolderKanban className="h-4 w-4" />
                <span>All Work</span>
              </div>
              <span className="relative z-10 text-xs px-2 py-0.5 rounded-full bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {resumes.length + reports.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTabFilter('resumes')
                setCompanyFilter(null)
                setCurrentPage(1)
              }}
              className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition-colors active:scale-[0.98] ${
                activeTabFilter === 'resumes' && !companyFilter
                  ? 'text-brand-700 dark:text-brand-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {activeTabFilter === 'resumes' && !companyFilter && (
                <motion.div
                  layoutId="navRailActivePill"
                  className="absolute inset-0 rounded-xl bg-brand-50/90 dark:bg-brand-950/60 border border-brand-200/60 dark:border-brand-800/60"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                />
              )}
              <div className="relative z-10 flex items-center gap-2.5">
                <FileText className="h-4 w-4" />
                <span>Resumes</span>
              </div>
              <span className="relative z-10 text-xs px-2 py-0.5 rounded-full bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {resumes.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTabFilter('reports')
                setCompanyFilter(null)
                setCurrentPage(1)
              }}
              className={`relative w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition-colors active:scale-[0.98] ${
                activeTabFilter === 'reports' && !companyFilter
                  ? 'text-brand-700 dark:text-brand-300'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {activeTabFilter === 'reports' && !companyFilter && (
                <motion.div
                  layoutId="navRailActivePill"
                  className="absolute inset-0 rounded-xl bg-brand-50/90 dark:bg-brand-950/60 border border-brand-200/60 dark:border-brand-800/60"
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                />
              )}
              <div className="relative z-10 flex items-center gap-2.5">
                <Target className="h-4 w-4" />
                <span>Target Reports</span>
              </div>
              <span className="relative z-10 text-xs px-2 py-0.5 rounded-full bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {reports.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setVaultModalOpen(true)}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition"
            >
              <div className="flex items-center gap-2.5">
                <Sparkles className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                <span>Master Accomplishments</span>
              </div>
            </button>

            <div className="my-2 border-t border-slate-200/60 dark:border-slate-800/60" />

            <div className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Workflows
            </div>

            <Link
              to="/cover-letter"
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition"
            >
              <Mail className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>Cover Letters</span>
            </Link>

            <Link
              to="/outreach"
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition"
            >
              <Send className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>Recruiter Outreach</span>
            </Link>
          </nav>

          {/* Quick Tip Box */}
          <div className="rounded-2xl border border-brand-500/20 bg-brand-50/50 p-4 dark:border-brand-900/40 dark:bg-brand-950/20">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">
              <Zap className="h-3.5 w-3.5" />
              <span>ATS Advice</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Always tailor bullets using direct keywords from the job description before downloading your final PDF.
            </p>
          </div>
        </aside>

        {/* Center Panel: Workspace & Interactive Stream */}
        <main className="lg:col-span-6 xl:col-span-7 space-y-6">
          {/* Hero Banner: Continue Where You Left Off */}
          {resumes.length > 1 && mostRecentResume && !searchQuery && !companyFilter && (
            <div className="relative overflow-hidden rounded-3xl border border-brand-500/30 bg-gradient-to-r from-brand-500/10 via-sky-500/10 to-transparent p-5 backdrop-blur-md shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-brand-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-700 dark:text-brand-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-brand-500 animate-pulse" />
                    Continue where you left off
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                    Jump back into “{mostRecentResume.display_name}”
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                    <Clock className="h-3 w-3" />
                    <span>Last edited {new Date(mostRecentResume.updated_at).toLocaleDateString()}</span>
                    <span>•</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">ATS Ready</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openQuickPreview(mostRecentResume.id)}
                    className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.97] dark:border-slate-700 dark:bg-slate-800/90 dark:text-slate-200 dark:hover:bg-slate-700 transition-[transform,background-color] duration-150 ease-out"
                  >
                    <Eye className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                    <span>Quick Preview</span>
                  </button>
                  <Link
                    to={`/resume/${mostRecentResume.id}`}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-sky-600 px-4 py-1.5 text-xs font-bold text-white shadow-sm hover:from-brand-500 hover:to-sky-500 active:scale-[0.97] transition-[transform,background-color] duration-150 ease-out"
                  >
                    <span>Resume Editing</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          )}

          {/* Interactive Toolbar: Search + Sort + View Mode */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Search Bar */}
              <div className="relative flex-1 min-w-[220px]">
                <label htmlFor="dashboard-search-input" className="sr-only">
                  Search resumes and target roles
                </label>
                <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-slate-400">
                  <Search className="h-4 w-4" aria-hidden="true" />
                </div>
                <input
                  id="dashboard-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                  placeholder="Search resumes, target roles, or companies..."
                  className="w-full rounded-2xl border border-slate-200/80 bg-white/80 py-2 pl-10 pr-9 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 shadow-sm backdrop-blur-sm transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-800/80 dark:bg-slate-900/70 dark:text-white"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setCurrentPage(1)
                    }}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    aria-label="Clear search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Sort Selector */}
              <div className="flex items-center gap-1.5">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  aria-label="Sort work by"
                  className="rounded-xl border border-slate-200/80 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/70 dark:text-slate-200 focus:border-brand-500 focus:outline-none"
                >
                  <option value="recent">Recently updated</option>
                  <option value="name_asc">Name (A → Z)</option>
                  <option value="name_desc">Name (Z → A)</option>
                  <option value="match_desc">Highest ATS Match</option>
                </select>

                {/* View Mode Toggle */}
                <div className="inline-flex rounded-xl border border-slate-200/80 bg-white/80 p-0.5 shadow-sm dark:border-slate-800/80 dark:bg-slate-900/70">
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List view"
                    className={`relative rounded-lg p-1.5 transition-colors active:scale-[0.92] ${
                      viewMode === 'list'
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                    }`}
                  >
                    {viewMode === 'list' && (
                      <motion.div
                        layoutId="viewModePill"
                        className="absolute inset-0 rounded-lg bg-slate-200/80 dark:bg-slate-800 shadow-sm"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                    <List className="relative z-10 h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid view"
                    className={`relative rounded-lg p-1.5 transition-colors active:scale-[0.92] ${
                      viewMode === 'grid'
                        ? 'text-slate-900 dark:text-white'
                        : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-300'
                    }`}
                  >
                    {viewMode === 'grid' && (
                      <motion.div
                        layoutId="viewModePill"
                        className="absolute inset-0 rounded-lg bg-slate-200/80 dark:bg-slate-800 shadow-sm"
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                      />
                    )}
                    <LayoutGrid className="relative z-10 h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Company Filter Tag */}
            {companyFilter && (
              <div className="flex items-center gap-2 pt-0.5">
                <span className="text-xs text-slate-500 dark:text-slate-400">Target company filter:</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 border border-brand-200 px-2.5 py-0.5 text-xs font-bold text-brand-700 dark:bg-brand-950/60 dark:border-brand-800 dark:text-brand-300">
                  <span>{companyFilter}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setCompanyFilter(null)
                      setCurrentPage(1)
                    }}
                    className="hover:text-brand-950 dark:hover:text-white"
                    aria-label="Clear company filter"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              </div>
            )}
          </div>

          {reportsLoading && <SavedWorkLoading />}

          {!reportsLoading && loadError && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 dark:border-rose-900/60 dark:bg-rose-950/40" role="alert">
              <h2 className="font-semibold text-rose-900 dark:text-rose-200">Could not load your saved work</h2>
              <p className="mt-1 text-sm text-rose-800 dark:text-rose-300">{loadError}</p>
              <button
                type="button"
                onClick={() => setReloadToken((value) => value + 1)}
                className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-800 hover:text-rose-900 dark:text-rose-300 dark:hover:text-rose-200"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
              </button>
            </div>
          )}

          {/* Resumes Section */}
          {!reportsLoading && !loadError && (activeTabFilter === 'all' || activeTabFilter === 'resumes') && (
            <section>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Your resumes</h2>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                  {filteredResumes.length} {filteredResumes.length === 1 ? 'resume' : 'resumes'}
                </span>
              </div>

              {paginatedResumes.length > 0 ? (
                viewMode === 'list' ? (
                  // List View Mode
                  <div className="space-y-3">
                    {paginatedResumes.map((resume) => (
                      <div
                        key={resume.id}
                        className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/70 p-4 sm:p-5 shadow-sm backdrop-blur-sm transition-[transform,border-color,background-color,box-shadow] duration-150 ease-out hover:border-brand-500/30 hover:bg-white hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-500/30 dark:hover:bg-slate-900"
                      >
                        <div className="min-w-0 flex-1">
                          {renamingId === resume.id ? (
                            <div className="max-w-md">
                              <label className="sr-only" htmlFor={`resume-name-${resume.id}`}>
                                Resume name
                              </label>
                              <input
                                id={`resume-name-${resume.id}`}
                                value={nameDraft}
                                onChange={(event) => setNameDraft(event.target.value)}
                                maxLength={120}
                                disabled={renameSaving}
                                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold text-slate-900 shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:ring-brand-900"
                                aria-describedby={renameError ? `resume-name-error-${resume.id}` : undefined}
                                autoFocus
                              />
                              {renameError && (
                                <p id={`resume-name-error-${resume.id}`} className="mt-1 text-sm text-rose-700 dark:text-rose-400" role="alert">
                                  {renameError}
                                </p>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{resume.display_name}</div>
                              <span className="hidden sm:inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">
                                ATS Ready
                              </span>
                            </div>
                          )}
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>Updated {new Date(resume.updated_at).toLocaleDateString()}</span>
                            <span>•</span>
                            <Link
                              to={`/cover-letter?resumeId=${resume.id}`}
                              className="text-brand-600 hover:underline dark:text-brand-400"
                            >
                              Cover Letter
                            </Link>
                            <span>•</span>
                            <Link
                              to={`/outreach?resumeId=${resume.id}`}
                              className="text-sky-600 hover:underline dark:text-sky-400"
                            >
                              Outreach
                            </Link>
                          </div>
                        </div>

                        {/* Card Actions */}
                        <div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
                          {renamingId === resume.id ? (
                            <>
                              <button
                                type="button"
                                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition disabled:opacity-50"
                                onClick={() => void saveRename(resume)}
                                disabled={renameSaving}
                              >
                                <Check className="h-4 w-4" aria-hidden="true" /> {renameSaving ? 'Saving...' : 'Save name'}
                              </button>
                              <button
                                type="button"
                                className="inline-flex min-h-10 items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                                onClick={cancelRename}
                                disabled={renameSaving}
                              >
                                <X className="h-4 w-4" aria-hidden="true" /> Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              {/* Quick Preview Button */}
                              <button
                                type="button"
                                onClick={() => openQuickPreview(resume.id)}
                                title="Quick preview resume"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:scale-[0.92] dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 transition-[transform,background-color,color] duration-150 ease-out"
                              >
                                <Eye className="h-4 w-4" />
                              </button>

                              {/* Duplicate Button */}
                              <button
                                type="button"
                                onClick={() => void handleDuplicateResume(resume)}
                                disabled={cloningId === resume.id}
                                title="Duplicate resume"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:scale-[0.92] dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 transition-[transform,background-color,color] duration-150 ease-out disabled:opacity-50"
                              >
                                <Copy className={`h-4 w-4 ${cloningId === resume.id ? 'animate-spin' : ''}`} />
                              </button>

                              {/* Download PDF Button */}
                              <button
                                type="button"
                                onClick={() => void handleDownloadPdf(resume)}
                                disabled={downloadingId === resume.id}
                                title="Download PDF directly"
                                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200/80 bg-white/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900 active:scale-[0.92] dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 transition-[transform,background-color,color] duration-150 ease-out disabled:opacity-50"
                              >
                                <Download className={`h-4 w-4 ${downloadingId === resume.id ? 'animate-bounce' : ''}`} />
                              </button>

                              {/* Rename Button */}
                              <button
                                type="button"
                                className="inline-flex min-h-9 items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.96] hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                                onClick={() => beginRename(resume)}
                                disabled={renameSaving}
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Rename
                              </button>
                            </>
                          )}

                          <Link
                            to={`/resume/${resume.id}`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 px-3.5 py-2 text-xs sm:text-sm font-semibold text-brand-700 transition-[transform,background-color,border-color] duration-150 ease-out hover:border-brand-500/60 hover:bg-brand-500/20 active:scale-[0.97] dark:text-brand-300 dark:hover:bg-brand-500/25"
                          >
                            Continue editing <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  // Grid View Mode
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {paginatedResumes.map((resume) => (
                      <div
                        key={resume.id}
                        className="group flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-sm transition-[transform,border-color,background-color,box-shadow] duration-150 ease-out hover:border-brand-500/30 hover:bg-white hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-500/30 dark:hover:bg-slate-900"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                              <FileText className="h-4 w-4" />
                            </div>
                            <span className="inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">
                              ATS Ready
                            </span>
                          </div>

                          <h3 className="mt-3 font-semibold text-slate-900 dark:text-slate-100 line-clamp-2">
                            {resume.display_name}
                          </h3>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Updated {new Date(resume.updated_at).toLocaleDateString()}
                          </p>
                        </div>

                        <div className="mt-4 pt-3 border-t border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openQuickPreview(resume.id)}
                              title="Quick preview"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.92] transition-[transform,background-color] duration-150 ease-out"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDuplicateResume(resume)}
                              title="Duplicate"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.92] transition-[transform,background-color] duration-150 ease-out"
                            >
                              <Copy className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadPdf(resume)}
                              title="Download PDF"
                              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.92] transition-[transform,background-color] duration-150 ease-out"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                          </div>

                          <Link
                            to={`/resume/${resume.id}`}
                            className="inline-flex items-center gap-1 rounded-xl bg-brand-500/10 px-3 py-1.5 text-xs font-semibold text-brand-700 hover:bg-brand-500/20 active:scale-[0.97] dark:text-brand-300 transition-[transform,background-color] duration-150 ease-out"
                          >
                            Continue editing <ArrowRight className="h-3 w-3" />
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : resumes.length > 0 && (searchQuery || companyFilter) ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-6 text-center text-sm text-slate-500 dark:border-slate-800/80 dark:bg-slate-900/60">
                  No resumes found matching your filter criteria.
                </div>
              ) : null}

              {/* Resumes Pagination Controls */}
              {activeTabFilter === 'resumes' && totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between border-t border-slate-200/60 dark:border-slate-800/60 pt-3 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    Showing {(currentPage - 1) * PAGE_SIZE + 1} to{' '}
                    {Math.min(currentPage * PAGE_SIZE, filteredResumes.length)} of {filteredResumes.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Previous
                    </button>
                    <span className="px-2 font-semibold text-slate-900 dark:text-white">
                      Page {currentPage} of {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 transition"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Reports Section */}
          {!reportsLoading && !loadError && (activeTabFilter === 'all' || activeTabFilter === 'reports') && (
            <section className={activeTabFilter === 'all' && resumes.length > 0 ? 'mt-8' : ''}>
              <div className="mb-3">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">Improve for a target role</h2>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  These resumes include suggestions grounded in a readiness report.
                </p>
              </div>

              {filteredReports.length > 0 ? (
                <div className="space-y-3">
                  {filteredReports.map((report) => (
                    <div
                      key={report.id}
                      className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-sm transition-[transform,border-color,background-color,box-shadow] duration-150 ease-out hover:border-brand-500/30 hover:bg-white hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-500/30 dark:hover:bg-slate-900"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-slate-900 dark:text-slate-100">{reportLabel(report)}</div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span>{new Date(report.created_at).toLocaleDateString()}</span>
                          {report.target_company && <span>· {report.target_company}</span>}
                          {report.overall_match !== null && report.overall_match !== undefined && (
                            <span className="rounded-full border border-brand-500/25 bg-brand-500/10 px-2 py-0.5 font-semibold text-brand-700 dark:text-brand-300">
                              {report.overall_match}% match
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <Link
                          to={`/report/${report.id}`}
                          className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.97] hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          View report
                        </Link>
                        <Link
                          to={`/report/${report.id}/resume`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-2 text-sm font-semibold text-brand-700 transition-[transform,background-color,border-color] duration-150 ease-out hover:border-brand-500/60 hover:bg-brand-500/20 active:scale-[0.97] dark:text-brand-300 dark:hover:bg-brand-500/25"
                        >
                          Improve resume <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : reports.length > 0 && (searchQuery || companyFilter) ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-6 text-center text-sm text-slate-500 dark:border-slate-800/80 dark:bg-slate-900/60">
                  No target role reports found matching your filter criteria.
                </div>
              ) : activeTabFilter === 'reports' && reports.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-8 text-center text-slate-600 dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-400">
                  <Target className="mx-auto h-8 w-8 text-sky-500/80 mb-2" />
                  <p className="font-semibold text-slate-900 dark:text-white">No target role reports yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto">
                    Compare your resume against a real job description to generate role-specific reports and tailored resume suggestions.
                  </p>
                  <Link
                    to="/analyze"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-500/10 border border-brand-500/30 px-3.5 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-500/20 dark:text-brand-300 transition"
                  >
                    <Target className="h-3.5 w-3.5" /> Analyze for a job
                  </Link>
                </div>
              ) : null}
            </section>
          )}

          {/* Empty State */}
          {!reportsLoading && !loadError && reports.length === 0 && resumes.length === 0 && (
            <section className="rounded-3xl border border-slate-200/80 bg-white/70 px-5 py-12 text-center shadow-sm backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/60">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-300">
                <FileEdit className="h-7 w-7" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">No saved resumes yet</h2>
              <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                Start from scratch or import an existing resume. You can tailor it to a job after the content is ready.
              </p>
              <Link
                to="/resume-editor/new"
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-brand-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-colors active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Create your first resume
              </Link>
            </section>
          )}
        </main>

        {/* Right Panel: Target Companies & Quick Actions */}
        <aside className="lg:col-span-3 space-y-5">
          {/* Target Companies Interactive Filter Hub */}
          {detectedCompanies.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/60">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Briefcase className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                  <span>Target Companies</span>
                </h3>
                {companyFilter && (
                  <button
                    type="button"
                    onClick={() => setCompanyFilter(null)}
                    className="text-[11px] font-semibold text-brand-600 hover:underline dark:text-brand-400"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {detectedCompanies.map((comp) => {
                  const isSelected = companyFilter?.toLowerCase() === comp.toLowerCase()
                  return (
                    <button
                      key={comp}
                      type="button"
                      onClick={() => {
                        setCompanyFilter(isSelected ? null : comp)
                        setCurrentPage(1)
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold transition-[transform,background-color,border-color] duration-150 ease-out active:scale-[0.95] ${
                        isSelected
                          ? 'bg-brand-600 text-white shadow-sm'
                          : 'border border-slate-200/80 bg-white dark:border-slate-700/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-brand-500/50'
                      }`}
                    >
                      <span>{comp}</span>
                      {isSelected && <X className="h-3 w-3" />}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Report Match Snapshot Widget (real data only) */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/60">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Report Snapshot</h3>
              {reports.length > 0 && (
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 border border-slate-200/80 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700">
                  {reports.length} report{reports.length === 1 ? '' : 's'}
                </span>
              )}
            </div>

            {highestMatch !== null ? (
              <div className="mt-4 flex items-center gap-4">
                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-sky-600 text-white font-black text-xl shadow-md shadow-brand-500/20">
                  <AnimatedScore value={highestMatch} fallback="--" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">Highest Job Match</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {averageMatch !== null
                      ? `Average across ${matchScores.length} analyzed role${matchScores.length === 1 ? '' : 's'}: ${averageMatch}%.`
                      : 'Based on your saved readiness reports.'}
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-2">
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  No readiness reports yet. Analyze a resume against a real job description to see your match score and skill gaps.
                </p>
                <Link
                  to="/analyze"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline dark:text-sky-400"
                >
                  <span>Run your first analysis</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            )}

            <div className="mt-4 space-y-2 border-t border-slate-200/60 pt-3.5 dark:border-slate-800/60 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Saved resumes</span>
                <span className="font-semibold text-slate-900 dark:text-white">{resumes.length}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400">Career Vault</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {vaultWordCount === null ? '--' : vaultWordCount > 0 ? `${vaultWordCount} words` : 'Empty'}
                </span>
              </div>
            </div>
          </div>

          {/* Quick Actions Widget */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/60">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Quick Actions</h3>
            <div className="space-y-2">
              <Link
                to="/resume-editor/new"
                className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200/60 bg-white/80 hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:bg-slate-800 dark:text-slate-200 transition"
              >
                <span className="flex items-center gap-2">
                  <FilePlus2 className="h-4 w-4 text-brand-600 dark:text-brand-400" /> New Resume Draft
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>

              <button
                type="button"
                onClick={() => setVaultModalOpen(true)}
                className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200/60 bg-white/80 hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98] text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:bg-slate-800 dark:text-slate-200 transition-[transform,background-color,border-color] duration-150 ease-out"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-600 dark:text-purple-400" /> Open Master Brag Sheet
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <Link
                to="/analyze"
                className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200/60 bg-white/80 hover:bg-slate-50 hover:border-slate-300 active:scale-[0.98] text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:bg-slate-800 dark:text-slate-200 transition-[transform,background-color,border-color] duration-150 ease-out"
              >
                <span className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-sky-600 dark:text-sky-400" /> Analyze Job Link
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </Link>
            </div>
          </div>
        </aside>
      </div>

      {/* Quick Preview Slide-over Drawer */}
      <AnimatePresence>
        {previewResumeId && (
          <div className="fixed inset-0 z-50 overflow-hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setPreviewResumeId(null)}
            />

            <div className="fixed inset-y-0 right-0 flex max-w-full pl-10 pointer-events-none">
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                className="w-screen max-w-md bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 p-6 flex flex-col shadow-2xl overflow-y-auto overscroll-contain pointer-events-auto h-full max-h-[100dvh]"
              >
              <div className="flex items-center justify-between pb-4 border-b border-slate-200/80 dark:border-slate-800/80">
                <div className="flex items-center gap-2">
                  <div className="grid h-8 w-8 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate max-w-[240px]">
                      {previewDoc?.display_name || 'Resume Details'}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Quick Preview</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPreviewResumeId(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Close preview"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {previewLoading ? (
                <div className="mt-4 flex-1 space-y-5 animate-pulse" aria-label="Loading resume preview">
                  {/* Contact header skeleton */}
                  <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-2">
                    <div className="h-4 w-36 bg-slate-200 dark:bg-slate-700 rounded-md" />
                    <div className="h-3 w-48 bg-slate-200/70 dark:bg-slate-700/70 rounded-md" />
                  </div>

                  {/* Summary skeleton */}
                  <div className="space-y-2">
                    <div className="h-3 w-20 bg-slate-200 dark:bg-slate-700 rounded-md" />
                    <div className="space-y-1.5 rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                      <div className="h-2.5 w-full bg-slate-200/80 dark:bg-slate-700/80 rounded" />
                      <div className="h-2.5 w-5/6 bg-slate-200/80 dark:bg-slate-700/80 rounded" />
                      <div className="h-2.5 w-2/3 bg-slate-200/80 dark:bg-slate-700/80 rounded" />
                    </div>
                  </div>

                  {/* Experience skeleton */}
                  <div className="space-y-2">
                    <div className="h-3 w-24 bg-slate-200 dark:bg-slate-700 rounded-md" />
                    <div className="space-y-2 rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                      <div className="flex justify-between">
                        <div className="h-3 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
                        <div className="h-3 w-16 bg-slate-200/70 dark:bg-slate-700/70 rounded" />
                      </div>
                      <div className="h-2.5 w-11/12 bg-slate-200/60 dark:bg-slate-700/60 rounded" />
                      <div className="h-2.5 w-4/5 bg-slate-200/60 dark:bg-slate-700/60 rounded" />
                    </div>
                  </div>

                  {/* Skills skeleton */}
                  <div className="space-y-2">
                    <div className="h-3 w-16 bg-slate-200 dark:bg-slate-700 rounded-md" />
                    <div className="flex flex-wrap gap-1.5">
                      <div className="h-5 w-14 rounded-md bg-slate-200/70 dark:bg-slate-700/70" />
                      <div className="h-5 w-20 rounded-md bg-slate-200/70 dark:bg-slate-700/70" />
                      <div className="h-5 w-16 rounded-md bg-slate-200/70 dark:bg-slate-700/70" />
                      <div className="h-5 w-12 rounded-md bg-slate-200/70 dark:bg-slate-700/70" />
                    </div>
                  </div>
                </div>
              ) : previewDoc?.document ? (
                <div className="mt-4 flex-1 space-y-5 text-xs text-slate-700 dark:text-slate-300">
                  {/* Contact header */}
                  <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 space-y-1">
                    <div className="font-bold text-sm text-slate-900 dark:text-white">
                      {previewDoc.document.contact.full_name}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-3 gap-y-1 break-all">
                      {previewDoc.document.contact.email && <span className="break-all">{previewDoc.document.contact.email}</span>}
                      {previewDoc.document.contact.location && <span>{previewDoc.document.contact.location}</span>}
                    </div>
                  </div>

                  {/* Summary */}
                  {previewDoc.document.summary && (
                    <div>
                      <div className="font-bold uppercase tracking-wider text-[10px] text-slate-400 mb-1">
                        Professional Summary
                      </div>
                      <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                        {previewDoc.document.summary}
                      </p>
                    </div>
                  )}

                  {/* Experience */}
                  {previewDoc.document.experience?.length > 0 && (
                    <div>
                      <div className="font-bold uppercase tracking-wider text-[10px] text-slate-400 mb-2">
                        Work Experience ({previewDoc.document.experience.length})
                      </div>
                      <div className="space-y-3">
                        {previewDoc.document.experience.map((exp) => (
                          <div key={exp.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-3 space-y-1">
                            <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                              <span>{exp.title}</span>
                              <span className="text-[10px] text-slate-400">{exp.start_date} - {exp.end_date || 'Present'}</span>
                            </div>
                            <div className="text-slate-500 dark:text-slate-400 font-medium">{exp.organization}</div>
                            {exp.bullets?.length > 0 && (
                              <ul className="mt-1 list-disc list-inside space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                                {exp.bullets.slice(0, 2).map((b) => (
                                  <li key={b.id} className="line-clamp-2">{b.text}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Skills */}
                  {previewDoc.document.skills?.length > 0 && (
                    <div>
                      <div className="font-bold uppercase tracking-wider text-[10px] text-slate-400 mb-2">
                        Core Competencies & Skills
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {previewDoc.document.skills.flatMap((s) => s.skills).map((skill, i) => (
                          <span
                            key={i}
                            className="rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-12 text-center text-xs text-slate-500">
                  No preview available.
                </div>
              )}

              {/* Drawer Bottom Actions */}
              <div className="mt-auto pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
                <Link
                  to={`/resume/${previewResumeId}`}
                  className="w-full inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand-600 hover:bg-brand-700 active:scale-[0.98] text-white font-bold text-xs shadow-md transition-[transform,background-color] duration-150 ease-out"
                >
                  <span>Continue in Full Editor</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>

                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to={`/cover-letter?resumeId=${previewResumeId}`}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-[transform,background-color,border-color] duration-150 ease-out"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Cover Letter</span>
                  </Link>
                  <Link
                    to={`/outreach?resumeId=${previewResumeId}`}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 active:scale-[0.97] transition-[transform,background-color,border-color] duration-150 ease-out"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Outreach</span>
                  </Link>
                </div>
              </div>
            </motion.aside>
          </div>
        </div>
      )}
    </AnimatePresence>

      {vaultModalOpen && (
        <CareerVaultModal
          open={vaultModalOpen}
          onClose={() => {
            setVaultModalOpen(false)
            loadVaultStatus()
          }}
        />
      )}
    </div>
  )
}
