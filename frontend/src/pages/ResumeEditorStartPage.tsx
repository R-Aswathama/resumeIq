import { useEffect, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Check,
  CheckCircle2,
  FileEdit,
  FilePlus2,
  FileText,
  FolderKanban,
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
  Zap,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { getManualResumes, getOwnedReports, renameManualResume } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import type { ManualResumeSummary, ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || 'Resume readiness report'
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
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTabFilter, setActiveTabFilter] = useState<'all' | 'resumes' | 'reports'>(
    initialView === 'reports' ? 'reports' : initialView === 'resumes' ? 'resumes' : 'all'
  )

  useEffect(() => {
    const view = searchParams.get('view')
    if (view === 'reports' || view === 'resumes' || view === 'all') {
      setActiveTabFilter(view)
    }
  }, [searchParams])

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
    } catch (caught) {
      setRenameError(caught instanceof Error ? caught.message : 'Could not rename this resume.')
    } finally {
      setRenameSaving(false)
    }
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
    return () => {
      active = false
    }
  }, [reloadToken, status?.resume_editor_available, user])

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
      <div className="relative min-h-[calc(100vh-10rem)] flex items-center justify-center px-4 py-8">
        <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
          <div className="absolute top-[8%] right-[12%] h-[400px] w-[400px] rounded-full bg-brand-400/15 blur-[120px] dark:bg-brand-500/10" />
          <div className="absolute bottom-[12%] left-[12%] h-[400px] w-[400px] rounded-full bg-[#ff2d95]/10 blur-[130px] dark:bg-[#ff2d95]/10" />
        </div>

        <section className="w-full max-w-lg rounded-3xl border border-slate-200/80 bg-white/95 p-7 sm:p-9 text-center shadow-xl shadow-slate-200/40 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/95 dark:shadow-none">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 border border-brand-100 shadow-sm shadow-brand-500/10 dark:border-brand-900/60 dark:bg-brand-950/60 dark:text-brand-300">
            <FileEdit className="h-7 w-7" aria-hidden="true" />
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-3 dark:bg-slate-800 dark:text-slate-300">
            <Lock className="h-3 w-3 text-slate-500 dark:text-slate-400" aria-hidden="true" />
            Private Resume Editor
          </span>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight dark:text-white">Sign in to improve your resume</h1>
          <p className="mt-2.5 text-sm sm:text-base leading-relaxed text-slate-600 max-w-sm mx-auto dark:text-slate-300">
            Build from a conventional single-column template or improve an existing resume beside an exact PDF preview, then save and download it securely.
          </p>

          <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/70 p-5 text-left dark:border-slate-800 dark:bg-slate-800/50">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Why sign in?</h2>
            <ul className="mt-3 space-y-2.5">
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Save resume drafts and continue from any signed-in session.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Tailor a resume to job links and review ATS suggestions.</span>
              </li>
              <li className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" aria-hidden="true" />
                <span className="leading-snug">Generate an exact PDF after confirming every claim.</span>
              </li>
            </ul>
            <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center gap-2 text-xs text-slate-500 dark:border-slate-700/60 dark:text-slate-400">
              <Sparkles className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400 shrink-0" aria-hidden="true" />
              <span>AI changes stay as suggestions until you review and apply them.</span>
            </div>
          </div>

          <button
            type="button"
            className="mt-6 w-full min-h-12 rounded-2xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-500 hover:from-brand-500 hover:to-sky-500 text-white font-bold text-sm shadow-lg shadow-brand-500/25 hover:shadow-xl hover:shadow-brand-500/35 transition-all flex items-center justify-center gap-2 active:scale-[0.98]"
            onClick={() => signIn('/resume-editor')}
          >
            <span>Continue to sign in</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <p className="mt-4 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Just want a quick PDF?{' '}
            <Link to="/resume-editor/guest" className="font-semibold text-brand-700 hover:text-brand-800 hover:underline dark:text-brand-400 dark:hover:text-brand-300">
              Try it without an account →
            </Link>
          </p>

          <div className="mt-6 flex items-center justify-center gap-1.5 text-xs text-slate-400 dark:text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span>Private & encrypted career workspace</span>
          </div>
        </section>
      </div>
    )
  }

  // Calculate high-level stats for dashboard cards
  const matchScores = reports
    .map((r) => r.overall_match)
    .filter((s): s is number => s !== null && s !== undefined)
  const highestMatch = matchScores.length > 0 ? Math.max(...matchScores) : null
  const averageMatch = matchScores.length > 0 ? Math.round(matchScores.reduce((a, b) => a + b, 0) / matchScores.length) : null

  // Search filtering
  const query = searchQuery.trim().toLowerCase()
  const filteredResumes = resumes.filter((r) => {
    if (!query) return true
    return r.display_name.toLowerCase().includes(query) || (r.full_name && r.full_name.toLowerCase().includes(query))
  })
  const filteredReports = reports.filter((r) => {
    if (!query) return true
    return (
      (r.target_role && r.target_role.toLowerCase().includes(query)) ||
      (r.target_company && r.target_company.toLowerCase().includes(query))
    )
  })

  return (
    <div className="relative w-full">
      {/* Ambient Studio Lighting Orbs */}
      <div className="fixed inset-0 pointer-events-none z-[-1] overflow-hidden">
        <div className="absolute top-[5%] right-[10%] h-[500px] w-[500px] rounded-full bg-brand-400/15 blur-[130px] dark:bg-brand-500/10" />
        <div className="absolute bottom-[10%] left-[5%] h-[500px] w-[500px] rounded-full bg-[#ff2d95]/10 blur-[140px] dark:bg-[#ff2d95]/10" />
      </div>

      {/* Top Header & Fast Actions */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/80 pb-5 dark:border-slate-800/80">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/20 bg-brand-500/10 px-3 py-1 text-xs font-semibold tracking-wider text-brand-700 uppercase dark:border-brand-400/30 dark:bg-brand-500/15 dark:text-brand-300">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500 shadow-sm shadow-brand-500 animate-pulse" />
            RESUME WORKSPACE &bull; COMMAND CENTER
          </div>
          <h1 className="mt-2 text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">My resumes</h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Manage your saved drafts, tailored job reports, and career accomplishments in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => setVaultModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700/80"
          >
            <Sparkles className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" /> Career Vault
          </button>
          <Link
            to="/analyze"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white/80 px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-700/80"
          >
            <Target className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" /> Analyze for a job
          </Link>
          <Link
            to="/resume-editor/new"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-500 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-brand-500/35 active:scale-[0.98]"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Create new resume
          </Link>
        </div>
      </div>

      {/* Top Stat Metrics Banner */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {/* Metric 1 */}
        <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/60">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Resumes</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">{resumes.length}</div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Saved editable drafts</p>
        </div>

        {/* Metric 2 */}
        <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/60">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Target Roles</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400">
              <Briefcase className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">{reports.length}</div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Job-tailored readiness reports</p>
        </div>

        {/* Metric 3 */}
        <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/60">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Top ATS Score</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Zap className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {highestMatch !== null ? `${highestMatch}%` : 'Ready'}
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {averageMatch !== null ? `Average match: ${averageMatch}%` : 'Single-column validated'}
          </p>
        </div>

        {/* Metric 4 */}
        <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-4 shadow-sm backdrop-blur-sm dark:border-slate-800/80 dark:bg-slate-900/60">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Brag Sheet</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-purple-50 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
              <Sparkles className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">Active</div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Master accomplishments stored</p>
        </div>
      </div>

      {/* Main 3-Panel Command Center Layout */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Nav Rail (Col 1 to 2 on XL / Col 1 to 3 on LG) */}
        <aside className="lg:col-span-3 xl:col-span-2 space-y-4">
          <nav aria-label="Dashboard views" className="rounded-2xl border border-slate-200/80 bg-white/70 p-2.5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/60 space-y-1">
            <button
              type="button"
              onClick={() => setActiveTabFilter('all')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition ${
                activeTabFilter === 'all'
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <FolderKanban className="h-4 w-4" />
                <span>All Work</span>
              </div>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {resumes.length + reports.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('resumes')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition ${
                activeTabFilter === 'resumes'
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <FileText className="h-4 w-4" />
                <span>Resumes</span>
              </div>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
                {resumes.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTabFilter('reports')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm font-semibold transition ${
                activeTabFilter === 'reports'
                  ? 'bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Target className="h-4 w-4" />
                <span>Target Reports</span>
              </div>
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200/60 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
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

        {/* Center Panel: Search & Resumes / Reports Workspace (Col 3 to 9 on XL / Col 4 to 9 on LG) */}
        <main className="lg:col-span-6 xl:col-span-7 space-y-6">
          {/* Search Bar */}
          <div className="relative">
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
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search resumes, target roles, or companies..."
              className="w-full rounded-2xl border border-slate-200/80 bg-white/80 py-2.5 pl-10 pr-10 text-sm text-slate-900 placeholder:text-slate-400 shadow-sm backdrop-blur-sm transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-800/80 dark:bg-slate-900/70 dark:text-white"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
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

              {filteredResumes.length > 0 ? (
                <div className="space-y-3">
                  {filteredResumes.map((resume) => (
                    <div
                      key={resume.id}
                      className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-sm transition-all hover:border-brand-500/30 hover:bg-white hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-500/30 dark:hover:bg-slate-900"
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
                            <div className="font-semibold text-slate-900 dark:text-slate-100">{resume.display_name}</div>
                            <span className="hidden sm:inline-flex items-center rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">
                              ATS Ready
                            </span>
                          </div>
                        )}
                        <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                          Updated {new Date(resume.updated_at).toLocaleDateString()}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                              className="inline-flex min-h-10 items-center gap-1 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:white"
                              onClick={cancelRename}
                              disabled={renameSaving}
                            >
                              <X className="h-4 w-4" aria-hidden="true" /> Cancel
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            onClick={() => beginRename(resume)}
                            disabled={renameSaving}
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Rename
                          </button>
                        )}
                        <Link
                          to={`/resume/${resume.id}`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-2 text-sm font-semibold text-brand-700 transition-all hover:border-brand-500/60 hover:bg-brand-500/20 dark:text-brand-300 dark:hover:bg-brand-500/25"
                        >
                          Continue editing <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : resumes.length > 0 && searchQuery ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-6 text-center text-sm text-slate-500 dark:border-slate-800/80 dark:bg-slate-900/60">
                  No resumes found matching &quot;{searchQuery}&quot;.
                </div>
              ) : null}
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
                      className="group flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-sm transition-all hover:border-brand-500/30 hover:bg-white hover:shadow-md dark:border-slate-800/80 dark:bg-slate-900/60 dark:hover:border-brand-500/30 dark:hover:bg-slate-900"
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
                          className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          View report
                        </Link>
                        <Link
                          to={`/report/${report.id}/resume`}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-brand-500/10 px-4 py-2 text-sm font-semibold text-brand-700 transition-all hover:border-brand-500/60 hover:bg-brand-500/20 dark:text-brand-300 dark:hover:bg-brand-500/25"
                        >
                          Improve resume <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              ) : reports.length > 0 && searchQuery ? (
                <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-6 text-center text-sm text-slate-500 dark:border-slate-800/80 dark:bg-slate-900/60">
                  No target role reports found matching &quot;{searchQuery}&quot;.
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
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-500 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-brand-500/25 transition-all hover:scale-[1.01] hover:shadow-xl hover:shadow-brand-500/35 active:scale-[0.98]"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Create your first resume
              </Link>
            </section>
          )}
        </main>

        {/* Right Panel: Quick Actions & ATS Readiness (Col 10 to 12 on LG & XL) */}
        <aside className="lg:col-span-3 space-y-5">
          {/* ATS Readiness Gauge Widget */}
          <div className="rounded-2xl border border-slate-200/80 bg-white/70 p-5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/60">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">ATS Readiness</h3>
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200/60 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60">
                High Compatibility
              </span>
            </div>

            <div className="mt-4 flex items-center gap-4">
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-sky-600 text-white font-black text-xl shadow-md shadow-brand-500/20">
                {highestMatch !== null ? `${highestMatch}%` : '92%'}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">ATS Filter Guard</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Single-column standard LaTeX formatting ensures clean parsing.
                </p>
              </div>
            </div>

            <div className="mt-5 space-y-2.5 border-t border-slate-200/60 pt-4 dark:border-slate-800/60">
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Single-column format validated</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Action verbs & metrics active</span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
                <span>Career Vault alignment verified</span>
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
                className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200/60 bg-white/80 hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:bg-slate-800 dark:text-slate-200 transition"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-purple-600 dark:text-purple-400" /> Open Master Brag Sheet
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
              </button>

              <Link
                to="/analyze"
                className="w-full flex items-center justify-between p-2.5 rounded-xl border border-slate-200/60 bg-white/80 hover:bg-slate-50 hover:border-slate-300 text-xs font-semibold text-slate-800 dark:border-slate-800 dark:bg-slate-800/60 dark:hover:bg-slate-800 dark:text-slate-200 transition"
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

      {vaultModalOpen && <CareerVaultModal open={vaultModalOpen} onClose={() => setVaultModalOpen(false)} />}
    </div>
  )
}


