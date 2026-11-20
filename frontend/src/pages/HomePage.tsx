import { useEffect, useState } from 'react'
import { ArrowRight, BarChart3, ClipboardCheck, FilePlus2, FileText, LayoutTemplate, Lock, Mail, RefreshCw, ScanSearch, Send, Target } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { getManualResumes, getOwnedReports } from '../api/client'
import type { ManualResumeSummary, ReportSummary } from '../types'

function reportLabel(report: ReportSummary): string {
  return report.target_role || report.target_company || report.candidate_name || 'Readiness report'
}

function WorkspaceLoading() {
  return (
    <section role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Loading your workspace</span>
      <div className="grid gap-8 lg:grid-cols-2">
        {[0, 1].map((section) => (
          <div key={section} className="animate-pulse">
            <div className="h-6 w-36 rounded bg-slate-200" />
            <div className="mt-4 grid gap-3">
              {[0, 1].map((item) => (
                <div key={item} className="h-24 rounded-lg border border-slate-200 bg-white p-4">
                  <div className="h-4 w-2/3 rounded bg-slate-200" />
                  <div className="mt-3 h-3 w-1/2 rounded bg-slate-100" />
                </div>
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
      ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-800'
      : 'bg-slate-900 hover:bg-brand-600 text-white dark:bg-white dark:text-slate-900 dark:hover:bg-brand-400'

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
      iconBox: 'bg-sky-50 border-sky-200/70 text-brand-700 dark:bg-brand-950/60 dark:border-brand-800 dark:text-brand-400',
      hoverBorder: 'hover:border-slate-300 dark:hover:border-slate-700',
      ring: 'ring-2 ring-brand-500/70',
      titleHover: 'group-hover:text-brand-700 dark:group-hover:text-brand-300',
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
      iconBox: 'bg-slate-100 border-slate-200 text-slate-800 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200',
      hoverBorder: 'hover:border-slate-300 dark:hover:border-slate-700',
      ring: 'ring-2 ring-slate-500/70',
      titleHover: 'group-hover:text-brand-700 dark:group-hover:text-brand-300',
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
      iconBox: 'bg-rose-50 border-rose-200/70 text-rose-700 dark:bg-rose-950/50 dark:border-rose-900 dark:text-rose-300',
      hoverBorder: 'hover:border-slate-300 dark:hover:border-slate-700',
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
      iconBox: 'bg-emerald-50 border-emerald-200/70 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-900 dark:text-emerald-300',
      hoverBorder: 'hover:border-slate-300 dark:hover:border-slate-700',
      ring: 'ring-2 ring-emerald-500/70',
      titleHover: 'group-hover:text-emerald-700 dark:group-hover:text-emerald-300',
    },
  },
]

function StudioShowcaseFrame() {
  return (
    <div
      aria-hidden="true"
      className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-100 via-sky-50/80 to-emerald-50/60 px-5 pt-6 sm:px-10 sm:pt-10 ring-1 ring-inset ring-slate-900/10 dark:from-slate-800/80 dark:via-slate-900 dark:to-brand-950/40 dark:ring-white/10"
    >
      <div className="overflow-hidden rounded-t-2xl border border-b-0 border-slate-200/90 bg-white shadow-2xl shadow-slate-900/10 dark:border-slate-700/80 dark:bg-slate-950 dark:shadow-none">
        <div className="flex items-center justify-between border-b border-slate-200/80 bg-slate-50/80 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </span>
            <span className="ml-2 text-xs font-medium text-slate-600 dark:text-slate-300">
              TryResumeIQ Studio · Senior Backend Engineer
            </span>
          </div>
          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200/80 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800">
            ATS fit 89%
          </span>
        </div>

        <div className="grid md:grid-cols-12">
          <div className="hidden sm:flex sm:col-span-4 lg:col-span-3 flex-col gap-1 border-r border-slate-100 bg-slate-50/40 p-3 text-left text-xs dark:border-slate-800/80 dark:bg-slate-900/40">
            <span className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Sections</span>
            {['Contact', 'Summary', 'Experience', 'Projects', 'Skills', 'Education'].map((section) => (
              <span
                key={section}
                className={`rounded-lg px-2.5 py-1.5 ${
                  section === 'Experience'
                    ? 'bg-white font-semibold text-slate-900 shadow-sm ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-white dark:ring-slate-700'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {section}
              </span>
            ))}
          </div>

          <div className="sm:col-span-8 md:col-span-5 p-4 sm:p-5 text-left">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">Evidence-based suggestion</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Experience · Bullet #1</div>
              </div>
              <span className="rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-white dark:bg-white dark:text-slate-900">
                Apply edit
              </span>
            </div>

            <div className="mt-3 space-y-2.5 text-xs">
              <div className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-slate-500 dark:bg-slate-900/70 dark:text-slate-400">
                <span className="mt-0.5 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">Before</span>
                <span className="leading-relaxed">Worked on backend APIs and improved database queries for dashboard.</span>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-emerald-50/60 p-3 text-slate-900 ring-1 ring-emerald-200/70 dark:bg-emerald-950/20 dark:text-slate-100 dark:ring-emerald-900/60">
                <span className="mt-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">After</span>
                <span className="leading-relaxed font-medium">Redesigned PostgreSQL indexing and Go API caching, cutting p95 dashboard latency from 620ms to 140ms.</span>
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100 text-xs dark:divide-slate-800/80 dark:border-slate-800">
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">PostgreSQL performance tuning</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">Verified</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">Distributed job queues</span>
                <span className="font-semibold text-emerald-700 dark:text-emerald-400">Matched</span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">Kubernetes operators</span>
                <span className="font-semibold text-amber-700 dark:text-amber-400">1 gap flagged</span>
              </div>
            </div>
          </div>

          <div className="hidden md:block md:col-span-4 border-l border-slate-100 bg-slate-50/70 p-5 text-left dark:border-slate-800/80 dark:bg-slate-900/50">
            <div className="rounded-lg border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-950">
              <div className="border-b border-slate-200 pb-2 dark:border-slate-800">
                <div className="text-xs font-bold uppercase tracking-wide text-slate-900 dark:text-white">Alex Rivera</div>
                <div className="mt-0.5 text-[10px] text-slate-500">alex@example.com · github.com/arivera</div>
              </div>
              <div className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">Experience</div>
              <div className="mt-1 text-[11px] font-semibold text-slate-900 dark:text-white">Senior Backend Engineer</div>
              <ul className="mt-1 space-y-1 text-[10px] leading-snug text-slate-600 dark:text-slate-400">
                <li>• Redesigned PostgreSQL indexing and Go API caching, cutting p95 latency 77%.</li>
                <li>• Scaled idempotent queue workers to 40k daily RPS with 99.98% SLA.</li>
              </ul>
              <div className="mt-2.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">Skills</div>
              <div className="mt-1 text-[10px] text-slate-600 dark:text-slate-400">Go, Python, PostgreSQL, Redis, Docker</div>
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
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [workspaceError, setWorkspaceError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [navigatingPath, setNavigatingPath] = useState<string | null>(null)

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
  const editorPath = user
    ? '/resume-editor'
    : `/login?next=${encodeURIComponent('/resume-editor')}`
  const newResumePath = user
    ? '/resume-editor/new'
    : `/login?next=${encodeURIComponent('/resume-editor/new')}`
  const builderPath = user ? newResumePath : '/resume-editor/guest'

  const authPath = (path: string) => (user ? path : `/login?next=${encodeURIComponent(path)}`)
  const toolkitCards = [
    { key: 'analyze', show: true, Icon: ScanSearch, title: 'Job-fit analysis', body: 'Score your resume against a real job description and see ATS fit, missing skills, and next steps.', href: '/analyze', cta: 'Analyze a resume' },
    { key: 'build', show: !!status?.resume_editor_available, Icon: FilePlus2, title: 'Guided resume builder', body: 'Write a clean, conventional resume section by section, with an exact one- or two-page PDF preview.', href: builderPath, cta: 'Start building' },
    { key: 'tailor', show: !!status?.resume_editor_available, Icon: Target, title: 'Tailor to a job', body: 'Paste a job link to get ATS keyword guidance and section-by-section placement tips.', href: authPath('/resume-editor'), cta: 'Tailor a resume' },
    { key: 'review', show: !!status?.resume_editor_available, Icon: ClipboardCheck, title: 'Review my resume', body: 'Get a job-agnostic quality and structure review, with fixes you can apply inline.', href: authPath('/resume-editor'), cta: 'Review a resume' },
    { key: 'cover-letter', show: !!status?.cover_letter_available, Icon: Mail, title: 'Cover letter', body: 'Generate a tailored cover letter from your resume and a job description in seconds.', href: '/cover-letter', cta: 'Write a cover letter' },
    { key: 'outreach', show: true, Icon: Send, title: 'Recruiter outreach', body: 'Generate high-converting LinkedIn connection notes (< 300 chars) and cold emails.', href: '/outreach', cta: 'Draft outreach kit' },
    { key: 'templates', show: !!(status?.resume_template_gallery_available || status?.resume_style_panel_available), Icon: LayoutTemplate, title: 'Templates & style', body: 'Switch between ATS-safe templates and adjust bounded styling without breaking your layout.', href: authPath('/resume-editor'), cta: 'Browse templates' },
  ].filter((card) => card.show)

  const toolkit = toolkitCards.length > 0 && (
    <section aria-labelledby="toolkit-heading" className="grid gap-6">
      <div>
        <h2 id="toolkit-heading" className="text-2xl font-semibold text-slate-900 dark:text-white">Your resume toolkit</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Every step from analysis to a polished, job-ready application: pick up any tool.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {toolkitCards.map(({ key, Icon, title, body, href, cta }) => {
          const cardClass = `group card flex h-full flex-col border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80 p-5 transition-[transform,box-shadow,border-color] duration-150 ease-out hover:border-brand-300 hover:shadow-md active:scale-[0.98] dark:hover:border-brand-700 ${navigatingPath ? 'pointer-events-none' : ''}`
          const inner = (
            <>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-950/60 dark:text-brand-400">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-semibold text-slate-900 group-hover:text-brand-600 dark:text-white dark:group-hover:text-brand-400">{title}</h3>
              <p className="mt-1 flex-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{body}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 group-hover:text-brand-800 dark:text-brand-400 dark:group-hover:text-brand-300">
                {cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </>
          )
          return href.startsWith('#')
            ? <a key={key} href={href} className={cardClass}>{inner}</a>
            : <Link key={key} to={href} className={cardClass}>{inner}</Link>
        })}
      </div>
    </section>
  )

  useEffect(() => {
    if (!user) {
      setResumes([])
      setReports([])
      setWorkspaceError(null)
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    setWorkspaceError(null)
    Promise.all([getManualResumes(), getOwnedReports()])
      .then(([resumesData, reportsData]) => {
        if (!active) return
        setResumes(resumesData.slice(0, 3))
        setReports(reportsData.slice(0, 3))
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

  return (
    <div className="grid gap-12">
      {!user && (
        <div className="relative py-4 sm:py-8">
          <div className="mx-auto w-full max-w-7xl px-1 sm:px-2">
            <section className="text-center">
              <div className="mx-auto max-w-3xl">
                <p className="text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                  Privacy-first · Free guest PDF · No sign-up required
                </p>
                <h1 className="mt-4 text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.06]">
                  Get past the ATS.<br className="hidden sm:block" /> Land the interview.
                </h1>
                <p className="mt-5 mx-auto max-w-2xl text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-400">
                  Edit your resume beside a live LaTeX PDF preview, or compare your current resume against any job description before applying.
                </p>
                <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('/resume-editor/guest')}
                    onMouseEnter={prefetchResumeEditor}
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-brand-600 active:scale-[0.99] dark:bg-white dark:text-slate-900 dark:hover:bg-brand-400"
                  >
                    <span>Build a resume</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/analyze')}
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 shadow-xs transition-colors duration-150 hover:border-slate-400 hover:bg-slate-50 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <span>Analyze against a job</span>
                  </button>
                </div>
              </div>

              <div className="mx-auto mt-10 max-w-6xl">
                <StudioShowcaseFrame />
              </div>
            </section>

            <section aria-label="Application tools" className="mt-12 sm:mt-14 pt-10 border-t border-slate-200/80 dark:border-slate-800/80 text-left">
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
                      className={`group flex h-full flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xs transition-[transform,border-color,box-shadow] duration-150 ease-out hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.99] motion-reduce:transform-none dark:border-slate-800 dark:bg-slate-900 ${accent.hoverBorder} ${
                        navigatingPath ? 'pointer-events-none' : ''
                      } ${active ? accent.ring : ''}`}
                    >
                      <div>
                        <div className="mb-4 flex items-center justify-between gap-3">
                          <div className={`flex h-11 w-11 items-center justify-center rounded-xl border ${accent.iconBox}`}>
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </div>
                          {requiresSignIn && (
                            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              <Lock className="h-3 w-3" aria-hidden="true" /> Sign in
                            </span>
                          )}
                        </div>
                        <h2 className={`text-lg font-bold tracking-tight text-slate-900 transition-colors dark:text-white ${accent.titleHover}`}>
                          {title}
                        </h2>
                        <p className="mt-2 mb-6 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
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
            <section className="border-y border-rose-200 bg-rose-50 px-5 py-5" role="alert">
              <h2 className="font-semibold text-rose-900">Could not load your workspace</h2>
              <p className="mt-1 text-sm text-rose-800">{workspaceError}</p>
              <button type="button" onClick={() => setReloadToken((value) => value + 1)} className="mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-rose-800 hover:text-rose-900">
                <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
              </button>
            </section>
          )}

          {!loading && !workspaceError && (
            <div className="relative">
              <section aria-label="Quick actions" className={`grid gap-6 ${status?.cover_letter_available ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
                {/* Option 1: Builder */}
                <Link
                  to="/resume-editor/new"
                  aria-busy={navigatingPath === '/resume-editor/new'}
                  onClick={(e) => handleNavigate(e, '/resume-editor/new')}
                  onMouseEnter={prefetchResumeEditorNew}
                  onFocus={prefetchResumeEditorNew}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs transition-colors hover:border-brand-400 dark:hover:border-brand-600 ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/resume-editor/new' ? 'ring-2 ring-brand-500/70' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-100 dark:border-brand-800 text-brand-600 dark:text-brand-400">
                        <FilePlus2 className="h-6 w-6" />
                      </div>
                      <span className="rounded-full bg-brand-50 dark:bg-brand-950/60 px-2.5 py-0.5 text-xs font-semibold text-brand-700 dark:text-brand-300 border border-brand-200/60 dark:border-brand-800/60">
                        Resume Builder
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                      Build a Resume
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Start from scratch or upload an existing file. Use our intelligent editor to format your experience.
                    </p>
                  </div>
                  <LiquidActionButton
                    isNavigating={navigatingPath === '/resume-editor/new'}
                    defaultText="Start Building"
                    loadingText="Opening Resume Builder..."
                    theme="brand"
                    className="mt-6"
                  />
                </Link>

                {/* Option 2: Analyzer */}
                <Link
                  to="/analyze"
                  aria-busy={navigatingPath === '/analyze'}
                  onClick={(e) => handleNavigate(e, '/analyze')}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs transition-colors hover:border-sky-400 dark:hover:border-sky-600 ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/analyze' ? 'ring-2 ring-brand-500/70' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-800 text-sky-600 dark:text-sky-400">
                        <ScanSearch className="h-6 w-6" />
                      </div>
                      <span className="rounded-full bg-sky-50 dark:bg-sky-950/60 px-2.5 py-0.5 text-xs font-semibold text-sky-700 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800/60">
                        Job Fit Match
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                      Analyze Resume
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Already have a resume? Compare it against a job description to find missing skills and ATS gaps.
                    </p>
                  </div>
                  <LiquidActionButton
                    isNavigating={navigatingPath === '/analyze'}
                    defaultText="Start Analysis"
                    loadingText="Opening Analyzer..."
                    theme="indigo"
                    className="mt-6"
                  />
                </Link>

                {/* Option 3: Cover Letter */}
                {status?.cover_letter_available && (
                  <Link
                    to="/cover-letter"
                    aria-busy={navigatingPath === '/cover-letter'}
                    onClick={(e) => handleNavigate(e, '/cover-letter')}
                    onMouseEnter={prefetchCoverLetter}
                    onFocus={prefetchCoverLetter}
                    className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs transition-colors hover:border-indigo-400 dark:hover:border-indigo-600 ${
                      navigatingPath ? 'pointer-events-none' : ''
                    } ${
                      navigatingPath === '/cover-letter' ? 'ring-2 ring-brand-500/70' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-4 mb-5">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400">
                          <Mail className="h-6 w-6" />
                        </div>
                        <span className="rounded-full bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-0.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60">
                          Cover Letter
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                        Write a Cover Letter
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                        Generate a tailored, persuasive cover letter from your resume and any job description in seconds.
                      </p>
                    </div>
                    <LiquidActionButton
                      isNavigating={navigatingPath === '/cover-letter'}
                      defaultText="Write Letter"
                      loadingText="Opening Cover Letter..."
                      theme="rose"
                      className="mt-6"
                    />
                  </Link>
                )}

                {/* Option 4: Recruiter Outreach */}
                <Link
                  to="/outreach"
                  aria-busy={navigatingPath === '/outreach'}
                  onClick={(e) => handleNavigate(e, '/outreach')}
                  onMouseEnter={prefetchOutreach}
                  onFocus={prefetchOutreach}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs transition-colors hover:border-emerald-400 dark:hover:border-emerald-600 ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/outreach' ? 'ring-2 ring-brand-500/70' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400">
                        <Send className="h-6 w-6" />
                      </div>
                      <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                        Recruiter Kit
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      Recruiter Outreach
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Generate punchy LinkedIn notes (&lt; 300 chars), InMails, and cold emails tailored to hiring managers.
                    </p>
                  </div>
                  <LiquidActionButton
                    isNavigating={navigatingPath === '/outreach'}
                    defaultText="Draft Kit"
                    loadingText="Opening Outreach..."
                    theme="emerald"
                    className="mt-6"
                  />
                </Link>
              </section>
            </div>
          )}

          {/* Your Recent Resumes */}
          {!loading && !workspaceError && resumes.length > 0 && (
            <section className="grid gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Recent resumes</h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Continue editing your latest private drafts.</p>
                </div>
                <Link to="/resume-editor" className="text-sm font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300">
                  See all →
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {resumes.map((resume) => (
                  <Link
                    key={resume.id}
                    to={`/resume/${resume.id}`}
                    aria-busy={navigatingPath === `/resume/${resume.id}`}
                    onClick={(e) => handleNavigate(e, `/resume/${resume.id}`)}
                    onMouseEnter={prefetchResumeEditor}
                    onFocus={prefetchResumeEditor}
                    className={`group card overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 transition hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-md active:scale-[0.99] ${
                      navigatingPath ? 'pointer-events-none' : ''
                    } ${
                      navigatingPath === `/resume/${resume.id}` ? 'ring-2 ring-brand-500/70 shadow-brand-500/20' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-slate-900 dark:text-white truncate group-hover:text-brand-600 dark:group-hover:text-brand-400">
                          {resume.display_name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          Updated {new Date(resume.updated_at).toLocaleDateString()}
                        </p>
                      </div>
                      <FileText className="h-5 w-5 shrink-0 text-slate-400 group-hover:text-brand-500 dark:group-hover:text-brand-400" aria-hidden="true" />
                    </div>
                    <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                      {navigatingPath === `/resume/${resume.id}` ? (
                        <span className="inline-flex items-center gap-1.5 text-brand-600 dark:text-brand-400 font-medium">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-brand-500 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-brand-600" />
                          </span>
                          Opening resume...
                        </span>
                      ) : (
                        <>
                          Continue editing <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </>
                      )}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Recent Reports */}
          {!loading && !workspaceError && reports.length > 0 && (
            <section className="grid gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Recent reports</h2>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Review your latest job-specific analyses.</p>
                </div>
                <Link to="/reports" className="text-sm font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300">
                  See all →
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {reports.map((report) => (
                  <Link
                    key={report.id}
                    to={`/report/${report.id}`}
                    aria-busy={navigatingPath === `/report/${report.id}`}
                    onClick={(e) => handleNavigate(e, `/report/${report.id}`)}
                    onMouseEnter={prefetchReport}
                    onFocus={prefetchReport}
                    className={`group card overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/80 p-4 transition hover:border-brand-300 dark:hover:border-brand-700 hover:shadow-md active:scale-[0.99] ${
                      navigatingPath ? 'pointer-events-none' : ''
                    } ${
                      navigatingPath === `/report/${report.id}` ? 'ring-2 ring-sky-500/70 shadow-sky-500/20' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-slate-900 dark:text-white truncate group-hover:text-brand-600 dark:group-hover:text-brand-400">
                          {reportLabel(report)}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                          {report.target_company && report.target_role ? `${report.target_company} · ` : ''}
                          {new Date(report.created_at).toLocaleDateString()}
                        </p>
                        <p className="mt-3 inline-flex rounded-md border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 px-2 py-1 text-xs font-semibold text-brand-700 dark:text-brand-300">
                          {report.overall_match != null ? `${report.overall_match}% match` : 'Analysis pending'}
                        </p>
                      </div>
                      <BarChart3 className="h-5 w-5 shrink-0 text-slate-400 group-hover:text-brand-500 dark:group-hover:text-brand-400" aria-hidden="true" />
                    </div>
                    <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 group-hover:text-brand-700 dark:group-hover:text-brand-300">
                      {navigatingPath === `/report/${report.id}` ? (
                        <span className="inline-flex items-center gap-1.5 text-sky-600 dark:text-sky-400 font-medium">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-500 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-sky-600" />
                          </span>
                          Opening report...
                        </span>
                      ) : (
                        <>
                          Open report <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </>
                      )}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}


          {toolkit}
        </>
      )}

    </div>
  )
}
