import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BarChart3, FileEdit, Loader2, Lock, Mail, ScanSearch, Send, ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'

import { ANALYZE_LABEL, writingTools } from '../routes'

const screens = {
  analyzer: {
    label: ANALYZE_LABEL, icon: ScanSearch, title: 'Sign in to analyze your resume',
    description: 'Compare your resume with a job posting. Review suggested edits and their source excerpts when available.',
  },
  letter: {
    label: writingTools.coverLetter.label, icon: Mail, title: 'Sign in to write a cover letter',
    description: 'Write a letter for a specific opening using experience from your resume.',
  },
  outreach: {
    label: writingTools.outreach.label, icon: Send, title: 'Sign in for recruiter outreach',
    description: 'Draft a LinkedIn note, InMail or email using your resume and the job description.',
  },
  editor: {
    label: 'Resume Builder', icon: FileEdit, title: 'Sign in to open this resume',
    description: 'Your drafts and saved versions stay with your account.',
  },
  reports: {
    label: 'Readiness reports', icon: BarChart3, title: 'Sign in to view your reports',
    description: 'Open your saved analyses and review the recommendations for each role.',
  },
  account: {
    label: 'Account settings', icon: ShieldCheck, title: 'Sign in to manage your account',
    description: 'Manage your private TryResumeIQ data and account settings.',
  },
  vault: {
    label: 'Career Vault', icon: ShieldCheck, title: 'Sign in to open Career Vault',
    description: 'Keep your achievements, notes, and coding profiles together.',
  },
  saved: {
    label: 'Workspace', icon: FileEdit, title: 'Sign in to open your saved work',
    description: 'Pick up a resume or revisit a job report from your account.',
  },
  workspace: {
    label: 'TryResumeIQ', icon: Lock, title: 'Sign in to TryResumeIQ',
    description: 'Access your saved resumes and readiness reports in your private workspace.',
  },
}

function screenFor(path: string): keyof typeof screens {
  if (path === '/vault') return 'vault'
  if (path === '/dashboard' || path === '/resume-editor') return 'saved'
  if (path === '/analyze') return 'analyzer'
  if (path === '/cover-letter') return 'letter'
  if (path === '/outreach') return 'outreach'
  if (path.startsWith('/resume-editor') || path.startsWith('/resume/') || /^\/report\/[^/]+\/resume$/.test(path)) return 'editor'
  if (path === '/reports' || path.startsWith('/report/')) return 'reports'
  if (path === '/account' || path === '/settings') return 'account'
  return 'workspace'
}

function AnalyzerPreview() {
  return (
    <>
      <h2 className="border-b border-border-theme pb-3 text-lg font-semibold text-content-primary">
        Quantify a bullet using a project note
      </h2>
      <p className="text-sm text-content-secondary"><strong>Job requirement</strong> · Redis caching and rate limiting.</p>
      <blockquote className="border-l-2 border-brand-500 pl-4 text-sm leading-relaxed text-content-secondary">
        <p className="mb-1 font-semibold text-content-primary">Fictional project note</p>
        “I designed a Redis sliding-window rate limiter. In burst tests it handled 12,000 requests per second with p99 latency below 4 ms.”
      </blockquote>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/50 p-3.5">
          <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">Current resume line</div>
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            Built backend APIs and improved database queries during internship.
          </p>
        </div>
        <div className="rounded-lg border border-brand-200 dark:border-brand-800/60 bg-brand-50/50 dark:bg-brand-950/25 p-3.5">
          <div className="text-xs font-semibold text-brand-900 dark:text-brand-200 mb-1">
            Suggested rewrite (from Vault)
          </div>
          <p className="text-sm font-medium text-slate-900 dark:text-zinc-100">
            Designed a Redis sliding-window rate limiter handling 12,000 req/s with sub-4ms p99 latency under burst load.
          </p>
        </div>
      </div>
    </>
  )
}

const writingExamples = {
  letter: {
    title: 'Example cover letter excerpt',
    text: 'In my last internship, I cut the nightly billing check from 40 minutes to 12 by batching database queries. I’d bring that same approach to the payment tools your platform team maintains.',
  },
  outreach: {
    title: 'Example LinkedIn note',
    text: 'Hi Maya, I saw the platform engineer opening on your payments team. I recently cut a nightly billing check from 40 minutes to 12. Would you be open to a quick chat about the role?',
  },
}

export default function SignInPanel({ nextPath, error, heading, disabled = false }: { nextPath: string; error?: string; heading?: string; disabled?: boolean }) {
  const { signIn, status } = useAuth()
  const [connecting, setConnecting] = useState(false)
  const [destination] = nextPath.split('#')
  const [pathname, query] = destination.split('?')
  const path = pathname.replace(/\/+$/, '') || '/'
  const kind = path === '/dashboard' && new URLSearchParams(query).get('view') === 'reports' ? 'reports' : screenFor(path)
  const { icon: Icon, title, label, description } = screens[kind]
  const example = kind === 'letter' || kind === 'outreach' ? writingExamples[kind] : null
  const hasPreview = kind === 'analyzer' || Boolean(example)

  return (
    <div className={`mx-auto grid w-full items-center gap-8 py-6 ${hasPreview ? 'max-w-6xl lg:grid-cols-2' : 'max-w-xl'}`}>
      <section className="min-w-0 rounded-2xl border border-border-theme bg-surface p-7 shadow-xs sm:p-8">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 dark:border-brand-800/70 dark:bg-brand-950/40 dark:text-brand-300">
          <Icon className="size-3.5" aria-hidden="true" />{label}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-content-primary sm:text-3xl">{heading ?? title}</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-content-secondary sm:text-base">{description}</p>
        {error && <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        <button type="button" disabled={disabled || status?.sign_in_available === false || connecting} onClick={() => { setConnecting(true); signIn(nextPath) }}
          className="btn-primary mt-6 min-h-12 w-full text-sm">
          {connecting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
          {disabled || status?.sign_in_available === false ? 'Sign-in unavailable' : connecting ? 'Connecting securely…' : 'Continue to sign in'}
          {!connecting && <ArrowRight className="size-4" aria-hidden="true" />}
        </button>
        {hasPreview && <details className="mt-4 text-sm text-content-secondary lg:hidden">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">Example output</summary>
          <div className="space-y-4 py-2">{example ? <blockquote>{example.text}</blockquote> : <AnalyzerPreview />}</div>
        </details>}
        <div className="mt-5 border-t border-border-theme pt-4 text-sm text-content-secondary">
          <span>Need a resume? <Link to="/resume-editor/guest" className="font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-400">Build one free from scratch</Link></span>
        </div>
      </section>
      {hasPreview && <aside aria-label={example?.title ?? 'Sample analysis output preview'} className="hidden min-w-0 space-y-4 lg:block rounded-2xl border border-border-theme bg-surface p-6 shadow-xs">
        {example ? <>
          <h2 className="border-b border-border-theme pb-3 text-base font-semibold text-content-primary">{example.title}</h2>
          <blockquote className="rounded-lg border border-border-theme bg-surface-subtle p-4 text-sm leading-relaxed text-content-secondary">{example.text}</blockquote>
        </> : <AnalyzerPreview />}
      </aside>}
    </div>
  )
}
