import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowRight, FilePlus2, Loader2, Lock, Mail, Plus, RefreshCw, ScanSearch, Send, Upload } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { getCareerVault, getManualResumes, getOwnedReports, importVaultDocument, updateCareerVault } from '../api/client'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import { extractVaultSnippets, parseVaultOutline } from '../components/ResumeEditor/vaultOutline'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import type { ManualResumeSummary, ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || report.candidate_name || 'Readiness report'
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const parsed = new Date(iso)
  if (Number.isNaN(parsed.getTime())) return ''
  return parsed.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

const PAPER_ACCENT_BARS = ['#0284c7', '#0f172a', '#059669'] as const

const SCORE_RING_CIRCUMFERENCE = 2 * Math.PI * 15

function scoreRingTone(score: number | null | undefined) {
  if (score == null) {
    return {
      strokeClass: 'stroke-slate-400 dark:stroke-zinc-600',
      textClass: 'text-slate-500 dark:text-zinc-400',
      offset: SCORE_RING_CIRCUMFERENCE,
    }
  }
  const clamped = Math.max(0, Math.min(100, score))
  const offset = SCORE_RING_CIRCUMFERENCE * (1 - clamped / 100)
  if (clamped >= 75) {
    return {
      strokeClass: 'stroke-emerald-600 dark:stroke-emerald-400',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      offset,
    }
  }
  if (clamped >= 60) {
    return {
      strokeClass: 'stroke-amber-500 dark:stroke-amber-400',
      textClass: 'text-amber-700 dark:text-amber-400',
      offset,
    }
  }
  return {
    strokeClass: 'stroke-rose-600 dark:stroke-rose-400',
    textClass: 'text-rose-700 dark:text-rose-400',
    offset,
  }
}

type VaultSpokeId = 'editor' | 'analyzer' | 'cover' | 'outreach'

interface VaultSpokeConfig {
  id: VaultSpokeId
  side: 'left' | 'right'
  title: string
  subtitle: string
  feedPopulated: string
  feedEmpty: string
  signalHeader: string
  ctaLabel: string
  loadingText: string
  to: string
  tone: 'brand' | 'emerald'
  Icon: typeof FilePlus2
  prefetch?: () => void
}

function WorkspaceLoading() {
  return (
    <section role="status" aria-live="polite" aria-busy="true" className="mx-auto w-full max-w-6xl space-y-12 py-4">
      <span className="sr-only">Loading your workspace</span>
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 animate-pulse">
        <div className="space-y-2">
          <div className="h-3 w-36 rounded bg-slate-200 dark:bg-zinc-800" />
          <div className="h-8 w-56 rounded-lg bg-slate-200 dark:bg-zinc-800" />
        </div>
        <div className="flex gap-2.5">
          <div className="h-10 w-36 rounded-full bg-slate-200 dark:bg-zinc-800" />
          <div className="h-10 w-32 rounded-full bg-slate-100 dark:bg-zinc-800/70" />
        </div>
      </div>
      <div className="relative flex min-h-[380px] items-center justify-center animate-pulse">
        <div className="h-56 w-56 rounded-full bg-slate-200/70 dark:bg-zinc-900" />
      </div>
      <div className="grid gap-12 lg:grid-cols-12 pt-8 border-t border-slate-200/70 dark:border-zinc-800/70 animate-pulse">
        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="aspect-[8.5/11] rounded-xl bg-slate-100 dark:bg-zinc-900" />
          ))}
        </div>
        <div className="lg:col-span-5 space-y-4">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="h-14 rounded-xl bg-slate-100 dark:bg-zinc-900" />
          ))}
        </div>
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
  const svgBaseId = useId()
  const coreGradId = `${svgBaseId}-core-grad`
  const brainGradId = `${svgBaseId}-brain-grad`
  const warnGradId = `${svgBaseId}-warn-grad`

  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [totalResumesCount, setTotalResumesCount] = useState(0)
  const [totalReportsCount, setTotalReportsCount] = useState(0)
  const [vaultContent, setVaultContent] = useState('')
  const [vaultUpdatedAt, setVaultUpdatedAt] = useState<string | null>(null)
  const [vaultModalOpen, setVaultModalOpen] = useState(false)
  const [vaultModalAction, setVaultModalAction] = useState<'metrics' | null>(null)
  const [activeSpokeId, setActiveSpokeId] = useState<VaultSpokeId>('editor')
  const [vaultDragOver, setVaultDragOver] = useState(false)
  const [vaultImporting, setVaultImporting] = useState(false)
  const [vaultImportError, setVaultImportError] = useState<string | null>(null)
  const [vaultImportNotice, setVaultImportNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [workspaceError, setWorkspaceError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [navigatingPath, setNavigatingPath] = useState<string | null>(null)
  const vaultFileInputRef = useRef<HTMLInputElement>(null)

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

  const spokes = useMemo<VaultSpokeConfig[]>(() => {
    const items: VaultSpokeConfig[] = []
    if (resumeEditorAvailable) {
      items.push({
        id: 'editor',
        side: 'left',
        title: 'Build Resume',
        subtitle: 'Live editor & 1-page PDF',
        feedPopulated: 'Receives real bullet metrics',
        feedEmpty: 'Waiting for Vault metrics',
        signalHeader: 'Vault Brain → Build Resume',
        ctaLabel: 'Open Resume Builder',
        loadingText: 'Opening Resume Builder...',
        to: '/resume-editor/new',
        tone: 'brand',
        Icon: FilePlus2,
        prefetch: prefetchResumeEditorNew,
      })
    }
    items.push({
      id: 'analyzer',
      side: 'left',
      title: 'Job Fit Report',
      subtitle: 'ATS score, blockers & fixes',
      feedPopulated: 'Receives hidden skill proof',
      feedEmpty: 'Waiting for skill history',
      signalHeader: 'Vault Brain → Job Fit Report',
      ctaLabel: 'Run Job Fit Report',
      loadingText: 'Opening Analyzer...',
      to: '/analyze',
      tone: 'emerald',
      Icon: ScanSearch,
    })
    if (coverLetterAvailable) {
      items.push({
        id: 'cover',
        side: 'right',
        title: 'Cover Letter',
        subtitle: 'Grounded PDF & Word draft',
        feedPopulated: 'Receives quantified stories',
        feedEmpty: 'Waiting for story proof',
        signalHeader: 'Vault Brain → Cover Letter',
        ctaLabel: 'Open Cover Letter Studio',
        loadingText: 'Opening Cover Letter...',
        to: '/cover-letter',
        tone: 'brand',
        Icon: Mail,
        prefetch: prefetchCoverLetter,
      })
    }
    items.push({
      id: 'outreach',
      side: 'right',
      title: 'Recruiter Outreach',
      subtitle: '300-char LinkedIn & cold email',
      feedPopulated: 'Receives strongest hook',
      feedEmpty: 'Waiting for key wins',
      signalHeader: 'Vault Brain → Recruiter Outreach',
      ctaLabel: 'Draft Outreach Kit',
      loadingText: 'Opening Outreach...',
      to: '/outreach',
      tone: 'emerald',
      Icon: Send,
      prefetch: prefetchOutreach,
    })
    return items
  }, [coverLetterAvailable, resumeEditorAvailable])

  const leftSpokes = useMemo(() => spokes.filter((s) => s.side === 'left'), [spokes])
  const rightSpokes = useMemo(() => spokes.filter((s) => s.side === 'right'), [spokes])
  const resolvedActiveSpoke = spokes.find((s) => s.id === activeSpokeId) ?? spokes[0]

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

  const vaultStats = useMemo(() => {
    const trimmed = vaultContent.trim()
    const wordCount = trimmed ? trimmed.split(/\s+/).length : 0
    const hasContent = wordCount > 0
    const outline = hasContent ? parseVaultOutline(vaultContent) : []
    const snippets = hasContent ? extractVaultSnippets(vaultContent) : []
    const weakBulletCount = snippets.filter(
      (s) => !s.hasMetric && !/\[(?:Project Name|Role|Year|System Name|X|Y|Z|A|B|C|D|N)\b/i.test(s.text),
    ).length
    const topSectionNames = outline
      .slice(0, 2)
      .map((s) => (s.cleanTitle || s.title).trim())
      .filter(Boolean)

    return {
      wordCount,
      hasContent,
      sectionCount: outline.length,
      extraSectionsCount: Math.max(0, outline.length - topSectionNames.length),
      topSectionNames,
      weakBulletCount,
    }
  }, [vaultContent])

  const openVaultModal = (action: 'metrics' | null = null) => {
    setVaultModalAction(action)
    setVaultModalOpen(true)
  }

  async function handleVaultFileImport(file: File | null) {
    if (!file || vaultImporting) return
    setVaultImportError(null)
    setVaultImportNotice(null)
    const validationError = getResumeFileError(file)
    if (validationError) {
      setVaultImportError(validationError)
      return
    }
    setVaultImporting(true)
    try {
      const extracted = await importVaultDocument(file)
      const text = (extracted.extracted_text || '').trim()
      if (!text) {
        setVaultImportError('Could not extract readable text from this file.')
        return
      }
      const nextContent = vaultContent.trim()
        ? `${vaultContent.trim()}\n\n---\n\n## Imported from ${extracted.filename}\n\n${text}`
        : text
      const saved = await updateCareerVault(nextContent)
      const finalContent = saved.raw_content ?? nextContent
      const finalUpdatedAt = saved.updated_at ?? new Date().toISOString()
      setVaultContent(finalContent)
      setVaultUpdatedAt(finalUpdatedAt)
      setVaultImportNotice(`Imported "${extracted.filename}" (${extracted.word_count.toLocaleString()} words) into Career Vault.`)
      window.dispatchEvent(
        new CustomEvent('tryresumeiq:vault-updated', {
          detail: {
            raw_content: finalContent,
            updated_at: finalUpdatedAt,
            hasContent: finalContent.trim().length > 0,
          },
        }),
      )
    } catch (err) {
      setVaultImportError(err instanceof Error ? err.message : 'Could not import document into Career Vault.')
    } finally {
      setVaultImporting(false)
      if (vaultFileInputRef.current) {
        vaultFileInputRef.current.value = ''
      }
    }
  }

  const activeRibbonText = useMemo(() => {
    const id = resolvedActiveSpoke?.id ?? 'analyzer'
    if (!vaultStats.hasContent) {
      if (id === 'editor') return 'Load your Vault Brain once so Resume Builder can replace vague bullets with real numbers.'
      if (id === 'analyzer') return 'Without Career Vault loaded, Job Fit Reports can only inspect text already on your resume.'
      if (id === 'cover') return 'Save your real stories in Career Vault to unlock grounded PDF and Word cover letters.'
      return 'Populate Career Vault with measurable wins so every recruiter message opens with real proof.'
    }

    const sectionSummary = vaultStats.topSectionNames.length >= 2
      ? `${vaultStats.topSectionNames[0]}, ${vaultStats.topSectionNames[1]}${vaultStats.extraSectionsCount > 0 ? `, and ${vaultStats.extraSectionsCount} more` : ''}`
      : vaultStats.topSectionNames.length === 1
        ? vaultStats.topSectionNames[0]
        : `${vaultStats.wordCount.toLocaleString()} saved Vault words`

    if (id === 'editor') {
      return `Streams metrics from ${sectionSummary} straight into inline bullet rewrites.`
    }
    if (id === 'analyzer') {
      return vaultStats.sectionCount > 0
        ? `Scans all ${vaultStats.sectionCount} Vault memories against job requirements to surface 1-click fixes for skills missing from your resume.`
        : `Scans your ${vaultStats.wordCount.toLocaleString()} saved Vault words against job requirements for 1-click fixes.`
    }
    if (id === 'cover') {
      return `Draws quantified project stories from your ${vaultStats.wordCount.toLocaleString()} Vault words instead of generic AI fluff.`
    }
    return `Picks your sharpest metric from ${sectionSummary} to craft punchy under-300-char LinkedIn notes and cold emails.`
  }, [resolvedActiveSpoke, vaultStats])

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
            <div className="vault-stage-backdrop mx-auto w-full max-w-6xl">
              {/* STAGE 1: THE CAREER VAULT AI BRAIN & FLOATING FEATURE FIELD */}
              <section className="pt-2 pb-12 sm:pt-4 sm:pb-14">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-brand-700 dark:text-brand-400">
                      AI Career Brain · Real Evidence Only
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                      {firstName ? `Welcome back, ${firstName}` : 'Welcome back'}
                    </h1>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Link
                      to="/analyze"
                      aria-busy={navigatingPath === 'header:/analyze'}
                      onClick={(e) => handleNavigate(e, 'header:/analyze')}
                      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-[transform,background-color] duration-150 hover:bg-brand-700 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-zinc-950 sm:text-sm ${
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
                          <span>Analyze a job</span>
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
                        className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-slate-300 bg-white/80 px-4 py-2 text-xs font-semibold text-slate-800 transition-[transform,background-color,border-color] duration-150 hover:border-slate-400 hover:bg-white active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 dark:border-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-100 dark:hover:border-zinc-600 dark:hover:bg-zinc-900 dark:focus-visible:ring-offset-zinc-950 sm:text-sm ${
                          navigatingPath ? 'pointer-events-none opacity-80' : ''
                        }`}
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{navigatingPath === 'header:/resume-editor/new' ? 'Opening Builder...' : 'New resume'}</span>
                      </Link>
                    )}
                  </div>
                </div>

                {/* Spatial Neural Brain + Floating Feature Field */}
                <div className="relative mt-6 flex flex-col items-center justify-center lg:mt-4 lg:block lg:min-h-[450px]">
                  {/* Background Layer: Orbital Neural Field + Living Brain SVG + Synaptic Beams */}
                  <div className="pointer-events-none relative flex w-full items-center justify-center lg:absolute lg:inset-0">
                    <div
                      aria-hidden="true"
                      className={`vault-brain-aura absolute h-64 w-64 rounded-full blur-3xl sm:h-80 sm:w-80 ${
                        vaultStats.hasContent
                          ? 'bg-brand-500/20 dark:bg-brand-400/25'
                          : 'bg-amber-500/15 dark:bg-amber-400/20'
                      }`}
                    />

                    <svg
                      className="w-full max-w-4xl lg:h-[430px] lg:max-w-none"
                      viewBox="0 0 960 410"
                      fill="none"
                      aria-hidden="true"
                    >
                      <defs>
                        <radialGradient id={coreGradId} cx="50%" cy="45%" r="55%">
                          <stop offset="0%" stopColor={vaultStats.hasContent ? '#38bdf8' : '#fbbf24'} stopOpacity="0.28" />
                          <stop offset="65%" stopColor={vaultStats.hasContent ? '#0284c7' : '#d97706'} stopOpacity="0.1" />
                          <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
                        </radialGradient>
                        <linearGradient id={brainGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#38bdf8" />
                          <stop offset="50%" stopColor="#0ea5e9" />
                          <stop offset="100%" stopColor="#34d399" />
                        </linearGradient>
                        <linearGradient id={warnGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#fbbf24" />
                          <stop offset="100%" stopColor="#d97706" />
                        </linearGradient>
                      </defs>

                      {/* Orbital Rings */}
                      <circle
                        cx="480"
                        cy="198"
                        r="220"
                        className="vault-orbit-ring stroke-slate-900/10 dark:stroke-white/10"
                        strokeWidth="1"
                        strokeDasharray="3 8"
                      />
                      <circle
                        cx="480"
                        cy="198"
                        r="168"
                        className="vault-orbit-ring-reverse stroke-slate-900/15 dark:stroke-white/15"
                        strokeWidth="1"
                        strokeDasharray="14 10"
                      />
                      <circle cx="480" cy="198" r="118" fill={`url(#${coreGradId})`} />

                      {/* Outward Synaptic Power Pathways to Floating Feature Pods */}
                      <g className="hidden lg:inline">
                        {leftSpokes.map((spoke, index) => {
                          const isSingle = leftSpokes.length === 1
                          const d = isSingle
                            ? 'M 405 190 L 236 190'
                            : index === 0
                              ? 'M 412 162 C 350 142, 310 88, 228 88'
                              : 'M 412 222 C 345 245, 310 296, 228 296'
                          const dotX = isSingle ? 236 : 228
                          const dotY = isSingle ? 190 : index === 0 ? 88 : 296
                          const isActive = resolvedActiveSpoke?.id === spoke.id
                          return (
                            <g key={spoke.id}>
                              <path d={d} className="vault-synapse-track" />
                              <path
                                d={d}
                                className="vault-synapse-stream"
                                data-active={String(isActive)}
                                data-empty={String(!vaultStats.hasContent)}
                              />
                              <path
                                d={d}
                                className="vault-synapse-spark"
                                data-active={String(isActive)}
                                data-empty={String(!vaultStats.hasContent)}
                              />
                              <circle
                                cx={dotX}
                                cy={dotY}
                                r="4.5"
                                className={
                                  spoke.tone === 'emerald'
                                    ? 'fill-emerald-600 dark:fill-emerald-400'
                                    : 'fill-brand-600 dark:fill-brand-400'
                                }
                              />
                            </g>
                          )
                        })}
                        {rightSpokes.map((spoke, index) => {
                          const isSingle = rightSpokes.length === 1
                          const d = isSingle
                            ? 'M 555 190 L 724 190'
                            : index === 0
                              ? 'M 548 162 C 610 142, 650 88, 732 88'
                              : 'M 548 222 C 615 245, 650 296, 732 296'
                          const dotX = isSingle ? 724 : 732
                          const dotY = isSingle ? 190 : index === 0 ? 88 : 296
                          const isActive = resolvedActiveSpoke?.id === spoke.id
                          return (
                            <g key={spoke.id}>
                              <path d={d} className="vault-synapse-track" />
                              <path
                                d={d}
                                className="vault-synapse-stream"
                                data-active={String(isActive)}
                                data-empty={String(!vaultStats.hasContent)}
                              />
                              <path
                                d={d}
                                className="vault-synapse-spark"
                                data-active={String(isActive)}
                                data-empty={String(!vaultStats.hasContent)}
                              />
                              <circle
                                cx={dotX}
                                cy={dotY}
                                r="4.5"
                                className={
                                  spoke.tone === 'emerald'
                                    ? 'fill-emerald-600 dark:fill-emerald-400'
                                    : 'fill-brand-600 dark:fill-brand-400'
                                }
                              />
                            </g>
                          )
                        })}
                      </g>

                      {/* Dual-Hemisphere Career Vault AI Brain Cortex */}
                      <g transform="translate(480, 172)">
                        <path
                          d="M -5 -62 C -24 -64, -44 -54, -52 -37 C -66 -33, -76 -18, -74 -1 C -82 12, -78 32, -62 41 C -58 57, -40 66, -22 61 C -13 65, -5 60, -5 48 Z"
                          className={
                            vaultStats.hasContent
                              ? 'fill-brand-500/10 dark:fill-brand-400/15'
                              : 'fill-amber-500/10 dark:fill-amber-400/10'
                          }
                          stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`}
                          strokeWidth="2"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M 5 -62 C 24 -64, 44 -54, 52 -37 C 66 -33, 76 -18, 74 -1 C 82 12, 78 32, 62 41 C 58 57, 40 66, 22 61 C 13 65, 5 60, 5 48 Z"
                          className={
                            vaultStats.hasContent
                              ? 'fill-brand-500/10 dark:fill-brand-400/15'
                              : 'fill-amber-500/10 dark:fill-amber-400/10'
                          }
                          stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`}
                          strokeWidth="2"
                          strokeLinejoin="round"
                        />

                        {/* Left Cortex Sulci Circuits */}
                        <path d="M -18 -44 C -36 -40, -48 -24, -44 -8" stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`} strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
                        <path d="M -54 -14 C -38 -14, -30 -2, -20 -4" stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`} strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
                        <path d="M -60 22 C -42 20, -34 32, -20 34" stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`} strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
                        <path d="M -38 4 C -42 20, -52 28, -46 44" stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`} strokeWidth="1.3" strokeLinecap="round" opacity="0.6" />

                        {/* Right Cortex Sulci Circuits */}
                        <path d="M 18 -44 C 36 -40, 48 -24, 44 -8" stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`} strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
                        <path d="M 54 -14 C 38 -14, 30 -2, 20 -4" stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`} strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
                        <path d="M 60 22 C 42 20, 34 32, 20 34" stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`} strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
                        <path d="M 38 4 C 42 20, 52 28, 46 44" stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`} strokeWidth="1.3" strokeLinecap="round" opacity="0.6" />

                        {/* Synaptic Nodes */}
                        <circle cx="-44" cy="-16" r="3" className={`vault-cortex-dot ${vaultStats.hasContent ? 'fill-brand-500 dark:fill-brand-400' : 'fill-amber-500'}`} />
                        <circle cx="-22" cy="-36" r="2.5" className={`vault-cortex-dot ${vaultStats.hasContent ? 'fill-emerald-500 dark:fill-emerald-400' : 'fill-amber-400'}`} style={{ animationDelay: '0.4s' }} />
                        <circle cx="-54" cy="18" r="3" className={`vault-cortex-dot ${vaultStats.hasContent ? 'fill-brand-500 dark:fill-brand-400' : 'fill-amber-500'}`} style={{ animationDelay: '0.9s' }} />
                        <circle cx="-26" cy="36" r="2.5" className={`vault-cortex-dot ${vaultStats.hasContent ? 'fill-emerald-500 dark:fill-emerald-400' : 'fill-amber-400'}`} style={{ animationDelay: '1.4s' }} />
                        <circle cx="44" cy="-16" r="3" className={`vault-cortex-dot ${vaultStats.hasContent ? 'fill-emerald-500 dark:fill-emerald-400' : 'fill-amber-500'}`} style={{ animationDelay: '0.2s' }} />
                        <circle cx="22" cy="-36" r="2.5" className={`vault-cortex-dot ${vaultStats.hasContent ? 'fill-brand-500 dark:fill-brand-400' : 'fill-amber-400'}`} style={{ animationDelay: '0.7s' }} />
                        <circle cx="54" cy="18" r="3" className={`vault-cortex-dot ${vaultStats.hasContent ? 'fill-brand-500 dark:fill-brand-400' : 'fill-amber-500'}`} style={{ animationDelay: '1.2s' }} />
                        <circle cx="26" cy="36" r="2.5" className={`vault-cortex-dot ${vaultStats.hasContent ? 'fill-emerald-500 dark:fill-emerald-400' : 'fill-amber-400'}`} style={{ animationDelay: '1.7s' }} />

                        {/* Central KeyVault Core Emblem Inside Brain */}
                        <circle
                          cx="0"
                          cy="-2"
                          r="18"
                          className="fill-white dark:fill-zinc-950"
                          stroke={`url(#${vaultStats.hasContent ? brainGradId : warnGradId})`}
                          strokeWidth="1.8"
                        />
                        <path
                          d="M -5 -4 v -2.5 a 5 5 0 0 1 10 0 v 2.5 M -7 -4 h 14 v 10 h -14 z"
                          className={vaultStats.hasContent ? 'stroke-brand-600 dark:stroke-brand-400' : 'stroke-amber-600 dark:stroke-amber-400'}
                          strokeWidth="1.6"
                          strokeLinejoin="round"
                          fill="none"
                        />
                        <circle
                          cx="0"
                          cy="1"
                          r="1.6"
                          className={vaultStats.hasContent ? 'fill-emerald-500 dark:fill-emerald-400' : 'fill-amber-500'}
                        />
                      </g>
                    </svg>
                  </div>

                  {/* Central Career Vault Brain HUD Dock */}
                  <div className="relative z-20 -mt-8 w-full max-w-xs px-2 text-center lg:absolute lg:bottom-4 lg:left-1/2 lg:mt-0 lg:-translate-x-1/2">
                    <div className="vault-floating-pod rounded-2xl border border-slate-200/90 bg-white/85 px-4 py-3.5 text-center backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/85">
                      {vaultStats.hasContent ? (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
                          <span>
                            AI Brain Active · {vaultStats.wordCount.toLocaleString()} {vaultStats.wordCount === 1 ? 'word' : 'words'}
                            {vaultStats.sectionCount > 0 ? ` · ${vaultStats.sectionCount} ${vaultStats.sectionCount === 1 ? 'section' : 'sections'}` : ''}
                          </span>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                          <span>Brain Idle · 0 Memories Loaded</span>
                        </div>
                      )}

                      <h2 className="mt-0.5 text-base font-bold tracking-tight text-slate-900 dark:text-white">
                        Career Vault
                      </h2>

                      {vaultStats.hasContent ? (
                        <>
                          {formattedVaultDate && (
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                              Updated {formattedVaultDate}
                            </p>
                          )}
                          {vaultImportNotice && (
                            <p role="status" className="mt-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                              {vaultImportNotice}
                            </p>
                          )}
                          <div className="mt-2.5 flex items-center justify-center gap-2">
                            <button
                              type="button"
                              onClick={() => openVaultModal(null)}
                              className="inline-flex min-h-9 items-center justify-center rounded-xl bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-[transform,background-color] duration-150 hover:bg-slate-800 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                            >
                              Open Career Vault
                            </button>
                            {vaultStats.weakBulletCount > 0 && (
                              <button
                                type="button"
                                onClick={() => openVaultModal('metrics')}
                                className="inline-flex min-h-9 items-center justify-center rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-700 transition-colors hover:border-amber-400 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-amber-400 dark:hover:bg-zinc-800"
                              >
                                +{vaultStats.weakBulletCount} {vaultStats.weakBulletCount === 1 ? 'Metric' : 'Metrics'}
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="mt-2 space-y-2">
                          <input
                            ref={vaultFileInputRef}
                            type="file"
                            accept={RESUME_FILE_ACCEPT}
                            aria-label="Import resume file into Career Vault"
                            className="sr-only"
                            onChange={(e) => {
                              const selected = e.target.files?.[0] ?? null
                              void handleVaultFileImport(selected)
                            }}
                          />
                          <button
                            type="button"
                            disabled={vaultImporting}
                            onClick={() => vaultFileInputRef.current?.click()}
                            onDragOver={(e) => {
                              e.preventDefault()
                              setVaultDragOver(true)
                            }}
                            onDragLeave={() => setVaultDragOver(false)}
                            onDrop={(e) => {
                              e.preventDefault()
                              setVaultDragOver(false)
                              const dropped = e.dataTransfer.files?.[0] ?? null
                              void handleVaultFileImport(dropped)
                            }}
                            className={`flex w-full items-center justify-center gap-2 rounded-xl border border-dashed px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:cursor-wait disabled:opacity-70 ${
                              vaultDragOver
                                ? 'border-brand-500 bg-brand-500/10 text-slate-900 dark:text-white'
                                : 'border-amber-500/80 bg-amber-500/10 text-amber-900 hover:bg-amber-500/15 dark:text-amber-200'
                            }`}
                          >
                            {vaultImporting ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                <span>Importing into Career Vault...</span>
                              </>
                            ) : (
                              <>
                                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Drop PDF or DOCX here</span>
                              </>
                            )}
                          </button>
                          {vaultImportError && (
                            <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
                              {vaultImportError}
                            </p>
                          )}
                          <button
                            type="button"
                            onClick={() => openVaultModal(null)}
                            className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-[transform,background-color] duration-150 hover:bg-brand-700 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                          >
                            <span>Populate Career Vault</span>
                            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 4 Floating Feature Pods Orbiting Over the Brain Neural Field */}
                  <div className="pointer-events-none relative z-20 mt-6 grid w-full grid-cols-1 gap-3.5 sm:grid-cols-2 lg:mt-0 lg:block lg:h-[420px]">
                    {spokes.map((spoke) => {
                      const SpokeIcon = spoke.Icon
                      const isActive = resolvedActiveSpoke?.id === spoke.id
                      const spokeNavKey = `spoke:${spoke.id}`
                      const isNavigatingThis = navigatingPath === spokeNavKey
                      const isSingleSide = spoke.side === 'left' ? leftSpokes.length === 1 : rightSpokes.length === 1
                      const sideIndex = spoke.side === 'left'
                        ? leftSpokes.findIndex((s) => s.id === spoke.id)
                        : rightSpokes.findIndex((s) => s.id === spoke.id)

                      const positionClasses = spoke.side === 'left'
                        ? isSingleSide
                          ? 'lg:top-1/2 lg:-translate-y-1/2 lg:left-3'
                          : sideIndex === 0
                            ? 'lg:top-5 lg:left-4 vault-pod-float-1'
                            : 'lg:bottom-8 lg:left-2 vault-pod-float-2'
                        : isSingleSide
                          ? 'lg:top-1/2 lg:-translate-y-1/2 lg:right-3'
                          : sideIndex === 0
                            ? 'lg:top-5 lg:right-4 vault-pod-float-3'
                            : 'lg:bottom-8 lg:right-2 vault-pod-float-4'

                      return (
                        <Link
                          key={spoke.id}
                          to={spoke.to}
                          data-active={String(isActive)}
                          data-tone={spoke.tone}
                          aria-busy={isNavigatingThis}
                          onMouseEnter={() => {
                            setActiveSpokeId(spoke.id)
                            spoke.prefetch?.()
                          }}
                          onFocus={() => {
                            setActiveSpokeId(spoke.id)
                            spoke.prefetch?.()
                          }}
                          onClick={(e) => handleNavigate(e, spokeNavKey)}
                          className={`vault-floating-pod group pointer-events-auto block w-full rounded-2xl border p-4 text-left backdrop-blur-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 lg:absolute lg:w-[270px] ${positionClasses} ${
                            isActive
                              ? spoke.tone === 'emerald'
                                ? 'border-emerald-500/80 bg-white/95 dark:border-emerald-400/75 dark:bg-zinc-900/95'
                                : 'border-brand-500/80 bg-white/95 dark:border-brand-400/75 dark:bg-zinc-900/95'
                              : 'border-slate-200/90 bg-white/80 hover:bg-white/95 dark:border-zinc-800/90 dark:bg-zinc-900/75 dark:hover:bg-zinc-900/90'
                          } ${navigatingPath ? 'pointer-events-none opacity-80' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
                                  spoke.tone === 'emerald'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                    : 'bg-brand-500/15 text-brand-700 dark:text-brand-400'
                                }`}
                              >
                                <SpokeIcon className="h-4 w-4" aria-hidden="true" />
                              </span>
                              <div>
                                <div className="text-sm font-bold leading-tight text-slate-900 dark:text-white">
                                  {isNavigatingThis ? spoke.loadingText : spoke.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {spoke.subtitle}
                                </div>
                              </div>
                            </div>
                            <ArrowRight
                              className={`h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 ${
                                spoke.tone === 'emerald'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : 'text-brand-600 dark:text-brand-400'
                              }`}
                              aria-hidden="true"
                            />
                          </div>
                          <div className="mt-2.5 flex items-center gap-1.5 border-t border-slate-200/80 pt-2 text-[11px] font-medium dark:border-zinc-800">
                            <span
                              aria-hidden="true"
                              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                                !vaultStats.hasContent
                                  ? 'bg-amber-500'
                                  : spoke.tone === 'emerald'
                                    ? 'bg-emerald-500'
                                    : 'bg-brand-500'
                              }`}
                            />
                            <span
                              className={
                                !vaultStats.hasContent
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : spoke.tone === 'emerald'
                                    ? 'text-emerald-700 dark:text-emerald-400'
                                    : 'text-brand-700 dark:text-brand-400'
                              }
                            >
                              {vaultStats.hasContent ? spoke.feedPopulated : spoke.feedEmpty}
                            </span>
                          </div>
                        </Link>
                      )
                    })}
                  </div>
                </div>

                {/* Live Synaptic Transmission Bar Below Brain Hub */}
                {resolvedActiveSpoke && (
                  <div className="mt-6 flex flex-col justify-between gap-3 border-t border-slate-200/80 pt-4 text-xs dark:border-zinc-800 sm:flex-row sm:items-center sm:text-sm">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="shrink-0 font-mono text-[11px] font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                        {resolvedActiveSpoke.signalHeader}
                      </span>
                      <span aria-hidden="true" className="hidden text-slate-300 dark:text-zinc-700 sm:inline">/</span>
                      <span className="text-slate-700 dark:text-zinc-300">
                        {activeRibbonText}
                      </span>
                    </div>
                    <Link
                      to={resolvedActiveSpoke.to}
                      onMouseEnter={resolvedActiveSpoke.prefetch}
                      onFocus={resolvedActiveSpoke.prefetch}
                      className="inline-flex shrink-0 items-center gap-1.5 font-semibold text-brand-700 hover:underline dark:text-brand-400"
                    >
                      <span>{resolvedActiveSpoke.ctaLabel}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                )}
              </section>

              {/* STAGE 2: VISUAL STUDIO WORKSPACE (Paper Resume Shelf + Score Rings) */}
              <section className="border-t border-slate-200/80 py-10 pb-16 dark:border-zinc-800 sm:py-12">
                <div className="grid items-start gap-12 lg:grid-cols-12">
                  {/* Left (7 cols): Miniature Resume Paper Shelf */}
                  <div className="lg:col-span-7">
                    <div className="mb-6 flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                          Your resumes
                        </h2>
                        {totalResumesCount > 0 && (
                          <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                            {totalResumesCount} {totalResumesCount === 1 ? 'draft' : 'drafts'}
                          </span>
                        )}
                      </div>
                      <Link
                        to="/resume-editor"
                        className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                      >
                        View all <span className="sr-only">resumes</span><span aria-hidden="true">→</span>
                      </Link>
                    </div>

                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-5">
                      {resumes.map((resume, idx) => {
                        const resumePath = `/resume/${resume.id}`
                        const isOpening = navigatingPath === resumePath
                        const accentColor = PAPER_ACCENT_BARS[idx % PAPER_ACCENT_BARS.length]
                        const editedLabel = formatShortDate(resume.updated_at)
                        return (
                          <Link
                            key={resume.id}
                            to={resumePath}
                            aria-busy={isOpening}
                            onClick={(e) => handleNavigate(e, resumePath)}
                            onMouseEnter={prefetchResumeEditor}
                            onFocus={prefetchResumeEditor}
                            className={`resume-paper-card group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-4 dark:focus-visible:ring-offset-zinc-950 rounded-xl ${
                              navigatingPath ? 'pointer-events-none opacity-80' : ''
                            }`}
                          >
                            <div
                              aria-hidden="true"
                              className="resume-paper-thumb flex flex-col justify-between overflow-hidden rounded-xl bg-white p-3 dark:bg-[#fafbfd]"
                            >
                              <div>
                                <div className="truncate text-[8px] font-bold uppercase tracking-tight text-slate-900">
                                  {resume.full_name || resume.display_name}
                                </div>
                                <div
                                  className="mt-1 h-[2px] w-9 rounded-full"
                                  style={{ backgroundColor: accentColor }}
                                />
                                <div className="mt-2.5 space-y-1">
                                  <div className="h-1 w-11 rounded-full bg-slate-300" />
                                  <div className="h-1 w-full rounded-full bg-slate-200" />
                                  <div className="h-1 w-5/6 rounded-full bg-slate-200" />
                                </div>
                                <div className="mt-2.5 space-y-1">
                                  <div className="h-1 w-10 rounded-full bg-slate-300" />
                                  <div className="h-1 w-full rounded-full bg-slate-200" />
                                  <div className="h-1 w-11/12 rounded-full bg-slate-200" />
                                  <div className="h-1 w-4/5 rounded-full bg-slate-200" />
                                </div>
                                <div className="mt-2.5 space-y-1">
                                  <div className="h-1 w-9 rounded-full bg-slate-300" />
                                  <div className="h-1 w-full rounded-full bg-slate-200" />
                                  <div className="h-1 w-2/3 rounded-full bg-slate-200" />
                                </div>
                              </div>
                              <div className="font-mono text-[7px] uppercase tracking-wider text-slate-400">
                                {isOpening ? 'Opening...' : 'LaTeX · PDF'}
                              </div>
                            </div>
                            <div className="mt-2.5">
                              <h3 className="truncate text-xs font-semibold text-slate-900 group-hover:underline dark:text-white">
                                {resume.display_name}
                              </h3>
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                                {editedLabel ? `Edited ${editedLabel}` : 'Private draft'}
                              </p>
                            </div>
                          </Link>
                        )
                      })}

                      {/* + New Resume Ghost Paper Slot */}
                      {resumeEditorAvailable && (
                        <Link
                          to="/resume-editor/new"
                          aria-busy={navigatingPath === 'shelf:/resume-editor/new'}
                          onClick={(e) => handleNavigate(e, 'shelf:/resume-editor/new')}
                          onMouseEnter={prefetchResumeEditorNew}
                          onFocus={prefetchResumeEditorNew}
                          className={`resume-paper-card group block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-4 dark:focus-visible:ring-offset-zinc-950 rounded-xl ${
                            navigatingPath ? 'pointer-events-none opacity-80' : ''
                          }`}
                        >
                          <div className="resume-paper-thumb flex flex-col items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-slate-300 bg-transparent p-3 text-center transition-colors group-hover:border-brand-500 dark:border-zinc-700 dark:group-hover:border-brand-400">
                            <span className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-slate-800 dark:bg-zinc-800 dark:text-zinc-100">
                              <Plus className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                              {vaultStats.hasContent ? 'New from Vault' : 'New resume'}
                            </span>
                          </div>
                          <div className="mt-2.5">
                            <div className="text-xs font-semibold text-slate-700 group-hover:underline dark:text-zinc-200">
                              Create tailored draft
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                              Vault, PDF, or blank
                            </p>
                          </div>
                        </Link>
                      )}
                    </div>
                  </div>

                  {/* Right (5 cols): Recent Job Checks with Circular SVG Score Rings */}
                  <div className="lg:col-span-5">
                    <div className="mb-4 flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2.5">
                        <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
                          Recent job checks
                        </h2>
                        {totalReportsCount > 0 && (
                          <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                            {totalReportsCount} {totalReportsCount === 1 ? 'report' : 'reports'}
                          </span>
                        )}
                      </div>
                      <Link
                        to="/reports"
                        className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                      >
                        View all <span className="sr-only">reports</span><span aria-hidden="true">→</span>
                      </Link>
                    </div>

                    {reports.length > 0 ? (
                      <ul role="list" className="divide-y divide-slate-200/70 dark:divide-zinc-800/80">
                        {reports.map((report) => {
                          const label = reportLabel(report)
                          const reportPath = `/report/${report.id}`
                          const improvePath = `/report/${report.id}/resume`
                          const ring = scoreRingTone(report.overall_match)
                          const createdLabel = formatShortDate(report.created_at)
                          return (
                            <li
                              key={report.id}
                              className="-mx-2.5 flex items-center justify-between gap-3 rounded-xl px-2.5 py-3.5 transition-colors hover:bg-slate-100/80 dark:hover:bg-zinc-900/80"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <div className="relative grid h-10 w-10 shrink-0 place-items-center">
                                  <svg className="h-10 w-10 -rotate-90" viewBox="0 0 36 36" aria-hidden="true">
                                    <circle
                                      cx="18"
                                      cy="18"
                                      r="15"
                                      fill="none"
                                      className="stroke-slate-200 dark:stroke-zinc-800"
                                      strokeWidth="2.75"
                                    />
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
                                  <span className="sr-only">
                                    {report.overall_match != null ? `${report.overall_match}% match` : 'Analysis pending'}
                                  </span>
                                </div>
                                <div className="min-w-0">
                                  <h3 className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                                    {label}
                                  </h3>
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                                    {report.target_company && report.target_role ? `${report.target_company} · ` : ''}
                                    {createdLabel}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-3 text-xs font-semibold">
                                <Link
                                  to={reportPath}
                                  aria-busy={navigatingPath === reportPath}
                                  onClick={(e) => handleNavigate(e, reportPath)}
                                  onMouseEnter={prefetchReport}
                                  onFocus={prefetchReport}
                                  className="text-slate-500 hover:text-slate-900 hover:underline dark:text-zinc-400 dark:hover:text-white"
                                >
                                  <span>Report</span>{' '}
                                  <span className="sr-only">for {label}</span>
                                </Link>
                                {resumeEditorAvailable && (
                                  <Link
                                    to={improvePath}
                                    aria-busy={navigatingPath === improvePath}
                                    onClick={(e) => handleNavigate(e, improvePath)}
                                    onMouseEnter={prefetchResumeEditor}
                                    onFocus={prefetchResumeEditor}
                                    className="group/fix inline-flex items-center gap-1 text-brand-700 hover:underline dark:text-brand-400"
                                  >
                                    <span>Fix</span>{' '}
                                    <span className="sr-only">gaps for {label}</span>
                                    <ArrowRight className="h-3 w-3 transition-transform duration-150 group-hover/fix:translate-x-0.5" aria-hidden="true" />
                                  </Link>
                                )}
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    ) : (
                      <div className="border-t border-slate-200/80 pt-5 dark:border-zinc-800">
                        <p className="text-sm text-slate-600 dark:text-zinc-400">
                          No job checks yet. Compare your resume against any job description to spot blockers and 1-click Vault fixes.
                        </p>
                        <Link
                          to="/analyze"
                          className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                        >
                          <span>Analyze your first job</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    )}
                  </div>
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
