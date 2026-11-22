import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Building2,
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
import {
  CompanyBadge,
  HighlightText,
  MatchTrendSparkline,
  ScoreRing,
  detectResumeCompany,
  getCompanyTone,
  getScoreStyles,
} from '../components/Dashboard/MatchTrendSparkline'
import type { ManualResumeSummary, ReportSummary, ResumeEditorDocument } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || 'Resume readiness report'
}

function formatDate(iso: string, short = false): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(
    undefined,
    short ? { month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' },
  )
}

function SavedWorkLoading() {
  return (
    <div className="space-y-6" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading saved resumes and reports</span>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 animate-pulse">
        <div className="lg:col-span-5 h-36 rounded-2xl border border-slate-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
        <div className="lg:col-span-4 h-36 rounded-2xl border border-slate-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
        <div className="lg:col-span-3 h-36 rounded-2xl border border-slate-200/80 bg-white dark:border-zinc-800 dark:bg-zinc-900" />
      </div>
      <div className="h-14 rounded-2xl border border-slate-200/80 bg-white animate-pulse dark:border-zinc-800 dark:bg-zinc-900" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 animate-pulse">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="h-44 rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900"
          />
        ))}
      </div>
    </div>
  )
}

const RESUME_PAGE_SIZE = 9
const REPORT_PAGE_SIZE = 10
const MAX_VISIBLE_COMPANIES = 6

export default function ResumeEditorStartPage() {
  const { user, status, loading, signIn } = useAuth()
  const [searchParams] = useSearchParams()
  const initialView = searchParams.get('view')
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [reports, setReports] = useState<ReportSummary[]>([])
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reportsLoading, setReportsLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  // Inline rename state
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [renameSaving, setRenameSaving] = useState(false)

  // Career Vault state
  const [vaultModalOpen, setVaultModalOpen] = useState(false)
  const [vaultWordCount, setVaultWordCount] = useState<number | null>(null)

  // Unified search, filter, grouping, and view state
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTabFilter, setActiveTabFilter] = useState<'all' | 'resumes' | 'reports'>(
    initialView === 'reports' ? 'reports' : initialView === 'resumes' ? 'resumes' : 'all',
  )
  const [companyFilter, setCompanyFilter] = useState<string | null>(null)
  const [strongOnly, setStrongOnly] = useState(false)
  const [layoutMode, setLayoutMode] = useState<'sections' | 'company'>('sections')
  const [sortBy, setSortBy] = useState<'recent' | 'match_desc' | 'name_asc'>('recent')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [showAllCompanies, setShowAllCompanies] = useState(false)

  // Pagination state
  const [resumePage, setResumePage] = useState(1)
  const [reportPage, setReportPage] = useState(1)
  const [expandedCompanyHubs, setExpandedCompanyHubs] = useState<Record<string, boolean>>({})

  // Action feedback & async states
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [cloningId, setCloningId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  // Quick Preview Slide-over Drawer
  const [previewResumeId, setPreviewResumeId] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<ResumeEditorDocument | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  // Keyboard shortcuts: / or Cmd+K focuses search; Escape closes drawer or blurs search
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable

      if (e.key === 'Escape') {
        if (previewResumeId) {
          setPreviewResumeId(null)
        } else if (document.activeElement === searchInputRef.current) {
          searchInputRef.current?.blur()
        }
        return
      }

      if (e.key === '/' && !inEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        searchInputRef.current?.focus()
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [previewResumeId])

  useEffect(() => {
    const view = searchParams.get('view')
    if (view === 'reports' || view === 'resumes' || view === 'all') {
      setActiveTabFilter(view)
    }
  }, [searchParams])

  function showToast(msg: string) {
    setToastMessage(msg)
    window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current))
    }, 3200)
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
      .then((doc) => setPreviewDoc(doc))
      .catch(() => showToast('Could not load preview details.'))
      .finally(() => setPreviewLoading(false))
  }

  function loadVaultStatus() {
    getCareerVault()
      .then((vault) => {
        const trimmed = (vault?.raw_content ?? '').trim()
        setVaultWordCount(trimmed ? trimmed.split(/\s+/).length : 0)
      })
      .catch(() => setVaultWordCount(null))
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

  // Detect unique target companies from reports and attach accurate combined counts
  const companyDirectory = useMemo(() => {
    const map = new Map<string, { name: string; reportCount: number; resumeCount: number; bestMatch: number | null }>()
    reports.forEach((r) => {
      const raw = r.target_company?.trim()
      if (!raw) return
      const key = raw.toLowerCase()
      const existing = map.get(key)
      const score = typeof r.overall_match === 'number' ? r.overall_match : null
      if (existing) {
        existing.reportCount += 1
        if (score !== null && (existing.bestMatch === null || score > existing.bestMatch)) {
          existing.bestMatch = score
        }
      } else {
        map.set(key, { name: raw, reportCount: 1, resumeCount: 0, bestMatch: score })
      }
    })

    const names = Array.from(map.values()).map((c) => c.name)
    resumes.forEach((resume) => {
      const matched = detectResumeCompany(resume, names)
      if (!matched) return
      const entry = map.get(matched.toLowerCase())
      if (entry) entry.resumeCount += 1
    })

    return Array.from(map.values()).sort(
      (a, b) => b.reportCount + b.resumeCount - (a.reportCount + a.resumeCount) || a.name.localeCompare(b.name),
    )
  }, [reports, resumes])

  const knownCompanyNames = useMemo(() => companyDirectory.map((c) => c.name), [companyDirectory])

  // Map each resume to its detected company once
  const resumeCompanyMap = useMemo(() => {
    const map = new Map<string, string | null>()
    resumes.forEach((r) => {
      map.set(r.id, detectResumeCompany(r, knownCompanyNames))
    })
    return map
  }, [resumes, knownCompanyNames])

  const mostRecentResume = useMemo(() => {
    if (resumes.length === 0) return null
    return [...resumes].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())[0]
  }, [resumes])

  // Unified live search + filters
  const query = searchQuery.trim().toLowerCase()
  const activeCompanyLower = companyFilter?.trim().toLowerCase() ?? null

  const filteredResumes = useMemo(() => {
    const list = resumes.filter((r) => {
      const detected = resumeCompanyMap.get(r.id)
      if (activeCompanyLower) {
        const matchesCompany =
          (detected && detected.toLowerCase() === activeCompanyLower) ||
          (r.display_name || '').toLowerCase().includes(activeCompanyLower)
        if (!matchesCompany) return false
      }
      if (!query) return true
      return (
        (r.display_name || '').toLowerCase().includes(query) ||
        (r.full_name || '').toLowerCase().includes(query) ||
        (detected ? detected.toLowerCase().includes(query) : false)
      )
    })

    if (sortBy === 'name_asc') {
      return [...list].sort((a, b) => (a.display_name || '').localeCompare(b.display_name || ''))
    }
    return [...list].sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime())
  }, [resumes, resumeCompanyMap, activeCompanyLower, query, sortBy])

  const filteredReports = useMemo(() => {
    const list = reports.filter((r) => {
      if (activeCompanyLower) {
        const comp = r.target_company?.trim().toLowerCase() || ''
        if (!comp.includes(activeCompanyLower)) return false
      }
      if (strongOnly && (r.overall_match === null || r.overall_match === undefined || r.overall_match < 75)) {
        return false
      }
      if (!query) return true
      return (
        (r.target_role || '').toLowerCase().includes(query) ||
        (r.target_company || '').toLowerCase().includes(query) ||
        (r.candidate_name || '').toLowerCase().includes(query)
      )
    })

    if (sortBy === 'match_desc') {
      return [...list].sort((a, b) => (b.overall_match ?? -1) - (a.overall_match ?? -1))
    }
    if (sortBy === 'name_asc') {
      return [...list].sort((a, b) => reportLabel(a).localeCompare(reportLabel(b)))
    }
    return [...list].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
  }, [reports, activeCompanyLower, strongOnly, query, sortBy])

  // Company hubs for "By company" view
  const companyHubs = useMemo(() => {
    const groups = new Map<string, { company: string | null; resumes: ManualResumeSummary[]; reports: ReportSummary[] }>()

    if (activeTabFilter !== 'reports') {
      filteredResumes.forEach((r) => {
        const comp = resumeCompanyMap.get(r.id) || null
        const key = comp ? comp.toLowerCase() : '__general__'
        const bucket = groups.get(key)
        if (bucket) {
          bucket.resumes.push(r)
        } else {
          groups.set(key, { company: comp, resumes: [r], reports: [] })
        }
      })
    }

    if (activeTabFilter !== 'resumes') {
      filteredReports.forEach((rep) => {
        const comp = rep.target_company?.trim() || null
        const key = comp ? comp.toLowerCase() : '__general__'
        const bucket = groups.get(key)
        if (bucket) {
          bucket.reports.push(rep)
        } else {
          groups.set(key, { company: comp, resumes: [], reports: [rep] })
        }
      })
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (a.company === null && b.company !== null) return 1
      if (b.company === null && a.company !== null) return -1
      const totalDiff = b.resumes.length + b.reports.length - (a.resumes.length + a.reports.length)
      if (totalDiff !== 0) return totalDiff
      return (a.company || '').localeCompare(b.company || '')
    })
  }, [filteredResumes, filteredReports, resumeCompanyMap, activeTabFilter])

  const hasActiveFilters = Boolean(query || companyFilter || strongOnly)

  const totalResumePages = Math.max(1, Math.ceil(filteredResumes.length / RESUME_PAGE_SIZE))
  const totalReportPages = Math.max(1, Math.ceil(filteredReports.length / REPORT_PAGE_SIZE))

  const visibleResumes = useMemo(() => {
    if (!hasActiveFilters && activeTabFilter === 'all') {
      return filteredResumes.slice(0, viewMode === 'grid' ? 3 : 5)
    }
    const safePage = Math.min(resumePage, totalResumePages)
    const start = (safePage - 1) * RESUME_PAGE_SIZE
    return filteredResumes.slice(start, start + RESUME_PAGE_SIZE)
  }, [filteredResumes, hasActiveFilters, activeTabFilter, viewMode, resumePage, totalResumePages])

  const visibleReports = useMemo(() => {
    if (!hasActiveFilters && activeTabFilter === 'all') {
      return filteredReports.slice(0, 5)
    }
    const safePage = Math.min(reportPage, totalReportPages)
    const start = (safePage - 1) * REPORT_PAGE_SIZE
    return filteredReports.slice(start, start + REPORT_PAGE_SIZE)
  }, [filteredReports, hasActiveFilters, activeTabFilter, reportPage, totalReportPages])

  function resetAllFilters() {
    setSearchQuery('')
    setCompanyFilter(null)
    setStrongOnly(false)
    setActiveTabFilter('all')
    setResumePage(1)
    setReportPage(1)
  }

  function handleSelectCompany(company: string | null) {
    setCompanyFilter((current) => (company && current?.toLowerCase() === company.toLowerCase() ? null : company))
    setResumePage(1)
    setReportPage(1)
  }

  if (loading) {
    return (
      <div className="grid place-items-center py-24 text-sm text-slate-500 dark:text-zinc-400">
        Checking your account...
      </div>
    )
  }

  if (!status?.resume_editor_available) {
    return (
      <section className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Resume Builder is temporarily unavailable</h1>
        <p className="mt-3 text-slate-600 dark:text-zinc-300">Please try again later.</p>
        <Link to="/" className="btn-primary mt-7">
          Back to analysis
        </Link>
      </section>
    )
  }

  if (!user) {
    return (
      <div className="relative flex min-h-[calc(100dvh-10rem)] items-center justify-center px-4 py-8">
        <section className="w-full max-w-lg rounded-3xl border border-slate-200/90 bg-white p-7 sm:p-9 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-none">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-brand-100 bg-brand-50 text-brand-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-brand-400">
            <FileEdit className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="mb-3 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
            <Lock className="h-3 w-3 text-slate-500 dark:text-zinc-400" aria-hidden="true" />
            Private Resume Editor
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Sign in to improve your resume
          </h1>
          <p className="mx-auto mt-2.5 max-w-sm text-sm sm:text-base leading-relaxed text-slate-600 dark:text-zinc-400">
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

          <p className="mt-4 text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
            Just want a quick PDF?{' '}
            <Link
              to="/resume-editor/guest"
              className="font-semibold text-brand-700 hover:text-brand-800 hover:underline dark:text-brand-400 dark:hover:text-brand-300"
            >
              Try it without an account →
            </Link>
          </p>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-zinc-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
            <span>Private &amp; encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

  function renderRenameForm(resume: ManualResumeSummary) {
    return (
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault()
          void saveRename(resume)
        }}
      >
        <label htmlFor={`resume-name-${resume.id}`} className="sr-only">
          Resume name
        </label>
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            id={`resume-name-${resume.id}`}
            type="text"
            value={nameDraft}
            disabled={renameSaving}
            onChange={(e) => {
              setNameDraft(e.target.value)
              if (renameError) setRenameError(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !renameSaving) cancelRename()
            }}
            className="min-w-0 flex-1 rounded-lg border border-brand-500 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/25 disabled:opacity-60 dark:bg-zinc-950 dark:text-white"
            autoFocus
          />
          <button
            type="submit"
            disabled={renameSaving}
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {renameSaving ? 'Saving...' : 'Save name'}
          </button>
          <button
            type="button"
            disabled={renameSaving}
            onClick={cancelRename}
            className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
          >
            Cancel
          </button>
        </div>
        {renameError && (
          <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {renameError}
          </p>
        )}
      </form>
    )
  }

  function renderResumeCard(resume: ManualResumeSummary) {
    const company = resumeCompanyMap.get(resume.id) || null
    const isLatest = mostRecentResume?.id === resume.id
    const isRenaming = renamingId === resume.id
    const isBusy = cloningId === resume.id || downloadingId === resume.id

    return (
      <article
        key={resume.id}
        className="flex flex-col justify-between gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs transition-[border-color,box-shadow,transform] duration-150 ease-out hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md dark:border-zinc-800 dark:bg-zinc-900/90 dark:hover:border-zinc-700 motion-reduce:transition-none"
      >
        <div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-500/10 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300">
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <CompanyBadge company={company} />
              {isLatest && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10.5px] font-semibold text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                  Latest
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => openQuickPreview(resume.id)}
                title="Quick preview resume"
                aria-label="Quick preview resume"
                className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleDownloadPdf(resume)}
                title="Download PDF"
                aria-label="Download PDF"
                className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleDuplicateResume(resume)}
                title="Duplicate resume"
                aria-label="Duplicate resume"
                className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              {!isRenaming && (
                <button
                  type="button"
                  disabled={renameSaving}
                  onClick={() => beginRename(resume)}
                  title="Rename"
                  aria-label="Rename"
                  className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="mt-3">
            {isRenaming ? (
              renderRenameForm(resume)
            ) : (
              <h3 className="text-[14px] font-semibold leading-snug tracking-tight text-slate-900 line-clamp-2 dark:text-white">
                <HighlightText text={resume.display_name} query={searchQuery} />
              </h3>
            )}
            <p className="mt-1.5 font-mono text-[11.5px] text-slate-500 dark:text-zinc-400">
              {resume.full_name ? `${resume.full_name} · ` : ''}
              {formatDate(resume.updated_at)}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-zinc-800">
          <div className="flex items-center gap-3 text-slate-500 dark:text-zinc-400">
            <Link to={`/cover-letter?resumeId=${resume.id}`} className="hover:text-slate-900 hover:underline dark:hover:text-white">
              Cover Letter
            </Link>
            <Link to={`/outreach?resumeId=${resume.id}`} className="hover:text-slate-900 hover:underline dark:hover:text-white">
              Outreach
            </Link>
          </div>

          <Link
            to={`/resume/${resume.id}`}
            className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline dark:text-brand-400"
          >
            Continue editing
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>
      </article>
    )
  }

  function renderResumeRow(resume: ManualResumeSummary, compact = false) {
    const company = resumeCompanyMap.get(resume.id) || null
    const isRenaming = renamingId === resume.id
    const isBusy = cloningId === resume.id || downloadingId === resume.id

    return (
      <div
        key={resume.id}
        className={`flex flex-col justify-between gap-2.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 sm:flex-row sm:items-center ${
          compact ? 'px-4 py-3' : 'px-5 py-3.5'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-500/10 text-brand-700 dark:bg-brand-400/15 dark:text-brand-300">
            <FileText className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            {isRenaming ? (
              renderRenameForm(resume)
            ) : (
              <>
                <div className="flex items-center gap-2 min-w-0">
                  <span className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">
                    <HighlightText text={resume.display_name} query={searchQuery} />
                  </span>
                  {!compact && <CompanyBadge company={company} />}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                  <span>Edited {formatDate(resume.updated_at)}</span>
                  <span aria-hidden="true">·</span>
                  <Link to={`/cover-letter?resumeId=${resume.id}`} className="font-sans hover:text-slate-900 hover:underline dark:hover:text-white">
                    Cover Letter
                  </Link>
                  <span aria-hidden="true">·</span>
                  <Link to={`/outreach?resumeId=${resume.id}`} className="font-sans hover:text-slate-900 hover:underline dark:hover:text-white">
                    Outreach
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => openQuickPreview(resume.id)}
            title="Quick preview resume"
            aria-label="Quick preview resume"
            className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleDownloadPdf(resume)}
            title="Download PDF"
            aria-label="Download PDF"
            className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          {!isRenaming && (
            <button
              type="button"
              disabled={renameSaving}
              onClick={() => beginRename(resume)}
              title="Rename"
              aria-label="Rename"
              className="grid h-7 w-7 place-items-center rounded-lg border border-slate-200/90 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <Link
            to={`/resume/${resume.id}`}
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            Continue editing
          </Link>
        </div>
      </div>
    )
  }

  function renderReportRow(report: ReportSummary, compact = false) {
    const score = typeof report.overall_match === 'number' ? Math.round(report.overall_match) : null
    const styles = getScoreStyles(score)
    const label = reportLabel(report)

    if (compact) {
      return (
        <div
          key={report.id}
          className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
        >
          <div className="flex min-w-0 items-center gap-3">
            <ScoreRing score={score} />
            <div className="min-w-0">
              <div className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">
                <HighlightText text={label} query={searchQuery} />
              </div>
              <div className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                {formatDate(report.created_at)} · {score !== null ? `${score}% ${styles.label.toLowerCase()}` : 'Ready'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 text-xs font-medium">
            <Link
              to={`/report/${report.id}`}
              className="rounded-lg px-2 py-1 text-slate-600 hover:text-slate-900 hover:underline dark:text-zinc-300 dark:hover:text-white"
            >
              View report
            </Link>
            <Link
              to={`/report/${report.id}/resume`}
              className="inline-flex h-7 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
            >
              Improve resume
            </Link>
          </div>
        </div>
      )
    }

    return (
      <div
        key={report.id}
        className="grid grid-cols-1 items-center gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 md:grid-cols-12"
      >
        <div className="flex min-w-0 items-center gap-3 md:col-span-4">
          <ScoreRing score={score} />
          <div className="min-w-0">
            <div className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">
              <HighlightText text={label} query={searchQuery} />
            </div>
            <div className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400 md:hidden">
              {report.target_company ? `${report.target_company} · ` : ''}
              {formatDate(report.created_at)}
            </div>
          </div>
        </div>

        <div className="hidden items-center md:col-span-2 md:flex">
          <CompanyBadge company={report.target_company?.trim() || null} />
        </div>

        <div className="flex items-center gap-3 md:col-span-3">
          {score !== null ? (
            <>
              <div className="h-1.5 flex-1 max-w-[100px] overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                <div className={`h-full rounded-full ${styles.barClass}`} style={{ width: `${score}%` }} />
              </div>
              <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${styles.pillClass}`}>
                <span className="font-mono">{score}%</span>
                <span className="hidden xl:inline">{styles.label}</span>
              </span>
            </>
          ) : (
            <span className="text-xs text-slate-500 dark:text-zinc-400">Ready to review</span>
          )}
        </div>

        <div className="hidden font-mono text-xs text-slate-500 dark:text-zinc-400 md:col-span-1 md:block">
          {formatDate(report.created_at, true)}
        </div>

        <div className="flex items-center justify-end gap-2 text-xs font-medium md:col-span-2">
          <Link
            to={`/report/${report.id}`}
            className="rounded-lg px-2 py-1.5 text-slate-600 hover:text-slate-900 hover:underline dark:text-zinc-300 dark:hover:text-white whitespace-nowrap"
          >
            View report
          </Link>
          <Link
            to={`/report/${report.id}/resume`}
            className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-semibold text-slate-800 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 whitespace-nowrap"
          >
            Improve resume
          </Link>
        </div>
      </div>
    )
  }

  const visibleCompanies = showAllCompanies
    ? companyDirectory
    : companyDirectory.slice(0, MAX_VISIBLE_COMPANIES)
  const hiddenCompanyCount = Math.max(0, companyDirectory.length - MAX_VISIBLE_COMPANIES)
  const recentCompany = mostRecentResume ? resumeCompanyMap.get(mostRecentResume.id) || null : null

  return (
    <div className="mx-auto w-full max-w-[1280px] space-y-6 pb-10">
      {/* Floating Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.14, ease: 'easeOut' }}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. Simple Header Row */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">My resumes</h1>
          <p className="mt-0.5 text-[13.5px] text-slate-500 dark:text-zinc-400">
            Search your drafts and job reports, filter by company, or jump right back into editing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/analyze"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-300/90 bg-white px-4 text-[13px] font-medium text-slate-800 shadow-xs transition-[background-color,border-color,transform] duration-150 ease-out hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
          >
            <Target className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            <span>Analyze for a job</span>
          </Link>
          <Link
            to="/resume-editor/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-4 text-[13px] font-semibold text-white shadow-xs transition-[background-color,transform] duration-150 ease-out hover:bg-slate-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>Create new resume</span>
          </Link>
        </div>
      </header>

      {/* Error State */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200"
        >
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => setReloadToken((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-500/40 dark:bg-zinc-900 dark:text-rose-300"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try again
          </button>
        </div>
      )}

      {reportsLoading ? (
        <SavedWorkLoading />
      ) : (
        <>
          {/* 2. Compact 3-Card Pulse Row */}
          <section aria-label="Workspace overview" className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            {/* Left (5 cols): Recent draft */}
            <div className="flex flex-col justify-between gap-3.5 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90 lg:col-span-5">
              {mostRecentResume ? (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-zinc-400">
                        <span className="h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-brand-400" aria-hidden="true" />
                        <span>Recent draft</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px]">{formatDate(mostRecentResume.updated_at)}</span>
                      </div>
                      <p className="mt-1.5 text-[15px] font-semibold leading-snug tracking-tight text-slate-900 line-clamp-2 dark:text-white">
                        {mostRecentResume.display_name}
                      </p>
                    </div>
                    {recentCompany && <CompanyBadge company={recentCompany} />}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Link
                      to={`/resume/${mostRecentResume.id}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-slate-800 active:scale-[0.98] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      <span>Open in editor</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openQuickPreview(mostRecentResume.id)}
                        title="Preview recent draft"
                        aria-label="Preview recent draft"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={downloadingId === mostRecentResume.id}
                        onClick={() => void handleDownloadPdf(mostRecentResume)}
                        title="Download latest PDF"
                        aria-label="Download latest PDF"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={cloningId === mostRecentResume.id}
                        onClick={() => void handleDuplicateResume(mostRecentResume)}
                        title="Duplicate latest draft"
                        aria-label="Duplicate latest draft"
                        className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
                      >
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-zinc-400">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-brand-400" aria-hidden="true" />
                      <span>Start a resume</span>
                    </div>
                    <p className="mt-1.5 text-[15px] font-semibold text-slate-900 dark:text-white">
                      No saved drafts yet
                    </p>
                    <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                      Build from a clean single-column template or upload an existing PDF.
                    </p>
                  </div>
                  <div>
                    <Link
                      to="/resume-editor/new"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      <span>Start first draft</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </>
              )}
            </div>

            {/* Center (4 cols): Match Progress Sparkline */}
            <div className="lg:col-span-4 flex flex-col">
              <div className="flex-1 grid">
                <MatchTrendSparkline reports={reports} activeCompany={companyFilter} />
              </div>
            </div>

            {/* Right (3 cols): Career Vault + Quick Studio Links */}
            <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90 lg:col-span-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        vaultWordCount && vaultWordCount > 0 ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-zinc-500'
                      }`}
                    />
                    <span>Career Vault</span>
                  </div>
                  <p className="mt-1 text-xs leading-snug text-slate-500 dark:text-zinc-400">
                    {vaultWordCount && vaultWordCount > 0
                      ? 'Synced into your resumes, letters, and outreach.'
                      : 'Add your real projects and metrics once to reuse everywhere.'}
                  </p>
                </div>
                <span className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                  {vaultWordCount === null
                    ? '--'
                    : vaultWordCount > 0
                      ? `${vaultWordCount.toLocaleString()} words`
                      : 'Empty'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setVaultModalOpen(true)}
                  aria-label="Career Vault"
                  className="flex-1 rounded-xl border border-slate-300/90 bg-slate-50 px-3 h-9 text-xs font-semibold text-slate-900 transition-colors hover:bg-slate-100 active:scale-[0.98] dark:border-zinc-700 dark:bg-zinc-800 dark:text-white dark:hover:bg-zinc-700"
                >
                  Open Vault
                </button>
                <Link
                  to="/cover-letter"
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
                >
                  Letter
                </Link>
                <Link
                  to="/outreach"
                  className="inline-flex h-9 items-center rounded-xl border border-slate-200 px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-white"
                >
                  Outreach
                </Link>
              </div>
            </div>
          </section>

          {/* 3. Unified Search + Company Switcher Dock */}
          <section aria-label="Search and filter workspace" className="space-y-3">
            <div className="flex flex-col gap-2 rounded-2xl border border-slate-300/90 bg-white p-2 shadow-xs transition-[border-color,box-shadow] focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-within:border-brand-400 md:flex-row md:items-center">
              <div className="relative flex flex-1 items-center">
                <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
                <label htmlFor="dashboard-unified-search" className="sr-only">
                  Search resumes, target roles, or companies
                </label>
                <input
                  id="dashboard-unified-search"
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setResumePage(1)
                    setReportPage(1)
                  }}
                  placeholder="Search resumes, target roles, or companies (press / to focus)..."
                  className="h-10 w-full bg-transparent pl-10 pr-16 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-zinc-500"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setResumePage(1)
                      setReportPage(1)
                    }}
                    className="absolute right-2 rounded-lg bg-slate-100 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                  >
                    Clear
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute right-2.5 hidden rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-500 sm:inline-flex">
                    /
                  </kbd>
                )}
              </div>

              <div className="flex shrink-0 items-center rounded-xl bg-slate-100 p-1 dark:bg-zinc-800/80" role="tablist" aria-label="Filter by work type">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTabFilter === 'all'}
                  onClick={() => {
                    setActiveTabFilter('all')
                    setResumePage(1)
                    setReportPage(1)
                  }}
                  className={`h-8 rounded-lg px-3 text-xs font-medium transition-colors ${
                    activeTabFilter === 'all'
                      ? 'bg-white font-semibold text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTabFilter === 'resumes'}
                  onClick={() => {
                    setActiveTabFilter('resumes')
                    setResumePage(1)
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                    activeTabFilter === 'resumes'
                      ? 'bg-white font-semibold text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-brand-400" aria-hidden="true" />
                  <span>Resumes</span>
                  <span className="font-mono text-[11px] opacity-70">{filteredResumes.length}</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTabFilter === 'reports'}
                  onClick={() => {
                    setActiveTabFilter('reports')
                    setReportPage(1)
                  }}
                  className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors ${
                    activeTabFilter === 'reports'
                      ? 'bg-white font-semibold text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-white'
                      : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                  }`}
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                  <span>Reports</span>
                  <span className="font-mono text-[11px] opacity-70">{filteredReports.length}</span>
                </button>
              </div>
            </div>

            {/* Company Switcher Bar + Grouping / Sort / View Controls */}
            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => handleSelectCompany(null)}
                  aria-pressed={companyFilter === null}
                  className={`inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                    companyFilter === null
                      ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  All companies
                </button>

                {visibleCompanies.map((comp) => {
                  const isActive = companyFilter?.toLowerCase() === comp.name.toLowerCase()
                  const tone = getCompanyTone(comp.name)
                  const total = comp.reportCount + comp.resumeCount
                  return (
                    <button
                      key={comp.name}
                      type="button"
                      onClick={() => handleSelectCompany(comp.name)}
                      aria-pressed={isActive}
                      aria-label={comp.name}
                      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                        isActive
                          ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <span aria-hidden="true" className={`h-2 w-2 rounded-full ${tone.dot}`} />
                      <span>{comp.name}</span>
                      <span aria-hidden="true" className="font-mono text-[11px] opacity-65">
                        {total}
                      </span>
                    </button>
                  )
                })}

                {hiddenCompanyCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAllCompanies((prev) => !prev)}
                    className="inline-flex h-8 shrink-0 items-center rounded-full border border-dashed border-slate-300 px-2.5 text-xs font-medium text-slate-600 hover:border-slate-400 hover:text-slate-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-white"
                  >
                    {showAllCompanies ? 'Show fewer' : `+${hiddenCompanyCount} more`}
                  </button>
                )}

                {reports.length > 0 && (
                  <>
                    <span className="mx-1 h-4 w-px shrink-0 bg-slate-200 dark:bg-zinc-800" aria-hidden="true" />
                    <button
                      type="button"
                      onClick={() => {
                        setStrongOnly((prev) => !prev)
                        setReportPage(1)
                      }}
                      aria-pressed={strongOnly}
                      className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                        strongOnly
                          ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-400 dark:text-zinc-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`h-1.5 w-1.5 rounded-full ${strongOnly ? 'bg-white dark:bg-zinc-950' : 'bg-emerald-500'}`}
                      />
                      <span>Strong match (≥75%)</span>
                    </button>
                  </>
                )}
              </div>

              {/* Right controls: By type / By company + Sort + Grid/List */}
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-800/80">
                  <button
                    type="button"
                    onClick={() => setLayoutMode('sections')}
                    aria-pressed={layoutMode === 'sections'}
                    className={`h-7 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                      layoutMode === 'sections'
                        ? 'bg-white font-semibold text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    By type
                  </button>
                  <button
                    type="button"
                    onClick={() => setLayoutMode('company')}
                    aria-pressed={layoutMode === 'company'}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors ${
                      layoutMode === 'company'
                        ? 'bg-white font-semibold text-slate-900 shadow-xs dark:bg-zinc-900 dark:text-white'
                        : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                    }`}
                  >
                    <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>By company</span>
                  </button>
                </div>

                <select
                  aria-label="Sort workspace items"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'match_desc' | 'name_asc')}
                  className="h-8 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                >
                  <option value="recent">Newest first</option>
                  <option value="match_desc">Highest match</option>
                  <option value="name_asc">Name (A to Z)</option>
                </select>

                {layoutMode === 'sections' && activeTabFilter !== 'reports' && (
                  <div className="inline-flex h-8 items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-zinc-800 dark:bg-zinc-900">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      aria-pressed={viewMode === 'grid'}
                      className={`grid h-6 w-7 place-items-center rounded-lg transition-colors ${
                        viewMode === 'grid'
                          ? 'bg-slate-100 text-slate-900 dark:bg-zinc-800 dark:text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="List view"
                      aria-pressed={viewMode === 'list'}
                      className={`grid h-6 w-7 place-items-center rounded-lg transition-colors ${
                        viewMode === 'list'
                          ? 'bg-slate-100 text-slate-900 dark:bg-zinc-800 dark:text-white'
                          : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Active Filter Context Bar */}
            {hasActiveFilters && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-500/25 bg-brand-500/10 px-4 py-2.5 text-xs dark:border-brand-400/25 dark:bg-brand-400/10">
                <span className="font-medium text-slate-900 dark:text-white">
                  Showing {filteredResumes.length} resume{filteredResumes.length === 1 ? '' : 's'} and {filteredReports.length} report
                  {filteredReports.length === 1 ? '' : 's'}
                  {companyFilter ? ` · ${companyFilter}` : ''}
                  {searchQuery.trim() ? ` · "${searchQuery.trim()}"` : ''}
                  {strongOnly ? ' · Strong match (≥75%)' : ''}
                </span>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-semibold text-brand-700 hover:underline dark:text-brand-300"
                >
                  Reset filters
                </button>
              </div>
            )}
          </section>

          {/* 4. Main Content Area */}
          {layoutMode === 'company' ? (
            <section aria-label="Workspace grouped by company" className="space-y-5">
              {companyHubs.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/90 bg-white p-12 text-center dark:border-zinc-800 dark:bg-zinc-900/90">
                  <p className="text-sm font-medium text-slate-700 dark:text-zinc-300">
                    No matching resumes or job reports found.
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="mt-3 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                    >
                      Reset filters
                    </button>
                  )}
                </div>
              ) : (
                companyHubs.map((hub) => {
                  const key = hub.company || '__general__'
                  const title = hub.company || 'General resumes'
                  const tone = hub.company ? getCompanyTone(hub.company) : null
                  const scores = hub.reports
                    .map((r) => r.overall_match)
                    .filter((s): s is number => typeof s === 'number')
                  const bestMatch = scores.length > 0 ? Math.max(...scores) : null
                  const bestStyle = getScoreStyles(bestMatch)
                  const isExpanded = Boolean(expandedCompanyHubs[key])
                  const shownHubResumes = isExpanded ? hub.resumes : hub.resumes.slice(0, 6)
                  const shownHubReports = isExpanded ? hub.reports : hub.reports.slice(0, 6)
                  const hasMore = hub.resumes.length > 6 || hub.reports.length > 6

                  return (
                    <div
                      key={key}
                      className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 bg-slate-50/90 px-5 py-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                        <div className="flex items-center gap-2.5">
                          <span
                            className={`grid h-7 w-7 place-items-center rounded-lg border font-mono text-xs font-bold ${
                              tone
                                ? tone.avatar
                                : 'border-slate-200 bg-white text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            {hub.company ? hub.company.charAt(0).toUpperCase() : 'G'}
                          </span>
                          <div className="flex flex-wrap items-baseline gap-2">
                            <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">{title}</h2>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                              {hub.resumes.length} resume{hub.resumes.length === 1 ? '' : 's'} · {hub.reports.length} report
                              {hub.reports.length === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          {bestMatch !== null && (
                            <span className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold ${bestStyle.pillClass}`}>
                              Best match {Math.round(bestMatch)}%
                            </span>
                          )}
                          {hub.company && (
                            <button
                              type="button"
                              onClick={() => handleSelectCompany(hub.company)}
                              className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                            >
                              {companyFilter?.toLowerCase() === hub.company.toLowerCase()
                                ? 'Show all companies'
                                : `Focus ${hub.company} →`}
                            </button>
                          )}
                        </div>
                      </div>

                      <div
                        className={`grid grid-cols-1 ${
                          hub.resumes.length > 0 && hub.reports.length > 0
                            ? 'lg:grid-cols-2 lg:divide-x lg:divide-slate-200/80 dark:lg:divide-zinc-800'
                            : ''
                        }`}
                      >
                        {hub.resumes.length > 0 && (
                          <div>
                            <div className="flex items-center gap-1.5 border-b border-slate-100 px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-brand-400" aria-hidden="true" />
                              <span>Resumes ({hub.resumes.length})</span>
                            </div>
                            <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                              {shownHubResumes.map((r) => renderResumeRow(r, true))}
                            </div>
                          </div>
                        )}

                        {hub.reports.length > 0 && (
                          <div>
                            <div className="flex items-center gap-1.5 border-b border-slate-100 px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:border-zinc-800 dark:text-zinc-400">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                              <span>Job readiness reports ({hub.reports.length})</span>
                            </div>
                            <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                              {shownHubReports.map((rep) => renderReportRow(rep, true))}
                            </div>
                          </div>
                        )}
                      </div>

                      {hasMore && (
                        <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-2.5 text-right dark:border-zinc-800 dark:bg-zinc-950/40">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCompanyHubs((prev) => ({ ...prev, [key]: !prev[key] }))
                            }
                            className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                          >
                            {isExpanded ? 'Show fewer' : `Show all ${hub.resumes.length + hub.reports.length} items`}
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </section>
          ) : (
            <div className="space-y-7">
              {/* Resumes Section */}
              {activeTabFilter !== 'reports' && (
                <section aria-label="Your resumes" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-brand-600 dark:bg-brand-400" aria-hidden="true" />
                      <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
                        Your resumes
                      </h2>
                      <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                        {visibleResumes.length} of {filteredResumes.length}
                      </span>
                    </div>

                    {!hasActiveFilters && activeTabFilter === 'all' && filteredResumes.length > visibleResumes.length && (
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

                  {visibleResumes.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200/90 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/90">
                      <p className="text-sm font-medium text-slate-600 dark:text-zinc-300">
                        {hasActiveFilters ? 'No resumes match your current filter.' : 'No saved resumes yet.'}
                      </p>
                      {!hasActiveFilters && (
                        <Link
                          to="/resume-editor/new"
                          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                        >
                          Create your first resume →
                        </Link>
                      )}
                    </div>
                  ) : viewMode === 'grid' ? (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {visibleResumes.map((r) => renderResumeCard(r))}
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs divide-y divide-slate-100 dark:border-zinc-800 dark:bg-zinc-900/90 dark:divide-zinc-800">
                      {visibleResumes.map((r) => renderResumeRow(r, false))}
                    </div>
                  )}

                  {(activeTabFilter === 'resumes' || hasActiveFilters) && totalResumePages > 1 && (
                    <div className="flex items-center justify-between pt-1 text-xs text-slate-500 dark:text-zinc-400">
                      <span>
                        Page {Math.min(resumePage, totalResumePages)} of {totalResumePages}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={resumePage <= 1}
                          onClick={() => setResumePage((p) => Math.max(1, p - 1))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={resumePage >= totalResumePages}
                          onClick={() => setResumePage((p) => Math.min(totalResumePages, p + 1))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          Next
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Job Readiness Reports Section */}
              {activeTabFilter !== 'resumes' && (
                <section aria-label="Job readiness reports" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-400" aria-hidden="true" />
                      <h2 className="text-[15px] font-semibold tracking-tight text-slate-900 dark:text-white">
                        Job readiness reports
                      </h2>
                      <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                        {visibleReports.length} of {filteredReports.length}
                      </span>
                    </div>

                    {!hasActiveFilters && activeTabFilter === 'all' && filteredReports.length > visibleReports.length && (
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

                  <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90">
                    <div className="hidden grid-cols-12 gap-3 border-b border-slate-200/80 bg-slate-50/90 px-5 py-2.5 font-mono text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 md:grid">
                      <div className="col-span-4">Target role</div>
                      <div className="col-span-2">Company</div>
                      <div className="col-span-3">ATS match</div>
                      <div className="col-span-1">Date</div>
                      <div className="col-span-2 text-right">Actions</div>
                    </div>

                    {visibleReports.length === 0 ? (
                      <div className="p-8 text-center">
                        <p className="text-sm font-medium text-slate-600 dark:text-zinc-300">
                          {hasActiveFilters ? 'No job reports match your current filter.' : 'No job readiness reports yet.'}
                        </p>
                        {!hasActiveFilters && (
                          <Link
                            to="/analyze"
                            className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                          >
                            Analyze a job description →
                          </Link>
                        )}
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                        {visibleReports.map((rep) => renderReportRow(rep, false))}
                      </div>
                    )}
                  </div>

                  {(activeTabFilter === 'reports' || hasActiveFilters) && totalReportPages > 1 && (
                    <div className="flex items-center justify-between pt-1 text-xs text-slate-500 dark:text-zinc-400">
                      <span>
                        Page {Math.min(reportPage, totalReportPages)} of {totalReportPages}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={reportPage <= 1}
                          onClick={() => setReportPage((p) => Math.max(1, p - 1))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                          Prev
                        </button>
                        <button
                          type="button"
                          disabled={reportPage >= totalReportPages}
                          onClick={() => setReportPage((p) => Math.min(totalReportPages, p + 1))}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                        >
                          Next
                          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* Quick Preview Slide-Over Drawer */}
      <AnimatePresence>
        {previewResumeId && (
          <div className="fixed inset-0 z-50 overflow-hidden" role="dialog" aria-modal="true" aria-label="Resume quick preview">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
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
                <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-4 dark:border-zinc-800">
                  <div className="min-w-0">
                    <span className="font-mono text-[10.5px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      Quick preview
                    </span>
                    <h3 className="mt-0.5 truncate text-[15px] font-semibold text-slate-900 dark:text-white">
                      {previewDoc?.display_name || 'Resume Details'}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPreviewResumeId(null)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                    aria-label="Close preview"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>

                {previewLoading ? (
                  <div className="mt-5 flex-1 animate-pulse space-y-5" aria-label="Loading resume preview">
                    <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
                      <div className="h-4 w-36 rounded bg-slate-200 dark:bg-zinc-800" />
                      <div className="h-3 w-48 rounded bg-slate-200/70 dark:bg-zinc-800/70" />
                    </div>
                    <div className="space-y-2">
                      <div className="h-3 w-20 rounded bg-slate-200 dark:bg-zinc-800" />
                      <div className="space-y-1.5 rounded-xl border border-slate-100 p-4 dark:border-zinc-800">
                        <div className="h-2.5 w-full rounded bg-slate-200/80 dark:bg-zinc-800" />
                        <div className="h-2.5 w-5/6 rounded bg-slate-200/80 dark:bg-zinc-800" />
                      </div>
                    </div>
                  </div>
                ) : previewDoc?.document ? (
                  <div className="mt-5 flex-1 space-y-5 text-xs text-slate-700 dark:text-zinc-300">
                    <div className="space-y-1 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {previewDoc.document.contact.full_name}
                      </div>
                      <div className="flex flex-wrap gap-x-3 gap-y-1 break-all text-slate-500 dark:text-zinc-400">
                        {previewDoc.document.contact.email && <span>{previewDoc.document.contact.email}</span>}
                        {previewDoc.document.contact.location && <span>{previewDoc.document.contact.location}</span>}
                      </div>
                    </div>

                    {previewDoc.document.summary && (
                      <div>
                        <div className="mb-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Summary
                        </div>
                        <p className="leading-relaxed text-slate-600 dark:text-zinc-300">
                          {previewDoc.document.summary}
                        </p>
                      </div>
                    )}

                    {previewDoc.document.experience?.length > 0 && (
                      <div>
                        <div className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Experience ({previewDoc.document.experience.length})
                        </div>
                        <div className="space-y-2.5">
                          {previewDoc.document.experience.map((exp) => (
                            <div key={exp.id} className="space-y-1 rounded-xl border border-slate-200/80 p-3.5 dark:border-zinc-800">
                              <div className="flex items-center justify-between gap-2 font-semibold text-slate-900 dark:text-white">
                                <span>{exp.title}</span>
                                <span className="font-mono text-[10.5px] font-normal text-slate-400 dark:text-zinc-500">
                                  {exp.start_date} - {exp.end_date || 'Present'}
                                </span>
                              </div>
                              <div className="font-medium text-brand-700 dark:text-brand-400">{exp.organization}</div>
                              {exp.bullets?.length > 0 && (
                                <ul className="mt-1 list-inside list-disc space-y-1 text-[11.5px] text-slate-600 dark:text-zinc-300">
                                  {exp.bullets.slice(0, 2).map((b) => (
                                    <li key={b.id} className="line-clamp-2">
                                      {b.text}
                                    </li>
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
                        <div className="mb-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                          Skills
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {previewDoc.document.skills
                            .flatMap((s) => s.skills)
                            .map((skill, i) => (
                              <span
                                key={i}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                              >
                                {skill}
                              </span>
                            ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-12 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No preview available.
                  </div>
                )}

                <div className="mt-auto space-y-2 border-t border-slate-200/80 pt-4 dark:border-zinc-800">
                  <Link
                    to={`/resume/${previewResumeId}`}
                    className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <span>Continue in full editor</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      to={`/cover-letter?resumeId=${previewResumeId}`}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cover Letter</span>
                    </Link>
                    <Link
                      to={`/outreach?resumeId=${previewResumeId}`}
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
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
