import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileEdit,
  FilePlus2,
  FileText,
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
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import {
  createManualResume,
  downloadManualResumePdf,
  getCareerVault,
  getManualResume,
  getManualResumes,
  getOwnedReports,
  getReport,
  renameManualResume,
  updateReportTags,
  updateResumeTags,
} from '../api/client'
import { clearFlow, startFlow } from '../api/tracing'
import { useAuth } from '../auth/AuthContext'
import RecentWork from '../components/Dashboard/RecentWork'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import {
  HighlightText,
  MAX_WORKSPACE_TAGS,
  STARTER_WORKSPACE_TAGS,
  getScoreStyles,
  getTagTone,
  normalizeTagInput,
} from '../components/Dashboard/workspaceHelpers'
import type {
  AnalysisResponse,
  ManualResumeSummary,
  ReportSummary,
  ResumeEditorDocument,
} from '../types'

type WorkspaceItem =
  | {
      key: string
      kind: 'resume'
      id: string
      title: string
      subtitle: string
      company: string | null
      timestamp: number
      dateIso: string
      tags: string[]
      match: null
      resume: ManualResumeSummary
    }
  | {
      key: string
      kind: 'report'
      id: string
      title: string
      subtitle: string
      company: string | null
      timestamp: number
      dateIso: string
      tags: string[]
      match: number | null
      report: ReportSummary
    }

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

function WorkspaceLoading() {
  return (
    <div
      className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white dark:border-zinc-800 dark:bg-zinc-900"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Loading saved resumes and reports</span>
      <div className="grid min-h-[560px] grid-cols-1 animate-pulse lg:grid-cols-12">
        <div className="divide-y divide-slate-100 border-slate-200/80 dark:divide-zinc-800 dark:border-zinc-800 lg:col-span-7 lg:border-r">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center justify-between gap-3 px-5 py-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="h-8 w-11 rounded-lg bg-slate-200 dark:bg-zinc-800" />
                <div className="space-y-2 flex-1">
                  <div className="h-3.5 w-2/3 rounded bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-2.5 w-1/3 rounded bg-slate-100 dark:bg-zinc-800/70" />
                </div>
              </div>
              <div className="h-3 w-12 rounded bg-slate-100 dark:bg-zinc-800" />
            </div>
          ))}
        </div>
        <div className="hidden space-y-5 p-6 lg:col-span-5 lg:block">
          <div className="h-5 w-3/4 rounded bg-slate-200 dark:bg-zinc-800" />
          <div className="h-20 rounded-xl bg-slate-100 dark:bg-zinc-800/60" />
          <div className="h-44 rounded-xl bg-slate-100 dark:bg-zinc-800/60" />
        </div>
      </div>
    </div>
  )
}

const RECENT_LIMIT = 4
const STREAM_PAGE_SIZE = 20
const MAX_VISIBLE_FILTER_PILLS = 8

export default function ResumeEditorStartPage({ recentOnly = false }: { recentOnly?: boolean }) {
  const { user, status, loading, signIn } = useAuth()
  const canCreate = Boolean(status?.resume_editor_available)
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialView = searchParams.get('view')
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const [reports, setReports] = useState<ReportSummary[]>([])
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [dataLoading, setDataLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  // Search, filter & selection state
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTab, setActiveTab] = useState<'all' | 'resumes' | 'reports'>(
    initialView === 'reports' ? 'reports' : initialView === 'resumes' ? 'resumes' : 'all',
  )
  const [activeTagFilter, setActiveTagFilter] = useState<string | null>(null)
  const [activeCompanyFilter, setActiveCompanyFilter] = useState<string | null>(null)
  const [showAllFilterPills, setShowAllFilterPills] = useState(false)
  const [sortBy, setSortBy] = useState<'recent' | 'match_desc' | 'name_asc'>('recent')
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false)

  // Inspector inline rename state
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [nameDraft, setNameDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [renameSaving, setRenameSaving] = useState(false)

  // Inspector tag input state
  const [tagDraft, setTagDraft] = useState('')
  const [tagSaving, setTagSaving] = useState(false)

  // Cached live snapshots for right inspector (zero refetch on repeated selection)
  const [resumeCache, setResumeCache] = useState<Record<string, ResumeEditorDocument>>({})
  const [resumeDetailLoadingId, setResumeDetailLoadingId] = useState<string | null>(null)
  const [reportCache, setReportCache] = useState<Record<string, AnalysisResponse>>({})
  const [reportDetailLoadingId, setReportDetailLoadingId] = useState<string | null>(null)

  // Career Vault & async action feedback
  const [vaultModalOpen, setVaultModalOpen] = useState(false)
  const [vaultWordCount, setVaultWordCount] = useState<number | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [cloningId, setCloningId] = useState<string | null>(null)
  const [downloadingId, setDownloadingId] = useState<string | null>(null)

  useEffect(() => {
    const view = searchParams.get('view')
    if (view === 'reports' || view === 'resumes' || view === 'all') {
      setActiveTab(view)
    }
  }, [searchParams])

  function showToast(msg: string) {
    setToastMessage(msg)
    window.setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current))
    }, 3000)
  }

  function loadVaultStatus() {
    if (typeof getCareerVault !== 'function') return
    getCareerVault()
      .then((vault) => {
        const trimmed = (vault?.raw_content ?? '').trim()
        setVaultWordCount(trimmed ? trimmed.split(/\s+/).length : 0)
      })
      .catch(() => setVaultWordCount(null))
  }

  useEffect(() => {
    if (!user || loading) return
    let active = true
    setDataLoading(true)
    setLoadError(null)
    const limit = recentOnly ? RECENT_LIMIT : undefined
    Promise.allSettled([getOwnedReports(limit), canCreate ? getManualResumes(limit) : Promise.resolve([])])
      .then(([reportResult, resumeResult]) => {
        if (!active) return
        const errors: string[] = []
        if (reportResult.status === 'fulfilled') setReports(reportResult.value)
        else errors.push(reportResult.reason?.message || 'Could not load reports.')
        if (resumeResult.status === 'fulfilled') setResumes(resumeResult.value)
        else errors.push(resumeResult.reason?.message || 'Could not load resumes.')
        setLoadError(errors.join(' ') || null)
        setDataLoading(false)
      })

    if (!recentOnly && typeof getCareerVault === 'function') {
      getCareerVault()
        .then((vault) => {
          if (!active) return
          const trimmed = (vault?.raw_content ?? '').trim()
          setVaultWordCount(trimmed ? trimmed.split(/\s+/).length : 0)
        })
        .catch(() => {
          if (active) setVaultWordCount(null)
        })
    }

    return () => {
      active = false
    }
  }, [reloadToken, recentOnly, canCreate, loading, user?.id])

  // Build unified stream of Resumes + Job Reports
  const allItems = useMemo<WorkspaceItem[]>(() => {
    const resumeItems: WorkspaceItem[] = resumes.map((r) => ({
      key: `resume:${r.id}`,
      kind: 'resume',
      id: r.id,
      title: r.display_name || r.full_name || 'Untitled resume',
      subtitle: 'Resume',
      company: null,
      timestamp: new Date(r.updated_at).getTime() || 0,
      dateIso: r.updated_at,
      tags: Array.isArray(r.tags) ? r.tags : [],
      match: null,
      resume: r,
    }))

    const reportItems: WorkspaceItem[] = reports.map((rep) => ({
      key: `report:${rep.id}`,
      kind: 'report',
      id: rep.id,
      title: reportLabel(rep),
      subtitle: rep.target_company?.trim() || 'Job report',
      company: rep.target_company?.trim() || null,
      timestamp: new Date(rep.created_at).getTime() || 0,
      dateIso: rep.created_at,
      tags: Array.isArray(rep.tags) ? rep.tags : [],
      match: typeof rep.overall_match === 'number' ? Math.round(rep.overall_match) : null,
      report: rep,
    }))

    return [...resumeItems, ...reportItems]
  }, [resumes, reports])

  // Tag directory (sorted by frequency) + detected companies not already present as a custom tag
  const tagCounts = useMemo(() => {
    const map = new Map<string, number>()
    allItems.forEach((item) => {
      item.tags.forEach((tag) => {
        map.set(tag, (map.get(tag) || 0) + 1)
      })
    })
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [allItems])

  const companyDirectory = useMemo(() => {
    const tagSet = new Set(tagCounts.map(([tag]) => tag.toLowerCase()))
    const map = new Map<string, { name: string; count: number }>()
    reports.forEach((r) => {
      const comp = r.target_company?.trim()
      if (!comp || tagSet.has(comp.toLowerCase())) return
      const key = comp.toLowerCase()
      const existing = map.get(key)
      if (existing) existing.count += 1
      else map.set(key, { name: comp, count: 1 })
    })
    resumes.forEach((r) => {
      const lowerTitle = (r.display_name || '').toLowerCase()
      map.forEach((entry, key) => {
        if (lowerTitle.includes(key)) entry.count += 1
      })
    })
    return Array.from(map.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  }, [reports, resumes, tagCounts])

  // Combined filter pills (custom #tags first, then auto-detected company pills)
  const filterPills = useMemo(() => {
    const pills: Array<{ type: 'tag' | 'company'; value: string; label: string; count: number }> = [
      ...tagCounts.map(([tag, count]) => ({ type: 'tag' as const, value: tag, label: `#${tag}`, count })),
      ...companyDirectory.map((c) => ({ type: 'company' as const, value: c.name, label: c.name, count: c.count })),
    ]
    return pills
  }, [tagCounts, companyDirectory])

  // Filter & sort unified stream
  const filteredItems = useMemo(() => {
    const cleanQuery = searchQuery.trim().toLowerCase().replace(/^#+/, '')
    const activeCompLower = activeCompanyFilter?.toLowerCase() ?? null

    const list = allItems.filter((item) => {
      if (activeTab === 'resumes' && item.kind !== 'resume') return false
      if (activeTab === 'reports' && item.kind !== 'report') return false
      if (activeTagFilter && !item.tags.includes(activeTagFilter)) return false
      if (activeCompLower) {
        const matchesCompany =
          (item.company && item.company.toLowerCase().includes(activeCompLower)) ||
          item.title.toLowerCase().includes(activeCompLower) ||
          item.tags.some((t) => t.toLowerCase() === activeCompLower)
        if (!matchesCompany) return false
      }
      if (!cleanQuery) return true
      return (
        item.title.toLowerCase().includes(cleanQuery) ||
        (item.company && item.company.toLowerCase().includes(cleanQuery)) ||
        (item.kind === 'resume' && (item.resume.full_name || '').toLowerCase().includes(cleanQuery)) ||
        item.tags.some((t) => t.toLowerCase().includes(cleanQuery))
      )
    })

    if (sortBy === 'name_asc') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title))
    }
    if (sortBy === 'match_desc') {
      return [...list].sort((a, b) => (b.match ?? -1) - (a.match ?? -1) || b.timestamp - a.timestamp)
    }
    return [...list].sort((a, b) => b.timestamp - a.timestamp)
  }, [allItems, activeTab, activeTagFilter, activeCompanyFilter, searchQuery, sortBy])

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / STREAM_PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * STREAM_PAGE_SIZE
    return filteredItems.slice(start, start + STREAM_PAGE_SIZE)
  }, [filteredItems, safePage])

  // Keep selected item in sync with filtered list
  useEffect(() => {
    if (recentOnly) return
    if (filteredItems.length === 0) {
      if (selectedKey !== null) setSelectedKey(null)
      return
    }
    if (!selectedKey || !filteredItems.some((item) => item.key === selectedKey)) {
      setSelectedKey(filteredItems[0].key)
    }
  }, [recentOnly, filteredItems, selectedKey])

  const selectedItem = useMemo(
    () => filteredItems.find((item) => item.key === selectedKey) || null,
    [filteredItems, selectedKey],
  )

  // Reset inline rename / tag draft when switching selection
  useEffect(() => {
    setTagDraft('')
    if (selectedItem?.kind !== 'resume' || renamingId !== selectedItem.id) {
      if (!renameSaving) {
        setRenamingId(null)
        setRenameError(null)
      }
    }
  }, [selectedKey])

  // Lazy-fetch selected resume snapshot (cached locally for instant switching)
  useEffect(() => {
    if (!selectedItem || selectedItem.kind !== 'resume') return
    const id = selectedItem.id
    if (resumeCache[id] || typeof getManualResume !== 'function') return
    let active = true
    setResumeDetailLoadingId(id)
    Promise.resolve(getManualResume(id))
      .then((doc) => {
        if (!active || !doc) return
        setResumeCache((prev) => ({ ...prev, [id]: doc }))
      })
      .catch(() => {})
      .finally(() => {
        if (active) setResumeDetailLoadingId((cur) => (cur === id ? null : cur))
      })
    return () => {
      active = false
    }
  }, [selectedItem, resumeCache])

  // Lazy-fetch selected report details when available (cached locally)
  useEffect(() => {
    if (!selectedItem || selectedItem.kind !== 'report') return
    const id = selectedItem.id
    if (reportCache[id] || typeof getReport !== 'function') return
    let active = true
    setReportDetailLoadingId(id)
    Promise.resolve(getReport(id))
      .then((resp) => {
        if (!active || !resp) return
        setReportCache((prev) => ({ ...prev, [id]: resp }))
      })
      .catch(() => {})
      .finally(() => {
        if (active) setReportDetailLoadingId((cur) => (cur === id ? null : cur))
      })
    return () => {
      active = false
    }
  }, [selectedItem, reportCache])

  // Keyboard navigation: / or Cmd+K focuses search, Up/Down navigates list, Escape closes mobile sheet
  useEffect(() => {
    if (recentOnly) return
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      const inEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable

      if (e.key === 'Escape') {
        if (mobileInspectorOpen) {
          setMobileInspectorOpen(false)
        } else if (document.activeElement === searchInputRef.current) {
          searchInputRef.current?.blur()
        }
        return
      }

      if (e.key === '/' && !inEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault()
        searchInputRef.current?.focus()
        return
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
        return
      }

      if (!inEditable && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && paginatedItems.length > 0) {
        e.preventDefault()
        const idx = paginatedItems.findIndex((item) => item.key === selectedKey)
        const nextIdx =
          e.key === 'ArrowDown'
            ? Math.min(paginatedItems.length - 1, idx < 0 ? 0 : idx + 1)
            : Math.max(0, idx < 0 ? 0 : idx - 1)
        setSelectedKey(paginatedItems[nextIdx].key)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [recentOnly, mobileInspectorOpen, paginatedItems, selectedKey])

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
      setResumeCache((prev) =>
        prev[resume.id] ? { ...prev, [resume.id]: { ...prev[resume.id], display_name: updated.display_name } } : prev,
      )
      cancelRename()
      showToast('Resume name updated.')
    } catch (caught) {
      setRenameError(caught instanceof Error ? caught.message : 'Could not rename this resume.')
    } finally {
      setRenameSaving(false)
    }
  }

  async function persistItemTags(item: WorkspaceItem, nextTags: string[]) {
    const previousTags = item.tags
    setTagSaving(true)

    if (item.kind === 'resume') {
      setResumes((prev) => prev.map((r) => (r.id === item.id ? { ...r, tags: nextTags } : r)))
      try {
        if (typeof updateResumeTags === 'function') {
          const saved = await updateResumeTags(item.id, nextTags)
          if (saved?.tags) {
            setResumes((prev) => prev.map((r) => (r.id === item.id ? { ...r, tags: saved.tags } : r)))
          }
        }
      } catch (err) {
        setResumes((prev) => prev.map((r) => (r.id === item.id ? { ...r, tags: previousTags } : r)))
        showToast(err instanceof Error ? err.message : 'Could not save tag.')
      } finally {
        setTagSaving(false)
      }
      return
    }

    setReports((prev) => prev.map((r) => (r.id === item.id ? { ...r, tags: nextTags } : r)))
    try {
      if (typeof updateReportTags === 'function') {
        const saved = await updateReportTags(item.id, nextTags)
        if (saved?.tags) {
          setReports((prev) => prev.map((r) => (r.id === item.id ? { ...r, tags: saved.tags } : r)))
        }
      }
    } catch (err) {
      setReports((prev) => prev.map((r) => (r.id === item.id ? { ...r, tags: previousTags } : r)))
      showToast(err instanceof Error ? err.message : 'Could not save tag.')
    } finally {
      setTagSaving(false)
    }
  }

  async function handleAddTag(item: WorkspaceItem, rawValue: string) {
    const normalized = normalizeTagInput(rawValue)
    if (!normalized) return
    if (item.tags.includes(normalized)) {
      setTagDraft('')
      return
    }
    if (item.tags.length >= MAX_WORKSPACE_TAGS) {
      showToast(`You can add up to ${MAX_WORKSPACE_TAGS} tags per item.`)
      return
    }
    setTagDraft('')
    await persistItemTags(item, [...item.tags, normalized])
  }

  async function handleRemoveTag(item: WorkspaceItem, tagToRemove: string) {
    const nextTags = item.tags.filter((t) => t !== tagToRemove)
    if (activeTagFilter === tagToRemove) {
      const stillUsedElsewhere = allItems.some((other) => other.key !== item.key && other.tags.includes(tagToRemove))
      if (!stillUsedElsewhere) setActiveTagFilter(null)
    }
    await persistItemTags(item, nextTags)
  }

  async function handleDuplicateResume(resume: ManualResumeSummary) {
    const flowId = startFlow('duplicate_resume')
    try {
      setCloningId(resume.id)
      const full = resumeCache[resume.id] || (await getManualResume(resume.id))
      if (!full?.document) throw new Error('No resume content to duplicate.')
      const copyName = `${resume.display_name} (Copy)`
      const created = await createManualResume(full.document.contact.full_name || resume.full_name, full.document)
      if (created.resume_id) {
        await renameManualResume(created.resume_id, copyName)
      }
      const updatedList = await getManualResumes()
      setResumes(updatedList)
      if (created.resume_id) setSelectedKey(`resume:${created.resume_id}`)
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
      const full = resumeCache[resume.id] || (await getManualResume(resume.id))
      if (!full?.document) throw new Error('No resume content to download.')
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

  function resetAllFilters() {
    setSearchQuery('')
    setActiveTagFilter(null)
    setActiveCompanyFilter(null)
    setActiveTab('all')
    setCurrentPage(1)
  }

  if (loading) {
    return (
      <div className="grid place-items-center py-24 text-sm text-slate-500 dark:text-zinc-400">
        Checking your account...
      </div>
    )
  }

  if (!user && !canCreate && location.pathname === '/resume-editor') {
    return (
      <section className="mx-auto max-w-lg py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Resume Builder is temporarily unavailable</h1>
        <p className="mt-3 text-slate-600 dark:text-zinc-300">Please try again later.</p>
        <Link to={ANALYZE_PATH} className="btn-primary mt-7">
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
            onClick={() => signIn(location.pathname === '/dashboard' ? location.pathname + location.search : '/resume-editor')}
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

  if (recentOnly) {
    return <RecentWork items={filteredItems.slice(0, RECENT_LIMIT)} loading={dataLoading} error={loadError}
      retry={() => setReloadToken(n => n + 1)} canCreate={canCreate} canWriteLetter={Boolean(status?.cover_letter_available)} />
  }

  function renderInspectorBody(item: WorkspaceItem | null) {
    if (!item) {
      return (
        <div className="m-auto py-16 text-center space-y-2.5 max-w-xs">
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            {allItems.length === 0 ? 'Your workspace is ready' : 'No item selected'}
          </p>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
            {allItems.length === 0
              ? 'Create a resume draft or analyze a job description to get started.'
              : 'Select a resume or job report on the left to preview, tag, or open it.'}
          </p>
        </div>
      )
    }

    const existingTagNames = tagCounts.map(([t]) => t)
    const quickPickTags = Array.from(new Set([...existingTagNames, ...STARTER_WORKSPACE_TAGS]))
      .filter((t) => !item.tags.includes(t))
      .slice(0, 5)

    const tagsEditor = (
      <div className="space-y-2">
        <div className="font-mono text-[10.5px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
          Tags
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {item.tags.map((tag) => (
            <span
              key={tag}
              className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium ${getTagTone(tag)}`}
            >
              <button
                type="button"
                onClick={() => {
                  setActiveCompanyFilter(null)
                  setActiveTagFilter((cur) => (cur === tag ? null : tag))
                  setCurrentPage(1)
                }}
                className="hover:underline"
              >
                #{tag}
              </button>
              <button
                type="button"
                disabled={tagSaving}
                onClick={() => void handleRemoveTag(item, tag)}
                aria-label={`Remove tag ${tag}`}
                className="ml-0.5 opacity-60 hover:opacity-100 disabled:opacity-30"
              >
                ×
              </button>
            </span>
          ))}
          {item.tags.length === 0 && (
            <span className="text-xs text-slate-400 dark:text-zinc-500">No tags yet</span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            void handleAddTag(item, tagDraft)
          }}
          className="flex items-center gap-1.5 pt-0.5"
        >
          <label htmlFor={`workspace-tag-input-${item.id}`} className="sr-only">
            Add tag
          </label>
          <input
            id={`workspace-tag-input-${item.id}`}
            type="text"
            value={tagDraft}
            disabled={tagSaving}
            onChange={(e) => setTagDraft(e.target.value)}
            placeholder="Add a tag (e.g. applied, v2, referral)..."
            className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:outline-none disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500"
          />
          <button
            type="submit"
            disabled={tagSaving || !tagDraft.trim()}
            className="h-8 shrink-0 rounded-lg border border-slate-300 bg-slate-100 px-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-200 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
          >
            Add
          </button>
        </form>

        {quickPickTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 pt-0.5">
            <span className="mr-1 text-[11px] text-slate-400 dark:text-zinc-500">Quick:</span>
            {quickPickTags.map((tag) => (
              <button
                key={tag}
                type="button"
                disabled={tagSaving}
                onClick={() => void handleAddTag(item, tag)}
                className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-200 hover:text-slate-900 disabled:opacity-40 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-white"
              >
                +{tag}
              </button>
            ))}
          </div>
        )}
      </div>
    )

    if (item.kind === 'resume') {
      const resume = item.resume
      const isRenaming = renamingId === resume.id
      const isBusy = cloningId === resume.id || downloadingId === resume.id
      const cachedDoc = resumeCache[resume.id]?.document
      const isLoadingDoc = resumeDetailLoadingId === resume.id && !cachedDoc

      return (
        <>
          <div className="space-y-5">
            <div>
              <div className="flex items-center gap-2 text-xs">
                <span className="rounded-md bg-brand-500/10 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-400/15 dark:text-brand-300">
                  Resume draft
                </span>
                <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                  Edited {formatDate(resume.updated_at)}
                </span>
              </div>

              {isRenaming ? (
                <form
                  className="mt-2.5 space-y-2"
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
                      className="h-9 min-w-0 flex-1 rounded-lg border border-brand-500 bg-slate-50 px-2.5 text-sm font-medium text-slate-900 focus:outline-none disabled:opacity-60 dark:bg-zinc-950 dark:text-white"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={renameSaving}
                      className="inline-flex h-9 items-center gap-1 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      {renameSaving ? 'Saving...' : 'Save name'}
                    </button>
                    <button
                      type="button"
                      disabled={renameSaving}
                      onClick={cancelRename}
                      className="h-9 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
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
              ) : (
                <div className="mt-2 flex items-start justify-between gap-2">
                  <h2 className="text-[17px] font-semibold leading-snug tracking-tight text-slate-900 dark:text-white">
                    {resume.display_name}
                  </h2>
                  <button
                    type="button"
                    disabled={renameSaving}
                    onClick={() => beginRename(resume)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
                  >
                    <Pencil className="h-3 w-3" aria-hidden="true" />
                    <span>Rename</span>
                  </button>
                </div>
              )}
            </div>

            {tagsEditor}

            {/* Live Snapshot */}
            <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-zinc-800">
              <div className="font-mono text-[10.5px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Snapshot
              </div>

              {isLoadingDoc ? (
                <div className="animate-pulse space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
                  <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-2.5 w-48 rounded bg-slate-200/70 dark:bg-zinc-800/70" />
                  <div className="h-2.5 w-full rounded bg-slate-200/70 dark:bg-zinc-800/70" />
                  <div className="h-2.5 w-5/6 rounded bg-slate-200/70 dark:bg-zinc-800/70" />
                </div>
              ) : cachedDoc ? (
                <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-950/50">
                  <div>
                    <div className="text-[13px] font-semibold text-slate-900 dark:text-white">
                      {cachedDoc.contact.full_name}
                    </div>
                    {(cachedDoc.contact.email || cachedDoc.contact.location) && (
                      <div className="mt-0.5 flex flex-wrap gap-x-2 text-slate-500 dark:text-zinc-400 break-all">
                        {cachedDoc.contact.email && <span>{cachedDoc.contact.email}</span>}
                        {cachedDoc.contact.location && <span>· {cachedDoc.contact.location}</span>}
                      </div>
                    )}
                  </div>

                  {cachedDoc.summary && (
                    <p className="border-t border-slate-200/70 pt-2.5 leading-relaxed text-slate-600 line-clamp-3 dark:border-zinc-800 dark:text-zinc-300">
                      {cachedDoc.summary}
                    </p>
                  )}

                  {cachedDoc.experience?.length > 0 && (
                    <div className="space-y-2 border-t border-slate-200/70 pt-2.5 dark:border-zinc-800">
                      {cachedDoc.experience.slice(0, 1).map((exp) => (
                        <div key={exp.id} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {exp.title}
                              {exp.organization ? ` · ${exp.organization}` : ''}
                            </span>
                            {(exp.start_date || exp.end_date) && (
                              <span className="shrink-0 font-mono text-[10.5px] text-slate-400 dark:text-zinc-500">
                                {exp.start_date} - {exp.end_date || 'Present'}
                              </span>
                            )}
                          </div>
                          {exp.bullets?.length > 0 && (
                            <ul className="list-disc space-y-1 pl-4 leading-relaxed text-slate-600 dark:text-zinc-300">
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
                  )}

                  {cachedDoc.skills?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 border-t border-slate-200/70 pt-2.5 dark:border-zinc-800">
                      {cachedDoc.skills
                        .flatMap((group) => group.skills)
                        .slice(0, 8)
                        .map((skill, idx) => (
                          <span
                            key={idx}
                            className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                          >
                            {skill}
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs text-slate-500 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-400">
                  {resume.full_name ? `${resume.full_name} · ` : ''}
                  Ready to open in the live LaTeX editor or download as PDF.
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 dark:border-zinc-800">
            <Link
              to={`/resume/${resume.id}`}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-[13px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <span>Continue editing</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>

            <div className="grid grid-cols-4 gap-1.5 text-xs font-medium">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleDownloadPdf(resume)}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleDuplicateResume(resume)}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy</span>
              </button>
              <Link
                to={`/cover-letter?resumeId=${resume.id}`}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Letter</span>
              </Link>
              <Link
                to={`/outreach?resumeId=${resume.id}`}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Outreach</span>
              </Link>
            </div>
          </div>
        </>
      )
    }

    // Job Report Inspector
    const report = item.report
    const score = item.match
    const scoreStyles = getScoreStyles(score)
    const cachedReport = reportCache[report.id]?.result
    const isLoadingReport = reportDetailLoadingId === report.id && !cachedReport
    const topStrengths = cachedReport?.strengths?.slice(0, 2) || []
    const topGap = cachedReport?.missing_skills?.[0] || null

    return (
      <>
        <div className="space-y-5">
          <div>
            <div className="flex items-center gap-2 text-xs">
              <span className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${scoreStyles.badgeClass}`}>
                Job report · {scoreStyles.label}
              </span>
              <span className="font-mono text-[11px] text-slate-500 dark:text-zinc-400">
                {formatDate(report.created_at)}
              </span>
            </div>

            <div className="mt-3 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="text-[18px] font-semibold leading-snug tracking-tight text-slate-900 dark:text-white">
                  {item.title}
                </h2>
                {report.target_company && (
                  <p className="mt-0.5 text-sm font-medium text-slate-500 dark:text-zinc-400">
                    {report.target_company}
                  </p>
                )}
              </div>

              {score !== null && (
                <div className="shrink-0 text-right">
                  <div className={`font-mono text-[28px] font-bold leading-none tabular-nums ${scoreStyles.textClass}`}>
                    {score}%
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-zinc-400">ATS match</div>
                </div>
              )}
            </div>

            {score !== null && (
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                <div className={`h-full rounded-full ${scoreStyles.barClass}`} style={{ width: `${score}%` }} />
              </div>
            )}
          </div>

          {tagsEditor}

          <div className="space-y-2.5 border-t border-slate-100 pt-4 dark:border-zinc-800">
            <div className="font-mono text-[10.5px] font-medium uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Readiness summary
            </div>

            {isLoadingReport ? (
              <div className="animate-pulse space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/50">
                <div className="h-3 w-full rounded bg-slate-200 dark:bg-zinc-800" />
                <div className="h-3 w-4/5 rounded bg-slate-200/70 dark:bg-zinc-800/70" />
              </div>
            ) : cachedReport ? (
              <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs dark:border-zinc-800 dark:bg-zinc-950/50">
                {cachedReport.summary && (
                  <p className="leading-relaxed text-slate-600 line-clamp-4 dark:text-zinc-300">
                    {cachedReport.summary}
                  </p>
                )}
                {(topStrengths.length > 0 || topGap) && (
                  <ul className="space-y-1.5 border-t border-slate-200/70 pt-2.5 text-slate-600 dark:border-zinc-800 dark:text-zinc-300">
                    {topStrengths.map((s, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="text-emerald-600 dark:text-emerald-400" aria-hidden="true">•</span>
                        <span className="line-clamp-2">{s}</span>
                      </li>
                    ))}
                    {topGap && (
                      <li className="flex items-start gap-2">
                        <span className="text-amber-600 dark:text-amber-400" aria-hidden="true">•</span>
                        <span className="line-clamp-2">Key gap to address: {topGap}</span>
                      </li>
                    )}
                  </ul>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 text-xs leading-relaxed text-slate-500 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-400">
                Open the full report to inspect requirement evidence, missing keywords, and role-tailored bullet suggestions.
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 space-y-2 border-t border-slate-100 pt-5 dark:border-zinc-800">
          {canCreate && <Link
            to={`/report/${report.id}/resume`}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-[13px] font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <span>Improve resume</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>}

          <div className="grid grid-cols-3 gap-1.5 text-xs font-medium">
            <Link
              to={`/report/${report.id}`}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              View report
            </Link>
            <Link
              to="/cover-letter"
              className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Cover Letter
            </Link>
            <Link
              to="/outreach"
              className="inline-flex h-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 transition-colors hover:bg-slate-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              Outreach
            </Link>
          </div>
        </div>
      </>
    )
  }

  const hasFilters = Boolean(searchQuery.trim() || activeTagFilter || activeCompanyFilter || activeTab !== 'all')
  const visiblePills = showAllFilterPills ? filterPills : filterPills.slice(0, MAX_VISIBLE_FILTER_PILLS)
  const hiddenPillCount = Math.max(0, filterPills.length - MAX_VISIBLE_FILTER_PILLS)
  const filteredResumeCount = filteredItems.filter((i) => i.kind === 'resume').length
  const filteredReportCount = filteredItems.filter((i) => i.kind === 'report').length

  return (
    <div className="flex w-full flex-1 flex-col space-y-4 pb-4">
      {/* Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.14 }}
            className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-zinc-800 bg-slate-900 px-4 py-2.5 text-xs font-medium text-white shadow-xl dark:border-zinc-700 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 1. Top Control Strip: Title + ONE Unified Search + Two Actions */}
      <header className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-baseline gap-2.5 shrink-0">
          <h1 className="text-[22px] font-semibold tracking-tight leading-none text-slate-900 dark:text-white">
            Workspace
          </h1>
          <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
            {resumes.length} resume{resumes.length === 1 ? '' : 's'} · {reports.length} report{reports.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="flex h-10 flex-1 items-center gap-2.5 rounded-xl border border-slate-300/90 bg-white px-3 shadow-xs transition-[border-color,box-shadow] focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/10 dark:border-zinc-700 dark:bg-zinc-900 dark:focus-within:border-brand-400 lg:max-w-2xl xl:max-w-3xl">
          <Search className="h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
          <label htmlFor="workspace-unified-search" className="sr-only">
            Search resumes, reports, companies, or tags
          </label>
          <input
            id="workspace-unified-search"
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setCurrentPage(1)
            }}
            placeholder="Search resumes, reports, companies, or #tags..."
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white dark:placeholder:text-zinc-500"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('')
                setCurrentPage(1)
              }}
              className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-300"
            >
              Clear
            </button>
          ) : (
            <kbd className="pointer-events-none hidden rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10.5px] text-slate-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-500 sm:inline-flex">
              /
            </kbd>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={ANALYZE_PATH}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-300/90 bg-white px-3.5 text-[13px] font-medium text-slate-800 shadow-xs transition-colors hover:border-slate-400 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            <Target className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" />
            <span>Analyze for a job</span>
          </Link>
          {canCreate && <Link
            to="/resume-editor/new"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 text-[13px] font-semibold text-white shadow-xs transition-colors hover:bg-slate-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            <span>Create new resume</span>
          </Link>}
        </div>
      </header>

      {/* Error State */}
      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-sm text-rose-800 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200"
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

      {/* 2. Single-Line Filter Bar: Type + Clickable Tags/Companies + Sort */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 flex-1">
          <div
            className="mr-1 inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
            role="tablist"
            aria-label="Filter work type"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'resumes', label: 'Resumes' },
                { id: 'reports', label: 'Reports' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => {
                  setActiveTab(tab.id)
                  setCurrentPage(1)
                }}
                className={`h-7 rounded-md px-2.5 text-xs font-medium transition-colors ${
                  activeTab === tab.id
                    ? 'bg-white font-semibold text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                    : 'text-slate-600 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {filterPills.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => {
                  setActiveTagFilter(null)
                  setActiveCompanyFilter(null)
                  setCurrentPage(1)
                }}
                aria-pressed={!activeTagFilter && !activeCompanyFilter}
                className={`inline-flex h-7 items-center rounded-full border px-2.5 text-xs font-medium transition-colors ${
                  !activeTagFilter && !activeCompanyFilter
                    ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                }`}
              >
                All tags
              </button>

              {visiblePills.map((pill) => {
                const isActive =
                  pill.type === 'tag'
                    ? activeTagFilter === pill.value
                    : activeCompanyFilter?.toLowerCase() === pill.value.toLowerCase()
                return (
                  <button
                    key={`${pill.type}:${pill.value}`}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={pill.label}
                    onClick={() => {
                      if (pill.type === 'tag') {
                        setActiveCompanyFilter(null)
                        setActiveTagFilter((cur) => (cur === pill.value ? null : pill.value))
                      } else {
                        setActiveTagFilter(null)
                        setActiveCompanyFilter((cur) =>
                          cur?.toLowerCase() === pill.value.toLowerCase() ? null : pill.value,
                        )
                      }
                      setCurrentPage(1)
                    }}
                    className={`inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors ${
                      isActive
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300'
                    }`}
                  >
                    <span>{pill.label}</span>
                    <span aria-hidden="true" className="font-mono text-[10.5px] opacity-65">
                      {pill.count}
                    </span>
                  </button>
                )
              })}

              {hiddenPillCount > 0 && (
                <button
                  type="button"
                  onClick={() => setShowAllFilterPills((prev) => !prev)}
                  className="inline-flex h-7 items-center rounded-full border border-dashed border-slate-300 px-2.5 text-xs font-medium text-slate-500 hover:border-slate-400 hover:text-slate-800 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-white"
                >
                  {showAllFilterPills ? 'Less' : `+${hiddenPillCount} more`}
                </button>
              )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden font-mono text-[11px] text-slate-400 dark:text-zinc-500 md:inline">
            ↑↓ browse
          </span>
          <select
            aria-label="Sort workspace items"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'recent' | 'match_desc' | 'name_asc')}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-brand-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value="recent">Newest first</option>
            <option value="match_desc">Highest match</option>
            <option value="name_asc">Name (A to Z)</option>
          </select>
        </div>
      </div>

      {/* 3. Single Split Workspace Frame */}
      {dataLoading ? (
        <WorkspaceLoading />
      ) : (
        <section
          aria-label="Workspace list and preview"
          className="grid flex-1 grid-cols-1 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900 lg:min-h-[calc(100dvh-13.5rem)] lg:grid-cols-12"
        >
          {/* Left Pane: Quiet Unified Stream */}
          <div className="flex min-h-0 flex-col border-slate-200/80 dark:border-zinc-800 lg:col-span-7 lg:border-r">
            <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/90 px-5 py-2.5 text-[11.5px] text-slate-500 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400">
              <span className="font-medium">
                {filteredItems.length} item{filteredItems.length === 1 ? '' : 's'} ({filteredResumeCount} resume
                {filteredResumeCount === 1 ? '' : 's'}, {filteredReportCount} report
                {filteredReportCount === 1 ? '' : 's'})
              </span>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-semibold text-brand-700 hover:underline dark:text-brand-400"
                >
                  Reset filters
                </button>
              )}
            </div>

            {paginatedItems.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-12 text-center">
                <p className="text-sm font-medium text-slate-700 dark:text-zinc-200">
                  {hasFilters ? 'No matching resumes or reports.' : 'No reports or resumes yet'}
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                  {hasFilters
                    ? 'Try a different keyword or clear your active tag filter.'
                    : 'Create your first resume draft or run an analysis on a job link.'}
                </p>
                {hasFilters ? (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="mt-3 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                  >
                    Reset filters
                  </button>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                    {canCreate && <Link
                      to="/resume-editor/new"
                      className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-white dark:text-zinc-950"
                    >
                      Create first resume
                    </Link>}
                    <Link
                      to={ANALYZE_PATH}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                    >
                      Analyze a job description
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-zinc-800 lg:max-h-[calc(100dvh-18rem)]">
                {paginatedItems.map((item) => {
                  const isSelected = item.key === selectedKey
                  const visibleTags = item.tags.slice(0, 3)
                  const extraTags = item.tags.length - visibleTags.length
                  const scoreStyles = item.kind === 'report' ? getScoreStyles(item.match) : null

                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setSelectedKey(item.key)
                        setMobileInspectorOpen(true)
                      }}
                      onDoubleClick={() =>
                        navigate(item.kind === 'resume' ? `/resume/${item.id}` : `/report/${item.id}`)
                      }
                      aria-current={isSelected ? 'true' : undefined}
                      className={`relative flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors ${
                        isSelected
                          ? 'bg-sky-50/80 dark:bg-sky-950/25'
                          : 'hover:bg-slate-50/80 dark:hover:bg-zinc-800/40'
                      }`}
                    >
                      {isSelected && (
                        <span
                          aria-hidden="true"
                          className="absolute bottom-2 left-0 top-2 w-[3px] rounded-r bg-brand-600 dark:bg-brand-400"
                        />
                      )}

                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        {item.kind === 'resume' ? (
                          <span className="grid h-8 w-11 shrink-0 place-items-center rounded-lg border border-slate-200 bg-slate-100/90 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            <FileText className="h-4 w-4" aria-hidden="true" />
                          </span>
                        ) : (
                          <span
                            className={`grid h-8 w-11 shrink-0 place-items-center rounded-lg border font-mono text-[11.5px] font-bold tabular-nums ${
                              scoreStyles?.badgeClass || ''
                            }`}
                          >
                            {item.match !== null ? `${item.match}%` : '--'}
                          </span>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13.5px] font-semibold text-slate-900 dark:text-white">
                            <HighlightText text={item.title} query={searchQuery} />
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11.5px] text-slate-500 dark:text-zinc-400">
                            <span className="truncate max-w-[240px]">
                              <HighlightText text={item.subtitle} query={searchQuery} />
                            </span>
                            {visibleTags.map((tag) => (
                              <span
                                key={tag}
                                className={`rounded px-1.5 py-0.5 text-[10.5px] font-medium leading-none ${getTagTone(tag)}`}
                              >
                                #{tag}
                              </span>
                            ))}
                            {extraTags > 0 && (
                              <span className="font-mono text-[10.5px] text-slate-400 dark:text-zinc-500">
                                +{extraTags}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <span className="shrink-0 font-mono text-[11.5px] text-slate-400 dark:text-zinc-500">
                        {formatDate(item.dateIso, true)}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}

            {/* Quiet Left Footer: Career Vault shortcut + Pagination */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-slate-50/70 px-5 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950/50">
              <button
                type="button"
                onClick={() => setVaultModalOpen(true)}
                aria-label="Career Vault"
                className="inline-flex items-center gap-2 font-medium text-slate-600 transition-colors hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white"
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    vaultWordCount && vaultWordCount > 0 ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-zinc-500'
                  }`}
                />
                <span>Career Vault</span>
                <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-500 border border-slate-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-400">
                  {vaultWordCount === null
                    ? '--'
                    : vaultWordCount > 0
                      ? `${vaultWordCount.toLocaleString()} words`
                      : 'Empty'}
                </span>
              </button>

              {totalPages > 1 && (
                <div className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-7 items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    Prev
                  </button>
                  <span className="px-1 font-mono text-[11px]">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-7 items-center gap-0.5 rounded-md border border-slate-200 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right Pane (Desktop): Always-Ready Live Inspector */}
          <aside
            aria-label="Selected item details"
            className="hidden flex-col justify-between overflow-y-auto bg-white p-6 dark:bg-zinc-900 lg:col-span-5 lg:flex"
          >
            {renderInspectorBody(selectedItem)}
          </aside>
        </section>
      )}

      {/* Mobile Inspector Slide-Over Sheet (<lg screens) */}
      <AnimatePresence>
        {mobileInspectorOpen && selectedItem && (
          <div className="fixed inset-0 z-50 overflow-hidden lg:hidden" role="dialog" aria-modal="true" aria-label="Item details">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px]"
              onClick={() => setMobileInspectorOpen(false)}
            />
            <div className="pointer-events-none fixed inset-y-0 right-0 flex max-w-full pl-8">
              <motion.aside
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 28, stiffness: 320 }}
                className="pointer-events-auto flex h-full max-h-[100dvh] w-screen max-w-md flex-col justify-between overflow-y-auto border-l border-slate-200 bg-white p-5 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Details
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileInspectorOpen(false)}
                    aria-label="Close preview"
                    className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-zinc-700 dark:text-zinc-400"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                {renderInspectorBody(selectedItem)}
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
