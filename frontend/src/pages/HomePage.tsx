import { useEffect, useState } from 'react'
import { ArrowRight, FilePlus2, Lock, Mail, ScanSearch, Send } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'

const prefetchResumeEditor = () => {
  void import('./ResumeEditorPage').catch(() => {})
}
const prefetchCoverLetter = () => {
  void import('./CoverLetterPage').catch(() => {})
}
const prefetchOutreach = () => {
  void import('./OutreachPage').catch(() => {})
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
    to: ANALYZE_PATH,
    title: 'Analyze Resume',
    description: 'Compare your resume against a job description to spot missing skills and ATS gaps.',
    buttonText: 'Start Analysis',
    loadingText: 'Opening Analyzer...',
    buttonTheme: 'indigo',
    primaryGuestAction: true,
    requiresSignIn: true,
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
  const navigate = useNavigate()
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

  return (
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
                onClick={() => navigate(ANALYZE_PATH)}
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
  )
}
