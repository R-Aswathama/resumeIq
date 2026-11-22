import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Archive, ArrowRight, Check, FilePlus2, FileText, Lock, Mail, RefreshCw, ScanSearch, Send, Sparkles } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { getCareerVault, getManualResumes, getOwnedReports } from '../api/client'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import { extractVaultSnippets, parseVaultOutline } from '../components/ResumeEditor/vaultOutline'
import type { ManualResumeSummary, ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || report.candidate_name || 'Readiness report'
}

function formatShortDate(iso: string | null): string | null {
  if (!iso) return null
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return null
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function matchBadgeClasses(score: number | null | undefined): string {
  if (score == null) {
    return 'border-slate-200 bg-slate-50 text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
  }
  if (score >= 75) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300'
  }
  if (score >= 60) {
    return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300'
  }
  return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300'
}

type VaultToolId = 'builder' | 'analyzer' | 'cover' | 'outreach'

interface VaultToolShowcaseItem {
  id: VaultToolId
  tabLabel: string
  tabSub: string
  title: string
  tag: string
  summary: string
  ctaLabel: string
  loadingText: string
  to: string
  beforeLabel: string
  beforeText: string
  afterLabel: string
  afterText: string
  Icon: typeof FilePlus2
  prefetch?: () => void
}

function WorkspaceLoading() {
  return (
    <section role="status" aria-live="polite" aria-busy="true" className="mx-auto w-full max-w-6xl space-y-8">
      <span className="sr-only">Loading your workspace</span>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-pulse">
        <div className="space-y-2.5">
          <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-zinc-800" />
          <div className="h-4 w-80 max-w-full rounded bg-slate-100 dark:bg-zinc-800/70" />
        </div>
        <div className="flex gap-2.5">
          <div className="h-11 w-44 rounded-xl bg-slate-200 dark:bg-zinc-800" />
          <div className="h-11 w-32 rounded-xl bg-slate-100 dark:bg-zinc-800/70" />
        </div>
      </div>
      <div className="h-72 rounded-2xl border border-slate-200 bg-white p-6 animate-pulse dark:border-zinc-800 dark:bg-zinc-900" />
      <div className="grid gap-6 lg:grid-cols-2">
        {[0, 1].map((section) => (
          <div key={section} className="animate-pulse rounded-2xl border border-slate-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="h-5 w-36 rounded bg-slate-200 dark:bg-zinc-800" />
            <div className="mt-4 space-y-3">
              {[0, 1].map((item) => (
                <div key={item} className="h-14 rounded-xl bg-slate-100 dark:bg-zinc-800/60" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

const prefetchResumeEditor = () => {
  void import('./ResumeEditorPage').catch(() => {})
}
const prefetchResumeEditorNew = () => {
  void import('./ResumeEditorNewPage').catch(() => {})
}
const prefetchCoverLetter = () => {
  void import('./CoverLetterPage').catch(() => {})
}
const prefetchOutreach = () => {
  void import('./OutreachPage').catch(() => {})
}
const prefetchReport = () => {
  void import('./ReportPage').catch(() => {})
}

interface LiquidActionButtonProps {
  isNavigating: boolean
  defaultText: string
  loadingText: string
  theme: 'brand' | 'indigo' | 'violet' | 'rose' | 'emerald'
  variant?: 'primary' | 'secondary'
  className?: string
}

function LiquidActionButton({
  isNavigating,
  defaultText,
  loadingText,
  variant = 'primary',
  className = '',
}: LiquidActionButtonProps) {
  if (isNavigating) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-white bg-brand-600 dark:bg-brand-500 shadow-xs ${className}`}
      >
        <span className="h-2 w-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
        <span>{loadingText}</span>
      </div>
    )
  }

  const buttonSurface =
    variant === 'secondary'
      ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800'
      : 'bg-slate-900 hover:bg-brand-600 text-white dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200'

  return (
    <div
      className={`w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors duration-150 shadow-xs ${buttonSurface} ${className}`}
    >
      <span>{defaultText}</span>
      <ArrowRight className="h-4 w-4 opacity-75 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform duration-150 motion-reduce:transform-none" />
    </div>
  )
}

interface GuestToolCardConfig {
  id: 'builder' | 'analyzer' | 'cover-letter' | 'outreach'
  to: string
  title: string
  description: string
  buttonText: string
  loadingText: string
  buttonTheme: LiquidActionButtonProps['theme']
  primaryGuestAction: boolean
  requiresSignIn: boolean
  Icon: typeof FilePlus2
  accent: {
    iconBox: string
    hoverBorder: string
    ring: string
    titleHover: string
  }
  prefetch?: () => void
}

const GUEST_TOOL_CARDS: GuestToolCardConfig[] = [
  {
    id: 'builder',
    to: '/resume-editor/guest',
    title: 'Build a Resume',
    description: 'Start from scratch or upload a file. Format every section beside a live PDF preview.',
    buttonText: 'Start Building',
    loadingText: 'Opening Resume Builder...',
    buttonTheme: 'brand',
    primaryGuestAction: true,
    requiresSignIn: false,
    Icon: FilePlus2,
    prefetch: prefetchResumeEditor,
    accent: {
      iconBox: 'bg-sky-50 border-sky-200/70 text-brand-700 dark:bg-zinc-800 dark:border-zinc-700 dark:text-brand-400',
      hoverBorder: 'hover:border-slate-300 dark:hover:border-zinc-700',
      ring: 'ring-2 ring-brand-500/70',
      titleHover: 'group-hover:text-brand-700 dark:group-hover:text-zinc-200',
    },
  },
  {
    id: 'analyzer',
    to: '/analyze',
    title: 'Analyze Resume',
    description: 'Compare your resume against a job description to spot missing skills and ATS gaps.',
    buttonText: 'Start Analysis',
    loadingText: 'Opening Analyzer...',
    buttonTheme: 'indigo',
    primaryGuestAction: true,
    requiresSignIn: false,
    Icon: ScanSearch,
    accent: {
      iconBox: 'bg-slate-100 border-slate-200 text-slate-800 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-200',
      hoverBorder: 'hover:border-slate-300 dark:hover:border-zinc-700',
      ring: 'ring-2 ring-slate-500/70',
      titleHover: 'group-hover:text-brand-700 dark:group-hover:text-zinc-200',
    },
  },
  {
    id: 'cover-letter',
    to: '/cover-letter',
    title: 'Write Cover Letter',
    description: 'Generate a tailored cover letter grounded in your resume and the role in seconds.',
    buttonText: 'Start Cover Letter',
    loadingText: 'Opening Cover Letter...',
    buttonTheme: 'rose',
    primaryGuestAction: false,
    requiresSignIn: true,
    Icon: Mail,
    prefetch: prefetchCoverLetter,
    accent: {
      iconBox: 'bg-rose-50 border-rose-200/70 text-rose-700 dark:bg-zinc-800 dark:border-zinc-700 dark:text-rose-400',
      hoverBorder: 'hover:border-slate-300 dark:hover:border-zinc-700',
      ring: 'ring-2 ring-rose-500/70',
      titleHover: 'group-hover:text-rose-700 dark:group-hover:text-rose-300',
    },
  },
  {
    id: 'outreach',
    to: '/outreach',
    title: 'Recruiter Outreach',
    description: 'Draft short LinkedIn notes and cold emails tailored directly to hiring managers.',
    buttonText: 'Start Outreach',
    loadingText: 'Opening Outreach...',
    buttonTheme: 'emerald',
    primaryGuestAction: false,
    requiresSignIn: true,
    Icon: Send,
    prefetch: prefetchOutreach,
    accent: {
      iconBox: 'bg-emerald-50 border-emerald-200/70 text-emerald-700 dark:bg-zinc-800 dark:border-zinc-700 dark:text-emerald-400',
      hoverBorder: 'hover:border-slate-300 dark:hover:border-zinc-700',
      ring: 'ring-2 ring-emerald-500/70',
      titleHover: 'group-hover:text-emerald-700 dark:group-hover:text-emerald-300',
    },
  },
]

function StudioShowcaseFrame() {
  return (
    <div
      aria-hidden="true"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-100 via-sky-50/80 to-emerald-50/60 px-5 pt-6 sm:px-10 sm:pt-10 ring-1 ring-inset ring-slate-900/10 dark:from-zinc-900 dark:via-zinc-900 dark:to-zinc-900 dark:ring-white/10"
    >
      <div className="overflow-hidden rounded-t-2xl border border-b-0 border-slate-200/90 bg-white shadow-2xl shadow-slate-900/10 dark:border-zinc-800 dark:bg-zinc-950 dark:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900/90">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-zinc-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-zinc-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-zinc-700" />
            </span>
            <span className="ml-2 text-xs font-medium text-slate-600 dark:text-zinc-300">
              TryResumeIQ Studio · Senior Backend Engineer
            </span>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:ring-emerald-900">
            ATS fit 89%
          </span>
        </div>

        <div className="grid md:grid-cols-12">
          <div className="hidden sm:flex sm:col-span-4 lg:col-span-3 flex-col gap-1 border-r border-slate-100 bg-slate-50/40 p-3 text-left text-xs dark:border-zinc-800 dark:bg-zinc-900/50">
            <span className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">Sections</span>
            {['Contact', 'Summary', 'Experience', 'Projects', 'Skills', 'Education'].map((section) => (
              <span
                key={section}
                className={`rounded-lg px-2.5 py-1.5 ${
                  section === 'Experience'
                    ? 'bg-white font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-zinc-800 dark:text-white dark:ring-zinc-700'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {section}
              </span>
            ))}
          </div>

          <div className="sm:col-span-8 md:col-span-5 p-4 sm:p-5 text-left">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-zinc-800">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">Evidence-based suggestion</div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Experience · Bullet #1</div>
              </div>
              <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-white dark:text-zinc-950">
                Apply edit
              </span>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-slate-500 dark:bg-zinc-900 dark:text-zinc-400">
                <span className="mt-0.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">Before</span>
                <span className="leading-relaxed">Worked on backend APIs and improved database queries for dashboard.</span>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50/60 p-3 text-slate-900 ring-1 ring-emerald-200/70 dark:bg-emerald-950/20 dark:text-zinc-100 dark:ring-emerald-900/50">
                <span className="mt-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">After</span>
                <span className="leading-relaxed font-medium">Redesigned PostgreSQL indexing and Go API caching, cutting p95 dashboard latency from 620ms to 140ms.</span>
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 text-xs dark:divide-zinc-800 dark:border-zinc-800">
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-700 dark:text-zinc-300">PostgreSQL performance tuning</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">Verified</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-700 dark:text-zinc-300">Distributed job queues</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">Matched</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-700 dark:text-zinc-300">Kubernetes operators</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400">1 gap flagged</span>
              </div>
            </div>
          </div>

          <div className="hidden md:block md:col-span-4 border-l border-slate-100 bg-slate-50/70 p-5 text-left dark:border-zinc-800 dark:bg-zinc-900/40">
            <div className="rounded-lg border border-slate-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
              <div className="border-b border-slate-200 pb-2 dark:border-zinc-800">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-white">Alex Rivera</div>
                <div className="mt-0.5 text-[10px] text-slate-500 dark:text-zinc-400">alex@example.com · github.com/arivera</div>
              </div>
              <div className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Experience</div>
              <div className="mt-1 text-[11px] font-semibold text-slate-900 dark:text-white">Senior Backend Engineer</div>
              <ul className="mt-1 space-y-1 text-[10px] leading-snug text-slate-600 dark:text-zinc-400">
                <li>• Redesigned PostgreSQL indexing and Go API caching, cutting p95 latency 77%.</li>
                <li>• Scaled idempotent queue workers to 40k daily RPS with 99.98% SLA.</li>
              </ul>
              <div className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Skills</div>
              <div className="mt-1 text-[10px] text-slate-600 dark:text-zinc-400">Go, Python, PostgreSQL, Redis, Docker</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function HomePage() {
  const { user, status } = useAuth()
  const navigate = useNavigate()
  const tabIdPrefix = useId()
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [totalResumesCount, setTotalResumesCount] = useState(0)
  const [totalReportsCount, setTotalReportsCount] = useState(0)
  const [vaultContent, setVaultContent] = useState('')
  const [vaultUpdatedAt, setVaultUpdatedAt] = useState<string | null>(null)
  const [vaultModalOpen, setVaultModalOpen] = useState(false)
  const [vaultModalAction, setVaultModalAction] = useState<'metrics' | null>(null)
  const [selectedToolId, setSelectedToolId] = useState<VaultToolId>('builder')
  const [loading, setLoading] = useState(true)
  const [workspaceError, setWorkspaceError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [navigatingPath, setNavigatingPath] = useState<string | null>(null)
  const tabRefs = useRef<Partial<Record<VaultToolId, HTMLButtonElement | null>>>({})
  const panelRefs = useRef<Partial<Record<VaultToolId, HTMLDivElement | null>>>({})

  useEffect(() => {
    if (!navigatingPath) return
    const timer = setTimeout(() => {
      setNavigatingPath(null)
    }, 10000)
    return () => clearTimeout(timer)
  }, [navigatingPath])

  const handleNavigate = (e: React.MouseEvent, path: string) => {
    if (navigatingPath) {
      e.preventDefault()
      return
    }
    setNavigatingPath(path)
  }

  const firstName = user?.display_name?.trim().split(/\s+/)[0]
  const resumeEditorAvailable = status?.resume_editor_available !== false
  const coverLetterAvailable = Boolean(status?.cover_letter_available)

  const vaultTools = useMemo<VaultToolShowcaseItem[]>(() => {
    const items: VaultToolShowcaseItem[] = []
    if (resumeEditorAvailable) {
      items.push({
        id: 'builder',
        tabLabel: 'Resume Builder',
        tabSub: 'Edit & PDF',
        title: 'AI Resume Builder & Live LaTeX Editor',
        tag: 'Zero invented numbers · Instant Undo · 1-page PDF',
        summary: 'Click any bullet while editing to sharpen wording with real numbers from your Career Vault, insert saved wins in 1 click, or draft a tailored summary.',
        ctaLabel: 'Open Resume Builder',
        loadingText: 'Opening Resume Builder...',
        to: '/resume-editor/new',
        beforeLabel: 'Example: Draft bullet (vague)',
        beforeText: 'Improved backend API caching for internal dashboard services.',
        afterLabel: 'Example: Upgraded using Career Vault',
        afterText: 'Built Redis caching layer cutting p99 API latency by 45% across 2M daily queries.',
        Icon: FilePlus2,
        prefetch: prefetchResumeEditorNew,
      })
    }
    items.push({
      id: 'analyzer',
      tabLabel: 'Job Analyzer',
      tabSub: 'ATS & gaps',
      title: 'Job-Fit & ATS Analyzer',
      tag: 'Blocker triage · Source citations · LLM-checked',
      summary: 'Compare your resume against any job description. When a required skill is missing from your resume but exists in your Career Vault, the report surfaces it as a 1-click fix.',
      ctaLabel: 'Analyze against a job',
      loadingText: 'Opening Analyzer...',
      to: '/analyze',
      beforeLabel: 'Example: JD skill missing on resume',
      beforeText: 'Required: Production Redis caching and distributed Kubernetes deployments.',
      afterLabel: 'Example: Matched from Career Vault',
      afterText: 'Found Redis (45% latency cut) & Kubernetes ($110k savings) in your Vault notes. Add in 1 click.',
      Icon: ScanSearch,
    })
    if (coverLetterAvailable) {
      items.push({
        id: 'cover',
        tabLabel: 'Cover Letter',
        tabSub: 'Tailored draft',
        title: 'Tailored Cover Letter Studio',
        tag: 'Tone & length control · PDF & Word export',
        summary: 'Generates a grounded cover letter by pairing your resume with specific quantified stories stored in your Career Vault that match the employer’s goals.',
        ctaLabel: 'Write a cover letter',
        loadingText: 'Opening Cover Letter...',
        to: '/cover-letter',
        beforeLabel: 'Example: Without Career Vault',
        beforeText: 'Generic overview repeating the same short bullets already on your resume.',
        afterLabel: 'Example: Grounded in Career Vault',
        afterText: 'Highlights your 2M-query Redis rollout and $110k cloud savings tailored directly to the hiring team.',
        Icon: Mail,
        prefetch: prefetchCoverLetter,
      })
    }
    items.push({
      id: 'outreach',
      tabLabel: 'Outreach Kit',
      tabSub: 'LinkedIn & email',
      title: 'Recruiter & Hiring Manager Outreach',
      tag: 'Strict 300-char LinkedIn limit · Ready to send',
      summary: 'Creates crisp LinkedIn connection notes (under 300 chars), InMails, and cold emails anchored in your strongest Career Vault proof points for that role.',
      ctaLabel: 'Draft outreach kit',
      loadingText: 'Opening Outreach...',
      to: '/outreach',
      beforeLabel: 'Example: Cold note (generic)',
      beforeText: 'Hi, I saw the Backend Engineer opening and would love to connect.',
      afterLabel: 'Example: LinkedIn note using Career Vault',
      afterText: 'Hi Sarah, saw your Backend role. Recently cut p99 latency 45% across 2M daily Redis queries. Would love to connect and share how I can help.',
      Icon: Send,
      prefetch: prefetchOutreach,
    })
    return items
  }, [coverLetterAvailable, resumeEditorAvailable])

  const activeToolId: VaultToolId = vaultTools.some((tool) => tool.id === selectedToolId)
    ? selectedToolId
    : vaultTools[0]?.id ?? 'analyzer'

  useEffect(() => {
    if (!user) {
      setResumes([])
      setReports([])
      setTotalResumesCount(0)
      setTotalReportsCount(0)
      setVaultContent('')
      setVaultUpdatedAt(null)
      setWorkspaceError(null)
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    setWorkspaceError(null)
    Promise.all([
      getManualResumes(),
      getOwnedReports(),
      Promise.resolve(typeof getCareerVault === 'function' ? getCareerVault() : null).catch(() => null),
    ])
      .then(([resumesData, reportsData, vaultData]) => {
        if (!active) return
        setTotalResumesCount(resumesData.length)
        setTotalReportsCount(reportsData.length)
        setResumes(resumesData.slice(0, 3))
        setReports(reportsData.slice(0, 3))
        if (vaultData) {
          setVaultContent(vaultData.raw_content || '')
          setVaultUpdatedAt(vaultData.updated_at ?? null)
        } else {
          setVaultContent('')
          setVaultUpdatedAt(null)
        }
      })
      .catch((caught: Error) => {
        if (!active) return
        setWorkspaceError(caught.message || 'Could not load your workspace.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [reloadToken, user])

  useEffect(() => {
    if (!user) return
    const handleVaultEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ raw_content?: string; updated_at?: string | null }>).detail
      if (!detail || typeof detail.raw_content !== 'string') return
      setVaultContent(detail.raw_content)
      if (detail.updated_at !== undefined) {
        setVaultUpdatedAt(detail.updated_at)
      }
    }
    window.addEventListener('tryresumeiq:vault-updated', handleVaultEvent)
    return () => window.removeEventListener('tryresumeiq:vault-updated', handleVaultEvent)
  }, [user])

  useEffect(() => {
    if (!user || loading || workspaceError) return
    const cleanups: Array<() => void> = []
    for (const tool of vaultTools) {
      const panel = panelRefs.current[tool.id]
      if (!panel) continue
      if (tool.id === activeToolId) {
        panel.removeAttribute('hidden')
      } else {
        panel.setAttribute('hidden', 'until-found')
      }
      const onBeforeMatch = () => {
        setSelectedToolId(tool.id)
      }
      panel.addEventListener('beforematch', onBeforeMatch)
      cleanups.push(() => panel.removeEventListener('beforematch', onBeforeMatch))
    }
    return () => {
      cleanups.forEach((fn) => fn())
    }
  }, [activeToolId, loading, user, vaultTools, workspaceError])

  const vaultStats = useMemo(() => {
    const trimmed = vaultContent.trim()
    const wordCount = trimmed ? trimmed.split(/\s+/).length : 0
    const hasContent = wordCount > 0
    const outline = hasContent ? parseVaultOutline(vaultContent) : []
    const snippets = hasContent ? extractVaultSnippets(vaultContent) : []
    const quantifiedSnippets = snippets.filter((s) => s.hasMetric).length
    const weakBulletCount = snippets.filter(
      (s) => !s.hasMetric && !/\[(?:Project Name|Role|Year|System Name|X|Y|Z|A|B|C|D|N)\b/i.test(s.text),
    ).length

    const bySection = new Map<string, { total: number; metrics: number }>()
    for (const snippet of snippets) {
      const key = snippet.sectionTitle.trim().toLowerCase()
      const current = bySection.get(key) ?? { total: 0, metrics: 0 }
      current.total += 1
      if (snippet.hasMetric) current.metrics += 1
      bySection.set(key, current)
    }

    const previewSections = outline.slice(0, 3).map((section) => {
      const label = section.cleanTitle || section.title
      const stats = bySection.get(label.trim().toLowerCase()) ?? { total: 0, metrics: 0 }
      return {
        id: section.id,
        title: label,
        metricCount: stats.metrics,
        snippetCount: stats.total,
      }
    })

    return {
      wordCount,
      hasContent,
      totalSections: outline.length,
      previewSections,
      extraSectionsCount: Math.max(0, outline.length - previewSections.length),
      snippetCount: snippets.length,
      quantifiedSnippets,
      weakBulletCount,
    }
  }, [vaultContent])

  const openVaultModal = (action: 'metrics' | null = null) => {
    setVaultModalAction(action)
    setVaultModalOpen(true)
  }

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    const count = vaultTools.length
    if (count === 0) return
    let nextIndex: number | null = null
    if (e.key === 'ArrowRight') nextIndex = (currentIndex + 1) % count
    else if (e.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + count) % count
    else if (e.key === 'Home') nextIndex = 0
    else if (e.key === 'End') nextIndex = count - 1

    if (nextIndex === null) return
    e.preventDefault()
    const nextTool = vaultTools[nextIndex]
    setSelectedToolId(nextTool.id)
    const nextBtn = tabRefs.current[nextTool.id]
    nextBtn?.focus()
    if (nextBtn && typeof nextBtn.scrollIntoView === 'function') {
      nextBtn.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }

  const step1Done = vaultStats.hasContent
  const step2Done = totalReportsCount > 0
  const step3Done = totalResumesCount > 0 && totalReportsCount > 0
  const completedSteps = [step1Done, step2Done, step3Done].filter(Boolean).length
  const activeStepNumber = !step1Done ? 1 : !step2Done ? 2 : !step3Done ? 3 : 0
  const formattedVaultDate = formatShortDate(vaultUpdatedAt)

  return (
    <div className="grid gap-12">
      {!user && (
        <div className="relative py-4 sm:py-8">
          <div className="mx-auto w-full max-w-7xl px-1 sm:px-2">
            <section className="text-center">
              <div className="mx-auto max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-zinc-400">
                  Privacy-first · Free guest PDF · No sign-up required
                </p>
                <h1 className="mt-4 text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.06]">
                  Get past the ATS.<br className="hidden sm:block" /> Land the interview.
                </h1>
                <p className="mt-5 mx-auto max-w-2xl text-base sm:text-lg leading-relaxed text-slate-600 dark:text-zinc-400">
                  Edit your resume beside a live LaTeX PDF preview, or compare your current resume against any job description before applying.
                </p>
                <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('/resume-editor/guest')}
                    onMouseEnter={prefetchResumeEditor}
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-brand-600 active:scale-[0.99] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    <span>Build a resume</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/analyze')}
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 shadow-xs transition-colors duration-150 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.99] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <span>Analyze against a job</span>
                  </button>
                </div>
              </div>

              <div className="mx-auto mt-10 max-w-6xl">
                <StudioShowcaseFrame />
              </div>
            </section>

            <section aria-label="Application tools" className="mt-12 sm:mt-14 pt-10 border-t border-slate-200/80 dark:border-zinc-800 text-left">
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {GUEST_TOOL_CARDS.map((card) => {
                  const { id, to, title, description, buttonText, loadingText, buttonTheme, primaryGuestAction, requiresSignIn, Icon, accent, prefetch } = card
                  const active = navigatingPath === to
                  return (
                    <Link
                      key={id}
                      to={to}
                      aria-busy={active}
                      onClick={(e) => handleNavigate(e, to)}
                      onMouseEnter={prefetch}
                      onFocus={prefetch}
                      className={`group flex h-full flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs transition-[transform,border-color,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99] motion-reduce:transform-none dark:border-zinc-800 dark:bg-zinc-900 ${accent.hoverBorder} ${
                        navigatingPath ? 'pointer-events-none' : ''
                      } ${active ? accent.ring : ''}`}
                    >
                      <div>
                        <div className="mb-4 flex items-center justify-between gap-3">
                          <div className={`flex h-11 w-11 items-center justify-center rounded-xl border ${accent.iconBox}`}>
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </div>
                          {requiresSignIn && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                              <Lock className="h-3 w-3" aria-hidden="true" /> Sign in
                            </span>
                          )}
                        </div>
                        <h2 className={`text-lg font-bold tracking-tight text-slate-900 transition-colors dark:text-white ${accent.titleHover}`}>
                          {title}
                        </h2>
                        <p className="mt-2 mb-6 text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                          {description}
                        </p>
                      </div>
                      <LiquidActionButton
                        isNavigating={active}
                        defaultText={buttonText}
                        loadingText={loadingText}
                        theme={buttonTheme}
                        variant={primaryGuestAction ? 'primary' : 'secondary'}
                      />
                    </Link>
                  )
                })}
              </div>
            </section>
          </div>
        </div>
      )}

      {user && (
        <>
          {loading && <WorkspaceLoading />}

          {!loading && workspaceError && (
            <section
              className="mx-auto w-full max-w-6xl rounded-2xl border border-rose-200 bg-rose-50 px-5 py-5 dark:border-rose-900/60 dark:bg-rose-950/30"
              role="alert"
            >
              <h2 className="font-semibold text-rose-900 dark:text-rose-200">Could not load your workspace</h2>
              <p className="mt-1 text-sm text-rose-800 dark:text-rose-300">{workspaceError}</p>
              <button
                type="button"
                onClick={() => setReloadToken((value) => value + 1)}
                className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-800 hover:text-rose-900 dark:text-rose-200 dark:hover:text-white"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
              </button>
            </section>
          )}

          {!loading && !workspaceError && (
            <div className="mx-auto w-full max-w-6xl space-y-8">
              {/* Zone 1: Calm Workspace Header + Clear Action Hierarchy */}
              <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                    {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
                  </h1>
                  <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-zinc-400">
                    Store your real projects and numbers in Career Vault once. Every AI tool pulls directly from your Vault so nothing is guessed or fabricated.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Link
                      to="/analyze"
                      aria-busy={navigatingPath === 'header:/analyze'}
                      onClick={(e) => handleNavigate(e, 'header:/analyze')}
                      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-brand-700 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950 ${
                        navigatingPath ? 'pointer-events-none opacity-80' : ''
                      }`}
                    >
                      {navigatingPath === 'header:/analyze' ? (
                        <>
                          <span className="h-2 w-2 rounded-full bg-white animate-pulse" aria-hidden="true" />
                          <span>Opening Analyzer...</span>
                        </>
                      ) : (
                        <>
                          <span>Analyze against a job</span>
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </Link>
                    {resumeEditorAvailable && (
                      <Link
                        to="/resume-editor/new"
                        aria-busy={navigatingPath === 'header:/resume-editor/new'}
                        onClick={(e) => handleNavigate(e, 'header:/resume-editor/new')}
                        onMouseEnter={prefetchResumeEditorNew}
                        onFocus={prefetchResumeEditorNew}
                        className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-xs transition-colors hover:border-slate-400 hover:bg-slate-50 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-800 dark:focus-visible:ring-offset-zinc-950 ${
                          navigatingPath ? 'pointer-events-none opacity-80' : ''
                        }`}
                      >
                        <span>{navigatingPath === 'header:/resume-editor/new' ? 'Opening Builder...' : 'Build a resume'}</span>
                      </Link>
                    )}
                </div>
              </section>

              {/* Zone 2: Centerpiece — Career Vault Hub + Interactive 4-Tool Connection Explorer */}
              <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                <div className="grid lg:grid-cols-12">
                  {/* Left Column (5 cols): Live Career Vault Core */}
                  <div className="flex flex-col justify-between gap-5 border-b border-slate-200 p-6 dark:border-zinc-800 lg:col-span-5 lg:border-b-0 lg:border-r">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-brand-200/80 bg-brand-50 text-brand-700 dark:border-brand-800/70 dark:bg-brand-950/50 dark:text-brand-300">
                            <Archive className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div>
                            <h2 className="text-base font-bold text-slate-900 dark:text-white">Career Vault</h2>
                            <p className="text-xs text-slate-500 dark:text-zinc-400">Your AI memory &amp; source of truth</p>
                          </div>
                        </div>
                        {vaultStats.hasContent ? (
                          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 tabular-nums dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                            {vaultStats.wordCount.toLocaleString()} {vaultStats.wordCount === 1 ? 'word' : 'words'} saved
                          </span>
                        ) : (
                          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                            Empty
                          </span>
                        )}
                      </div>

                      {vaultStats.hasContent ? (
                        <div className="space-y-3">
                          <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                            Active across all AI tools. Your saved milestones and metrics are cross-checked whenever you analyze a job, rewrite bullets, or draft outreach.
                          </p>
                          <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/70">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                Saved in your Vault
                              </span>
                              {formattedVaultDate && (
                                <span className="text-slate-500 dark:text-zinc-400">
                                  Updated {formattedVaultDate}
                                </span>
                              )}
                            </div>
                            {vaultStats.previewSections.length > 0 ? (
                              <ul role="list" className="mt-2.5 space-y-1.5 text-xs">
                                {vaultStats.previewSections.map((section) => (
                                  <li key={section.id} className="flex items-center justify-between gap-2">
                                    <span className="truncate text-slate-800 dark:text-zinc-200">
                                      {section.title}
                                    </span>
                                    {section.metricCount > 0 ? (
                                      <span className="shrink-0 font-mono text-emerald-700 dark:text-emerald-400">
                                        {section.metricCount} {section.metricCount === 1 ? 'metric' : 'metrics'}
                                      </span>
                                    ) : section.snippetCount > 0 ? (
                                      <span className="shrink-0 font-mono text-amber-700 dark:text-amber-400">
                                        Needs metrics
                                      </span>
                                    ) : (
                                      <span className="shrink-0 font-mono text-slate-500 dark:text-zinc-400">
                                        Saved note
                                      </span>
                                    )}
                                  </li>
                                ))}
                                {vaultStats.extraSectionsCount > 0 && (
                                  <li className="pt-1 text-slate-500 dark:text-zinc-400">
                                    +{vaultStats.extraSectionsCount} more {vaultStats.extraSectionsCount === 1 ? 'section' : 'sections'}
                                  </li>
                                )}
                              </ul>
                            ) : (
                              <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
                                <span className="text-slate-800 dark:text-zinc-200">
                                  {vaultStats.snippetCount > 0
                                    ? `${vaultStats.snippetCount} saved ${vaultStats.snippetCount === 1 ? 'note' : 'notes'}`
                                    : 'Saved career notes'}
                                </span>
                                {vaultStats.quantifiedSnippets > 0 ? (
                                  <span className="shrink-0 font-mono text-emerald-700 dark:text-emerald-400">
                                    {vaultStats.quantifiedSnippets} with metrics
                                  </span>
                                ) : (
                                  <span className="shrink-0 font-mono text-amber-700 dark:text-amber-400">
                                    Needs metrics
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/25">
                            <p className="text-xs font-semibold text-slate-900 dark:text-amber-100">
                              Start here for sharper AI results
                            </p>
                            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                              Paste rough project notes, old resumes, or performance wins. Because TryResumeIQ never invents fake numbers, filling your Vault unlocks real metric upgrades across every tool.
                            </p>
                          </div>
                          <ol role="list" className="space-y-1.5 text-xs text-slate-600 dark:text-zinc-400">
                            <li>1. Import an existing PDF or DOCX resume in 1 click</li>
                            <li>2. Answer quick metric prompts to turn plain lines into XYZ bullets</li>
                            <li>3. Reuse the same real facts for every job application</li>
                          </ol>
                        </div>
                      )}
                    </div>

                    {/* Vault Actions */}
                    <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-4 dark:border-zinc-800">
                      {vaultStats.hasContent ? (
                        <>
                          <button
                            type="button"
                            onClick={() => openVaultModal(null)}
                            className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                          >
                            Edit Career Vault
                          </button>
                          {vaultStats.weakBulletCount > 0 && (
                            <button
                              type="button"
                              onClick={() => openVaultModal('metrics')}
                              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
                            >
                              <Sparkles className="h-3.5 w-3.5 text-amber-500" aria-hidden="true" />
                              Add missing metrics ({vaultStats.weakBulletCount})
                            </button>
                          )}
                          {resumeEditorAvailable && (
                            <Link
                              to="/resume-editor/new"
                              onMouseEnter={prefetchResumeEditorNew}
                              onFocus={prefetchResumeEditorNew}
                              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
                            >
                              Generate resume from Vault
                            </Link>
                          )}
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => openVaultModal(null)}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                          >
                            <span>Populate Career Vault</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openVaultModal(null)}
                            className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
                          >
                            Import PDF / DOCX
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Right Column (7 cols): Interactive "How Career Vault powers your tools" */}
                  <div className="flex flex-col justify-between gap-4 p-6 lg:col-span-7">
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          How Career Vault powers your tools
                        </h3>
                        <span className="text-xs text-slate-500 dark:text-zinc-400">
                          Select a tool to see the workflow
                        </span>
                      </div>

                      {/* Single-row scrollable accessible tablist */}
                      <div
                        role="tablist"
                        aria-label="How Career Vault powers your tools"
                        className="vault-hub-tablist flex gap-2 overflow-x-auto no-scrollbar pb-1"
                      >
                        {vaultTools.map((tool, index) => {
                          const isSelected = tool.id === activeToolId
                          const tabId = `${tabIdPrefix}-tab-${tool.id}`
                          const ToolIcon = tool.Icon
                          return (
                            <button
                              key={tool.id}
                              ref={(el) => { tabRefs.current[tool.id] = el }}
                              type="button"
                              role="tab"
                              id={tabId}
                              aria-selected={isSelected}
                              tabIndex={isSelected ? 0 : -1}
                              onClick={() => {
                                setSelectedToolId(tool.id)
                                const btn = tabRefs.current[tool.id]
                                if (btn && typeof btn.scrollIntoView === 'function') {
                                  btn.scrollIntoView({ block: 'nearest', inline: 'nearest' })
                                }
                              }}
                              onKeyDown={(e) => handleTabKeyDown(e, index)}
                              onMouseEnter={tool.prefetch}
                              onFocus={tool.prefetch}
                              className={`vault-hub-tab min-h-12 shrink-0 min-w-[8.25rem] sm:min-w-0 sm:flex-1 rounded-xl border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                                isSelected
                                  ? 'border-brand-500/80 bg-brand-50/70 text-slate-900 dark:border-brand-500/70 dark:bg-brand-950/35 dark:text-white'
                                  : 'border-slate-200 bg-slate-50/50 text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/60'
                              }`}
                            >
                              <div className="flex items-center gap-1.5 text-xs font-semibold">
                                <ToolIcon className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                                <span className="truncate">{tool.tabLabel}</span>
                              </div>
                              <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-zinc-400">
                                {tool.tabSub}
                              </div>
                            </button>
                          )
                        })}
                      </div>

                      {/* Tab panels sharing a single grid cell; styling lives on inner wrapper */}
                      <div className="grid">
                        {vaultTools.map((tool) => {
                          const isSelected = tool.id === activeToolId
                          const tabId = `${tabIdPrefix}-tab-${tool.id}`
                          const toolNavKey = `tool:${tool.id}`
                          const isNavigatingThisTool = navigatingPath === toolNavKey
                          return (
                            <div
                              key={tool.id}
                              ref={(el) => { panelRefs.current[tool.id] = el }}
                              role="tabpanel"
                              aria-labelledby={tabId}
                              hidden={!isSelected}
                              className="col-start-1 row-start-1"
                            >
                              <div className="space-y-4">
                                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-4 sm:p-5 space-y-3.5 dark:border-zinc-800 dark:bg-zinc-950/70">
                                  <div>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                        {tool.title}
                                      </h4>
                                      <span className="text-xs font-medium text-brand-700 dark:text-brand-400">
                                        {tool.tag}
                                      </span>
                                    </div>
                                    <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                                      {tool.summary}
                                    </p>
                                  </div>

                                  <div className="grid gap-3 pt-1 sm:grid-cols-2">
                                    <div className="rounded-lg border border-slate-200/90 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
                                      <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                                        {tool.beforeLabel}
                                      </div>
                                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                                        {tool.beforeText}
                                      </p>
                                    </div>
                                    <div className="rounded-lg border border-emerald-200/90 bg-emerald-50/60 p-3 dark:border-emerald-900/60 dark:bg-emerald-950/25">
                                      <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                                        {tool.afterLabel}
                                      </div>
                                      <p className="mt-1 text-xs font-medium leading-relaxed text-slate-900 dark:text-zinc-100">
                                        {tool.afterText}
                                      </p>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3 dark:border-zinc-800">
                                  <span className="text-xs text-slate-500 dark:text-zinc-400">
                                    Vault notes stay private to your account and are never shared in public links.
                                  </span>
                                  <Link
                                    to={tool.to}
                                    aria-busy={isNavigatingThisTool}
                                    onClick={(e) => handleNavigate(e, toolNavKey)}
                                    onMouseEnter={tool.prefetch}
                                    onFocus={tool.prefetch}
                                    className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${
                                      navigatingPath ? 'pointer-events-none opacity-80' : ''
                                    }`}
                                  >
                                    {isNavigatingThisTool ? (
                                      <>
                                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" aria-hidden="true" />
                                        <span>{tool.loadingText}</span>
                                      </>
                                    ) : (
                                      <>
                                        <span>{tool.ctaLabel}</span>
                                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                      </>
                                    )}
                                  </Link>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Zone 3: Live 3-Step Recommended Playbook (Driven by Real Account State) */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Recommended workflow for best results
                  </h2>
                  <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                    {completedSteps === 0 ? 'Start with Step 1' : `${completedSteps} of 3 steps active`}
                  </span>
                </div>
                <ol role="list" className="grid gap-3 md:grid-cols-3">
                  {/* Step 1 */}
                  <li
                    className={`flex items-start gap-3 rounded-xl border bg-white p-4 dark:bg-zinc-900 ${
                      activeStepNumber === 1
                        ? 'border-brand-400/80 dark:border-brand-500/60'
                        : 'border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                        step1Done
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : activeStepNumber === 1
                            ? 'bg-brand-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {step1Done ? <Check className="h-3.5 w-3.5" /> : '1'}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        1. Load your Career Vault
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                        {step1Done
                          ? `${vaultStats.wordCount.toLocaleString()} ${vaultStats.wordCount === 1 ? 'word' : 'words'} saved. Add missing metrics anytime to strengthen future AI rewrites.`
                          : 'Paste rough project notes or import an old resume once so AI can reuse real numbers.'}
                      </p>
                    </div>
                  </li>

                  {/* Step 2 */}
                  <li
                    className={`flex items-start gap-3 rounded-xl border bg-white p-4 dark:bg-zinc-900 ${
                      activeStepNumber === 2
                        ? 'border-brand-400/80 dark:border-brand-500/60'
                        : 'border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                        step2Done
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : activeStepNumber === 2
                            ? 'bg-brand-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {step2Done ? <Check className="h-3.5 w-3.5" /> : '2'}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        2. Analyze a target JD
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                        {step2Done
                          ? `${totalReportsCount} ${totalReportsCount === 1 ? 'report' : 'reports'} saved. Run a fresh check anytime to spot blockers and Vault wins.`
                          : 'Spot missing must-haves, critical blockers, and Vault wins that close gaps in 1 click.'}
                      </p>
                    </div>
                  </li>

                  {/* Step 3 */}
                  <li
                    className={`flex items-start gap-3 rounded-xl border bg-white p-4 dark:bg-zinc-900 ${
                      activeStepNumber === 3
                        ? 'border-brand-400/80 dark:border-brand-500/60'
                        : 'border-slate-200 dark:border-zinc-800'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
                        step3Done
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : activeStepNumber === 3
                            ? 'bg-brand-600 text-white'
                            : 'border border-slate-200 bg-slate-50 text-slate-500 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400'
                      }`}
                    >
                      {step3Done ? <Check className="h-3.5 w-3.5" /> : '3'}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        3. Tailor in Editor &amp; apply
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-zinc-400">
                        {step3Done
                          ? `${totalResumesCount} ${totalResumesCount === 1 ? 'draft' : 'drafts'} ready. Apply Vault bullets inline, export a 1-page PDF, and draft outreach.`
                          : 'Apply Vault bullets inline, fit cleanly to 1 page, then generate your Cover Letter and Outreach kit.'}
                      </p>
                    </div>
                  </li>
                </ol>
              </section>

              {/* Zone 4: Side-by-Side Recent Resumes & Recent Reports */}
              <section className="grid gap-6 lg:grid-cols-2">
                {/* Recent Resumes */}
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent resumes</h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">Pick up where you left off</p>
                    </div>
                    <Link
                      to="/resume-editor"
                      className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                    >
                      See all <span className="sr-only">resumes</span><span aria-hidden="true">→</span>
                    </Link>
                  </div>
                  {resumes.length > 0 ? (
                    <ul role="list" className="divide-y divide-slate-200 dark:divide-zinc-800">
                      {resumes.map((resume) => {
                        const resumePath = `/resume/${resume.id}`
                        const isOpening = navigatingPath === resumePath
                        return (
                          <li
                            key={resume.id}
                            className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <FileText className="h-4 w-4 shrink-0 text-slate-400 dark:text-zinc-500" aria-hidden="true" />
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                  {resume.display_name}
                                </h3>
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                                  Updated {new Date(resume.updated_at).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                            <Link
                              to={resumePath}
                              aria-busy={isOpening}
                              onClick={(e) => handleNavigate(e, resumePath)}
                              onMouseEnter={prefetchResumeEditor}
                              onFocus={prefetchResumeEditor}
                              className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-brand-400 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-brand-500 dark:hover:text-brand-300 ${
                                navigatingPath ? 'pointer-events-none opacity-80' : ''
                              }`}
                            >
                              {isOpening ? (
                                <span>Opening...</span>
                              ) : (
                                <>
                                  <span>Continue editing</span>{' '}
                                  <span className="sr-only">{resume.display_name}</span>
                                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                                </>
                              )}
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <div className="flex flex-col items-start gap-3 px-5 py-6">
                      <p className="text-sm text-slate-600 dark:text-zinc-400">
                        No saved resumes yet. Build a draft from your Career Vault, upload a PDF, or start from scratch.
                      </p>
                      {resumeEditorAvailable && (
                        <Link
                          to="/resume-editor/new"
                          onMouseEnter={prefetchResumeEditorNew}
                          onFocus={prefetchResumeEditorNew}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-brand-400 hover:text-brand-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-brand-500"
                        >
                          <span>Create your first resume</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  )}
                </div>

                {/* Recent Reports */}
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
                  <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4 dark:border-zinc-800">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-white">Recent reports</h2>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">Job-specific analyses &amp; gaps</p>
                    </div>
                    <Link
                      to="/reports"
                      className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                    >
                      See all <span className="sr-only">reports</span><span aria-hidden="true">→</span>
                    </Link>
                  </div>
                  {reports.length > 0 ? (
                    <ul role="list" className="divide-y divide-slate-200 dark:divide-zinc-800">
                      {reports.map((report) => {
                        const label = reportLabel(report)
                        const reportPath = `/report/${report.id}`
                        const improvePath = `/report/${report.id}/resume`
                        const isOpeningReport = navigatingPath === reportPath
                        const isOpeningImprove = navigatingPath === improvePath
                        return (
                          <li
                            key={report.id}
                            className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-800/40"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                  {label}
                                </h3>
                                <span
                                  className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums ${matchBadgeClasses(report.overall_match)}`}
                                >
                                  {report.overall_match != null ? `${report.overall_match}% match` : 'Analysis pending'}
                                </span>
                              </div>
                              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                                {report.target_company && report.target_role ? `${report.target_company} · ` : ''}
                                {new Date(report.created_at).toLocaleDateString()}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-2">
                              <Link
                                to={reportPath}
                                aria-busy={isOpeningReport}
                                onClick={(e) => handleNavigate(e, reportPath)}
                                onMouseEnter={prefetchReport}
                                onFocus={prefetchReport}
                                className={`inline-flex min-h-9 items-center rounded-lg border border-slate-200 bg-slate-50/80 px-2.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-brand-400 hover:text-brand-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-brand-500 ${
                                  navigatingPath ? 'pointer-events-none opacity-80' : ''
                                }`}
                              >
                                {isOpeningReport ? 'Opening...' : (
                                  <>
                                    <span>Report</span>{' '}
                                    <span className="sr-only">for {label}</span>
                                  </>
                                )}
                              </Link>
                              {resumeEditorAvailable && (
                                <Link
                                  to={improvePath}
                                  aria-busy={isOpeningImprove}
                                  onClick={(e) => handleNavigate(e, improvePath)}
                                  onMouseEnter={prefetchResumeEditor}
                                  onFocus={prefetchResumeEditor}
                                  className={`inline-flex min-h-9 items-center gap-1 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-brand-800/70 dark:bg-brand-950/50 dark:text-brand-300 dark:hover:bg-brand-950 ${
                                    navigatingPath ? 'pointer-events-none opacity-80' : ''
                                  }`}
                                >
                                  {isOpeningImprove ? 'Opening...' : (
                                    <>
                                      <span>Improve</span>{' '}
                                      <span className="sr-only">resume for {label}</span>
                                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                                    </>
                                  )}
                                </Link>
                              )}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  ) : (
                    <div className="flex flex-col items-start gap-3 px-5 py-6">
                      <p className="text-sm text-slate-600 dark:text-zinc-400">
                        No job-fit reports yet. Paste a job description to check ATS match, blockers, and Career Vault fixes.
                      </p>
                      <Link
                        to="/analyze"
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:border-brand-400 hover:text-brand-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:hover:border-brand-500"
                      >
                        <span>Analyze your first job</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  )}
                </div>
              </section>
            </div>
          )}

          {vaultModalOpen && (
            <CareerVaultModal
              open={vaultModalOpen}
              initialAction={vaultModalAction}
              onClose={() => {
                setVaultModalOpen(false)
                setVaultModalAction(null)
              }}
            />
          )}
        </>
      )}

    </div>
  )
}
