import { useEffect, useMemo, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  FileEdit,
  FilePlus2,
  FileText,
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
  X,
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
  return report.target_role || report.target_company || report.candidate_name || 'Resume readiness report'
}

function formatDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

const SCORE_RING_CIRCUMFERENCE = 2 * Math.PI * 15

function scoreRingStyle(score: number | null | undefined) {
  if (score == null) {
    return {
      strokeClass: 'stroke-slate-300 dark:stroke-zinc-700',
      textClass: 'text-slate-500 dark:text-zinc-400',
      badgeClass: 'border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300',
      offset: SCORE_RING_CIRCUMFERENCE,
    }
  }
  const clamped = Math.max(0, Math.min(100, score))
  const offset = SCORE_RING_CIRCUMFERENCE * (1 - clamped / 100)
  if (clamped >= 75) {
    return {
      strokeClass: 'stroke-emerald-600 dark:stroke-emerald-400',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300',
      offset,
    }
  }
  if (clamped >= 60) {
    return {
      strokeClass: 'stroke-amber-500 dark:stroke-amber-400',
      textClass: 'text-amber-700 dark:text-amber-400',
      badgeClass: 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300',
      offset,
    }
  }
  return {
    strokeClass: 'stroke-rose-600 dark:stroke-rose-400',
    textClass: 'text-rose-700 dark:text-rose-400',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-300',
    offset,
  }
}

function SavedWorkLoading() {
  return (
    <div className="py-6" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading saved resumes and reports</span>
      <div className="animate-pulse space-y-3">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/70">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-zinc-800" />
              <div className="h-3 w-1/5 rounded bg-slate-100 dark:bg-zinc-800/70" />
            </div>
            <div className="h-9 w-28 rounded-xl bg-slate-200 dark:bg-zinc-800" />
          </div>
        ))}
      </div>
    </div>
  )
}

const PAGE_SIZE = 10
const OVERVIEW_LIMIT = 6

export default function ResumeEditorStartPage() {
  const { user, status, loading, signIn } = useAuth()
  const [searchParams] = useSearchParams()
  const initialView = searchParams.get('view')
  const coverLetterAvailable = status?.cover_letter_available !== false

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
    initialView === 'reports' ? 'reports' : initialView === 'resumes' ? 'resumes' : 'all',
  )
  const [sortBy, setSortBy] = useState<'recent' | 'name_asc' | 'name_desc' | 'match_desc'>('recent')
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list')
  const [companyFilter, setCompanyFilter] = useState<string | null>(null)
  const [resumePage, setResumePage] = useState(1)
  const [reportPage, setReportPage] = useState(1)

  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [cloningId, setCloningId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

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

  useEffect(() => {
    if (!user) return
    const handleVaultUpdate = (event: Event) => {
      const detail = (event as CustomEvent<{ raw_content?: string }>).detail
      if (!detail || typeof detail.raw_content !== 'string') return
      const trimmed = detail.raw_content.trim()
      setVaultWordCount(trimmed ? trimmed.split(/\s+/).length : 0)
    }
    window.addEventListener('tryresumeiq:vault-updated', handleVaultUpdate)
    return () => window.removeEventListener('tryresumeiq:vault-updated', handleVaultUpdate)
  }, [user])

  function showToast(msg: string) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(null), 3500)
  }

  function resetPagination() {
    setResumePage(1)
    setReportPage(1)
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
      showToast('Resume name updated.')
    } catch (caught) {
      setRenameError(caught instanceof Error ? caught.message : 'Could not rename this resume.')
    } finally {
      setRenameSaving(false)
    }
  }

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

  const detectedCompanies = useMemo(() => {
    const set = new Set<string>()
    reports.forEach((r) => {
      if (r.target_company && r.target_company.trim()) {
        set.add(r.target_company.trim())
      }
    })
    return Array.from(set).sort()
  }, [reports])

  const matchScores = reports
    .map((r) => r.overall_match)
    .filter((s): s is number => s !== null && s !== undefined)
  const highestMatch = matchScores.length > 0 ? Math.max(...matchScores) : null
  const averageMatch = matchScores.length > 0 ? Math.round(matchScores.reduce((a, b) => a + b, 0) / matchScores.length) : null

  const query = searchQuery.trim().toLowerCase()
  const activeCompany = companyFilter?.trim().toLowerCase()

  const filteredResumes = useMemo(() => {
    let list = resumes.filter((r) => {
      if (activeCompany) {
        const matches = (r.display_name || '').toLowerCase().includes(activeCompany)
        if (!matches) return false
      }
      if (!query) return true
      return (
        (r.display_name || '').toLowerCase().includes(query) ||
        (r.full_name && r.full_name.toLowerCase().includes(query))
      )
    })

    if (sortBy === 'recent') {
      list = [...list].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
    } else if (sortBy === 'name_asc') {
      list = [...list].sort((a, b) => (a.display_name || '').localeCompare(b.display_name || ''))
    } else if (sortBy === 'name_desc') {
      list = [...list].sort((a, b) => (b.display_name || '').localeCompare(a.display_name || ''))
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
      list = [...list].sort((a, b) => (b.overall_match ?? -1) - (a.overall_match ?? -1))
    } else if (sortBy === 'name_asc') {
      list = [...list].sort((a, b) => reportLabel(a).localeCompare(reportLabel(b)))
    } else if (sortBy === 'name_desc') {
      list = [...list].sort((a, b) => reportLabel(b).localeCompare(reportLabel(a)))
    }
    return list
  }, [reports, activeCompany, query, sortBy])

  const totalResumePages = Math.max(1, Math.ceil(filteredResumes.length / PAGE_SIZE))
  const totalReportPages = Math.max(1, Math.ceil(filteredReports.length / PAGE_SIZE))

  const visibleResumes = useMemo(() => {
    if (activeTabFilter === 'all') {
      return filteredResumes.slice(0, OVERVIEW_LIMIT)
    }
    const start = (resumePage - 1) * PAGE_SIZE
    return filteredResumes.slice(start, start + PAGE_SIZE)
  }, [activeTabFilter, filteredResumes, resumePage])

  const visibleReports = useMemo(() => {
    if (activeTabFilter === 'all') {
      return filteredReports.slice(0, OVERVIEW_LIMIT)
    }
    const start = (reportPage - 1) * PAGE_SIZE
    return filteredReports.slice(start, start + PAGE_SIZE)
  }, [activeTabFilter, filteredReports, reportPage])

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
      <div className="relative flex min-h-[calc(100dvh-10rem)] items-center justify-center px-4 py-8">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200/90 bg-white p-7 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none sm:p-9">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-brand-400">
            <FileEdit className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
            <Lock className="h-3 w-3 text-slate-500 dark:text-zinc-400" aria-hidden="true" />
            Private Resume Editor
          </span>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">Sign in to improve your resume</h1>
          <p className="mx-auto mt-2.5 max-w-sm text-sm leading-relaxed text-slate-600 dark:text-zinc-400 sm:text-base">
            Build from a conventional single-column template or improve an existing resume beside an exact PDF preview, then save and download it securely.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/70 p-5 text-left dark:border-zinc-800 dark:bg-zinc-950/60">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="leading-snug">Save resume drafts and continue from any signed-in session.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="leading-snug">Tailor a resume to job links and review ATS suggestions.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-zinc-300">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span className="leading-snug">Generate an exact PDF after confirming every claim.</span>
              </li>
            </ul>
            <div className="mt-4 flex items-center gap-2 border-t border-slate-200/60 pt-3 text-xs text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              <span>AI changes stay as suggestions until you review and apply them.</span>
            </div>
          </div>

          <button
            type="button"
            className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 text-sm font-bold text-white shadow-xs transition-colors hover:bg-brand-600 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            onClick={() => signIn('/resume-editor')}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <p className="mt-4 text-xs text-slate-500 dark:text-zinc-400 sm:text-sm">
            Just want a quick PDF?{' '}
            <Link to="/resume-editor/guest" className="font-semibold text-brand-700 hover:text-brand-800 hover:underline dark:text-brand-400 dark:hover:text-brand-300">
              Try it without an account →
            </Link>
          </p>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
            <span>Private and encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.15, ease: 'easeOut' }}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-2xl border border-zinc-800 bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-2xl backdrop-blur-md"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clean Single Header Row */}
      <header className="flex flex-col gap-4 border-b border-slate-200/80 pb-5 dark:border-zinc-800 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            My resumes
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Manage saved resume drafts, job readiness reports, and Career Vault.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setVaultModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            <span>Career Vault</span>
          </button>
          <Link
            to="/analyze"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-xs transition-colors hover:border-slate-300 hover:bg-slate-50 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Target className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            <span>Analyze for a job</span>
          </Link>
          <Link
            to="/resume-editor/new"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-600 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>Create new resume</span>
          </Link>
        </div>
      </header>

      {/* Calm Accurate Overview Strip + Segmented Filter Tabs */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Workspace sections" className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-100/70 p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {[
            { id: 'all' as const, label: 'All work', count: resumes.length + reports.length },
            { id: 'resumes' as const, label: 'Resumes', count: resumes.length },
            { id: 'reports' as const, label: 'Reports', count: reports.length },
          ].map((tab) => {
            const active = activeTabFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setActiveTabFilter(tab.id)
                  resetPagination()
                }}
                className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] opacity-75">{tab.count}</span>
              </button>
            )
          })}
        </nav>

        {/* Honest Summary Facts + Secondary Tool Links */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-600 dark:text-zinc-400">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-zinc-500">Top match:</span>
            {highestMatch !== null ? (
              <span className="font-mono font-semibold text-slate-900 dark:text-white">
                {highestMatch}%
              </span>
            ) : (
              <span>No reports yet</span>
            )}
            {averageMatch !== null && (
              <span className="text-slate-400 dark:text-zinc-500">(avg {averageMatch}%)</span>
            )}
          </div>

          <span aria-hidden="true" className="text-slate-300 dark:text-zinc-700">|</span>

          <button
            type="button"
            onClick={() => setVaultModalOpen(true)}
            className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 rounded-full ${vaultWordCount && vaultWordCount > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`}
            />
            <span className="text-slate-500 dark:text-zinc-500">Career Vault:</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {vaultWordCount === null ? '--' : vaultWordCount > 0 ? `${vaultWordCount.toLocaleString()} words` : 'Empty'}
            </span>
          </button>

          <span aria-hidden="true" className="hidden text-slate-300 dark:text-zinc-700 sm:inline">|</span>
          <div className="flex items-center gap-3">
            {coverLetterAvailable && (
              <Link to="/cover-letter" className="font-medium text-slate-600 hover:text-brand-700 hover:underline dark:text-zinc-300 dark:hover:text-brand-400">
                Cover Letter
              </Link>
            )}
            <Link to="/outreach" className="font-medium text-slate-600 hover:text-brand-700 hover:underline dark:text-zinc-300 dark:hover:text-brand-400">
              Recruiter Outreach
            </Link>
          </div>
        </div>
      </div>

      {/* Unified Search, Sort, View & Optional Company Filter Toolbar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1">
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
                resetPagination()
              }}
              placeholder="Search resumes, target roles, or companies..."
              className="w-full rounded-xl border border-slate-200/90 bg-white py-2 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  resetPagination()
                }}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            aria-label="Sort work by"
            className="rounded-xl border border-slate-200/90 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-brand-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value="recent">Recently updated</option>
            <option value="name_asc">Name (A → Z)</option>
            <option value="name_desc">Name (Z → A)</option>
            <option value="match_desc">Highest match</option>
          </select>

          <div className="inline-flex rounded-xl border border-slate-200/90 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`rounded-lg p-1.5 transition-colors ${
                viewMode === 'list'
                  ? 'bg-slate-100 text-slate-900 dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
              }`}
            >
              <List className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`rounded-lg p-1.5 transition-colors ${
                viewMode === 'grid'
                  ? 'bg-slate-100 text-slate-900 dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-400 hover:text-slate-600 dark:hover:text-zinc-300'
              }`}
            >
              <LayoutGrid className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Company Filter Chips from Actual Report Companies */}
        {detectedCompanies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-500 dark:text-zinc-500">Company:</span>
            {companyFilter && (
              <button
                type="button"
                onClick={() => {
                  setCompanyFilter(null)
                  resetPagination()
                }}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
              >
                All
              </button>
            )}
            {detectedCompanies.map((comp) => {
              const isSelected = companyFilter?.toLowerCase() === comp.toLowerCase()
              return (
                <button
                  key={comp}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setCompanyFilter(isSelected ? null : comp)
                    resetPagination()
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    isSelected
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-zinc-950'
                      : 'border border-slate-200/80 bg-white text-slate-700 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                  }`}
                >
                  <span>{comp}</span>
                  {isSelected && <X className="h-3 w-3" aria-hidden="true" />}
                </button>
              )
            })}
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

      {/* Main Content Sections */}
      {!reportsLoading && !loadError && (
        <div className="space-y-8 pb-8">
          {/* Resumes Section */}
          {(activeTabFilter === 'all' || activeTabFilter === 'resumes') && (resumes.length > 0 || activeTabFilter === 'resumes') && (
            <section>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">Your resumes</h2>
                  <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                    {activeTabFilter === 'all' && filteredResumes.length > OVERVIEW_LIMIT
                      ? `Showing ${visibleResumes.length} of ${filteredResumes.length}`
                      : `${filteredResumes.length} ${filteredResumes.length === 1 ? 'resume' : 'resumes'}`}
                  </span>
                </div>
                {activeTabFilter === 'all' && filteredResumes.length > OVERVIEW_LIMIT && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTabFilter('resumes')
                      setResumePage(1)
                    }}
                    className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                  >
                    View all {filteredResumes.length} resumes →
                  </button>
                )}
              </div>

              {visibleResumes.length > 0 ? (
                viewMode === 'list' ? (
                  <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white divide-y divide-slate-200/80 dark:border-zinc-800 dark:bg-zinc-900/70 dark:divide-zinc-800">
                    {visibleResumes.map((resume, idx) => {
                      const editedText = formatDate(resume.updated_at)
                      const isLatest = sortBy === 'recent' && !query && !companyFilter && resumePage === 1 && idx === 0
                      return (
                        <div
                          key={resume.id}
                          className="group flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-900 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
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
                                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                                  aria-describedby={renameError ? `resume-name-error-${resume.id}` : undefined}
                                  autoFocus
                                />
                                {renameError && (
                                  <p id={`resume-name-error-${resume.id}`} className="mt-1 text-xs text-rose-700 dark:text-rose-400" role="alert">
                                    {renameError}
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-2.5 min-w-0">
                                <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white sm:text-base">
                                  {resume.display_name}
                                </h3>
                                {isLatest && (
                                  <span className="shrink-0 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-medium text-brand-700 dark:bg-brand-950/60 dark:text-brand-300">
                                    Latest
                                  </span>
                                )}
                              </div>
                            )}

                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                              <span>{editedText ? `Updated ${editedText}` : 'Saved draft'}</span>
                              {coverLetterAvailable && (
                                <Link
                                  to={`/cover-letter?resumeId=${resume.id}`}
                                  className="hover:text-brand-700 hover:underline dark:hover:text-brand-400"
                                >
                                  Cover Letter
                                </Link>
                              )}
                              <Link
                                to={`/outreach?resumeId=${resume.id}`}
                                className="hover:text-brand-700 hover:underline dark:hover:text-brand-400"
                              >
                                Outreach
                              </Link>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            {renamingId === resume.id ? (
                              <>
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                                  onClick={() => void saveRename(resume)}
                                  disabled={renameSaving}
                                >
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> {renameSaving ? 'Saving...' : 'Save name'}
                                </button>
                                <button
                                  type="button"
                                  className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white"
                                  onClick={cancelRename}
                                  disabled={renameSaving}
                                >
                                  <X className="h-3.5 w-3.5" aria-hidden="true" /> Cancel
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openQuickPreview(resume.id)}
                                  title="Quick preview resume"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                                >
                                  <Eye className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDuplicateResume(resume)}
                                  disabled={cloningId === resume.id}
                                  title="Duplicate resume"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                                >
                                  <Copy className={`h-4 w-4 ${cloningId === resume.id ? 'animate-spin' : ''}`} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadPdf(resume)}
                                  disabled={downloadingId === resume.id}
                                  title="Download PDF directly"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                                >
                                  <Download className={`h-4 w-4 ${downloadingId === resume.id ? 'animate-bounce' : ''}`} aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => beginRename(resume)}
                                  disabled={renameSaving}
                                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Rename
                                </button>
                              </>
                            )}

                            <Link
                              to={`/resume/${resume.id}`}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 transition-colors hover:border-brand-500/50 hover:text-brand-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:hover:border-brand-400/50 dark:hover:text-brand-300"
                            >
                              <span>Continue editing</span>
                              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {visibleResumes.map((resume) => {
                      const editedText = formatDate(resume.updated_at)
                      return (
                        <div
                          key={resume.id}
                          className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 transition-[border-color,box-shadow] hover:border-slate-300 hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:border-zinc-700"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700 dark:bg-brand-950/50 dark:text-brand-400">
                                <FileText className="h-4 w-4" aria-hidden="true" />
                              </div>
                            </div>
                            <h3 className="mt-3 line-clamp-2 text-sm font-semibold text-slate-900 dark:text-white">
                              {resume.display_name}
                            </h3>
                            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                              {editedText ? `Updated ${editedText}` : 'Saved draft'}
                            </p>
                          </div>

                          <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-zinc-800">
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openQuickPreview(resume.id)}
                                title="Quick preview resume"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                              >
                                <Eye className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDuplicateResume(resume)}
                                title="Duplicate resume"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                              >
                                <Copy className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDownloadPdf(resume)}
                                title="Download PDF directly"
                                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                              >
                                <Download className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                            <Link
                              to={`/resume/${resume.id}`}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                            >
                              <span>Continue editing</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              ) : resumes.length > 0 && (searchQuery || companyFilter) ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-6 text-center text-sm text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
                  No resumes match your search or company filter.
                </div>
              ) : resumes.length === 0 && reports.length > 0 && activeTabFilter === 'resumes' ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-slate-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
                  <FileText className="mx-auto mb-2 h-8 w-8 text-brand-500/80" aria-hidden="true" />
                  <p className="font-semibold text-slate-900 dark:text-white">No saved resumes yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-zinc-400">
                    Create a resume draft or upload an existing PDF or DOCX to edit beside a live preview.
                  </p>
                  <Link
                    to="/resume-editor/new"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 px-3.5 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-500/20 dark:text-brand-300"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" /> Create new resume
                  </Link>
                </div>
              ) : null}

              {activeTabFilter === 'resumes' && totalResumePages > 1 && (
                <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                  <span>
                    Showing {(resumePage - 1) * PAGE_SIZE + 1} to {Math.min(resumePage * PAGE_SIZE, filteredResumes.length)} of {filteredResumes.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={resumePage <= 1}
                      onClick={() => setResumePage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Previous
                    </button>
                    <span className="px-2 font-semibold text-slate-900 dark:text-white">
                      Page {resumePage} of {totalResumePages}
                    </span>
                    <button
                      type="button"
                      disabled={resumePage >= totalResumePages}
                      onClick={() => setResumePage((p) => Math.min(totalResumePages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Target Role Reports Section */}
          {(activeTabFilter === 'all' || activeTabFilter === 'reports') && (reports.length > 0 || activeTabFilter === 'reports') && (
            <section>
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">Improve for a target role</h2>
                    <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                      {activeTabFilter === 'all' && filteredReports.length > OVERVIEW_LIMIT
                        ? `Showing ${visibleReports.length} of ${filteredReports.length}`
                        : `${filteredReports.length} ${filteredReports.length === 1 ? 'report' : 'reports'}`}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                    Readiness reports grounded against real job descriptions.
                  </p>
                </div>
                {activeTabFilter === 'all' && filteredReports.length > OVERVIEW_LIMIT && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTabFilter('reports')
                      setReportPage(1)
                    }}
                    className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                  >
                    View all {filteredReports.length} reports →
                  </button>
                )}
              </div>

              {visibleReports.length > 0 ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white divide-y divide-slate-200/80 dark:border-zinc-800 dark:bg-zinc-900/70 dark:divide-zinc-800">
                  {visibleReports.map((report) => {
                    const ring = scoreRingStyle(report.overall_match)
                    const label = reportLabel(report)
                    const dateStr = formatDate(report.created_at)
                    return (
                      <div
                        key={report.id}
                        className="group flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-900 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3.5">
                          <div className="relative grid h-10 w-10 shrink-0 place-items-center">
                            <svg className="h-10 w-10 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                              <circle cx="18" cy="18" r="15" fill="none" className="stroke-slate-200 dark:stroke-zinc-800" strokeWidth="2.75" />
                              <circle
                                cx="18"
                                cy="18"
                                r="15"
                                fill="none"
                                className={ring.strokeClass}
                                strokeWidth="2.75"
                                strokeDasharray={SCORE_RING_CIRCUMFERENCE}
                                strokeDashoffset={ring.offset}
                                strokeLinecap="round"
                              />
                            </svg>
                            <span className={`absolute font-mono text-[10px] font-bold tabular-nums ${ring.textClass}`}>
                              {report.overall_match != null ? report.overall_match : '--'}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-semibold text-slate-900 dark:text-white sm:text-base">
                              {label}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                              {dateStr && <span>{dateStr}</span>}
                              {report.target_company && <span>· {report.target_company}</span>}
                              {report.overall_match != null && (
                                <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ring.badgeClass}`}>
                                  {report.overall_match}% match
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2.5">
                          <Link
                            to={`/report/${report.id}`}
                            className="rounded-xl px-3 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
                          >
                            View report
                          </Link>
                          <Link
                            to={`/report/${report.id}/resume`}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:border-brand-500/50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-brand-300"
                          >
                            <span>Improve resume</span>
                            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : reports.length > 0 && (searchQuery || companyFilter) ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-6 text-center text-sm text-slate-500 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
                  No reports match your search or company filter.
                </div>
              ) : activeTabFilter === 'reports' && reports.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-slate-600 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-400">
                  <Target className="mx-auto mb-2 h-8 w-8 text-brand-500/80" aria-hidden="true" />
                  <p className="font-semibold text-slate-900 dark:text-white">No target role reports yet</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-zinc-400">
                    Compare your resume against a real job description to generate role-specific reports and tailored fixes.
                  </p>
                  <Link
                    to="/analyze"
                    className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 px-3.5 py-2 text-xs font-semibold text-brand-700 hover:bg-brand-500/20 dark:text-brand-300"
                  >
                    <Target className="h-3.5 w-3.5" aria-hidden="true" /> Analyze for a job
                  </Link>
                </div>
              ) : null}

              {activeTabFilter === 'reports' && totalReportPages > 1 && (
                <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                  <span>
                    Showing {(reportPage - 1) * PAGE_SIZE + 1} to {Math.min(reportPage * PAGE_SIZE, filteredReports.length)} of {filteredReports.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={reportPage <= 1}
                      onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> Previous
                    </button>
                    <span className="px-2 font-semibold text-slate-900 dark:text-white">
                      Page {reportPage} of {totalReportPages}
                    </span>
                    <button
                      type="button"
                      disabled={reportPage >= totalReportPages}
                      onClick={() => setReportPage((p) => Math.min(totalReportPages, p + 1))}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                      Next <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Global Empty State */}
          {reports.length === 0 && resumes.length === 0 && activeTabFilter !== 'reports' && (
            <section className="rounded-3xl border border-slate-200/90 bg-white px-5 py-12 text-center dark:border-zinc-800 dark:bg-zinc-900/70">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-950/50 dark:text-brand-300">
                <FileEdit className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">No saved resumes yet</h2>
              <p className="mx-auto mt-1.5 max-w-lg text-sm text-slate-600 dark:text-zinc-400">
                Start from scratch, import an existing PDF or DOCX, or generate a tailored draft from Career Vault.
              </p>
              <Link
                to="/resume-editor/new"
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-600 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Create your first resume
              </Link>
            </section>
          )}
        </div>
      )}

      {/* Quick Preview Slide-over Drawer */}
      <AnimatePresence>
        {previewResumeId && (
          <div className="fixed inset-0 z-50 overflow-hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm"
              onClick={() => setPreviewResumeId(null)}
            />

            <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-10">
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                className="pointer-events-auto flex h-full max-h-[100dvh] w-screen max-w-md flex-col overflow-y-auto overscroll-contain border-l border-slate-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="flex items-center justify-between border-b border-slate-200/80 pb-4 dark:border-zinc-800">
                  <div className="flex items-center gap-2.5">
                    <div className="grid h-8 w-8 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="max-w-[240px] truncate text-sm font-bold text-slate-900 dark:text-white">
                        {previewDoc?.display_name || 'Resume Details'}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">Quick Preview</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPreviewResumeId(null)}
                    className="rounded-lg p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                    aria-label="Close preview"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {previewLoading ? (
                  <div className="mt-4 flex-1 animate-pulse space-y-5" aria-label="Loading resume preview">
                    <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-800/40">
                      <div className="h-4 w-36 rounded-md bg-slate-200 dark:bg-zinc-700" />
                      <div className="h-3 w-48 rounded-md bg-slate-200/70 dark:bg-zinc-700/70" />
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 w-20 rounded-md bg-slate-200 dark:bg-zinc-700" />
                      <div className="space-y-1.5 rounded-xl border border-slate-100 p-3 dark:border-zinc-800">
                        <div className="h-2.5 w-full rounded bg-slate-200/80 dark:bg-zinc-700/80" />
                        <div className="h-2.5 w-5/6 rounded bg-slate-200/80 dark:bg-zinc-700/80" />
                      </div>
                    </div>
                  </div>
                ) : previewDoc?.document ? (
                  <div className="mt-4 flex-1 space-y-5 text-xs text-slate-700 dark:text-zinc-300">
                    <div className="space-y-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-800/40">
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {previewDoc.document.contact.full_name}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 break-all text-slate-500 dark:text-zinc-400">
                        {previewDoc.document.contact.email && <span className="break-all">{previewDoc.document.contact.email}</span>}
                        {previewDoc.document.contact.location && <span>{previewDoc.document.contact.location}</span>}
                      </div>
                    </div>

                    {previewDoc.document.summary && (
                      <div>
                        <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Professional Summary
                        </div>
                        <p className="leading-relaxed text-slate-600 dark:text-zinc-300">
                          {previewDoc.document.summary}
                        </p>
                      </div>
                    )}

                    {previewDoc.document.experience?.length > 0 && (
                      <div>
                        <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Work Experience ({previewDoc.document.experience.length})
                        </div>
                        <div className="space-y-3">
                          {previewDoc.document.experience.map((exp) => (
                            <div key={exp.id} className="space-y-1 rounded-xl border border-slate-100 p-3 dark:border-zinc-800">
                              <div className="flex items-center justify-between font-semibold text-slate-900 dark:text-white">
                                <span>{exp.title}</span>
                                <span className="text-[10px] text-slate-400">{exp.start_date} - {exp.end_date || 'Present'}</span>
                              </div>
                              <div className="font-medium text-slate-500 dark:text-zinc-400">{exp.organization}</div>
                              {exp.bullets?.length > 0 && (
                                <ul className="mt-1 list-inside list-disc space-y-1 text-[11px] text-slate-600 dark:text-zinc-300">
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

                    {previewDoc.document.skills?.length > 0 && (
                      <div>
                        <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Core Competencies &amp; Skills
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {previewDoc.document.skills.flatMap((s) => s.skills).map((skill, i) => (
                            <span
                              key={i}
                              className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-zinc-800 dark:text-zinc-300"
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

                <div className="mt-auto space-y-2 border-t border-slate-200/80 pt-4 dark:border-zinc-800">
                  <Link
                    to={`/resume/${previewResumeId}`}
                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
                  >
                    <span>Continue in Full Editor</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>

                  <div className={`grid gap-2 ${coverLetterAvailable ? 'grid-cols-2' : 'grid-cols-1'}`}>
                    {coverLetterAvailable && (
                      <Link
                        to={`/cover-letter?resumeId=${previewResumeId}`}
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>Cover Letter</span>
                      </Link>
                    )}
                    <Link
                      to={`/outreach?resumeId=${previewResumeId}`}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
