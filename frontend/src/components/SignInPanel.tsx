import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BarChart3, CheckCircle2, FileEdit, Loader2, Lock, Mail, ScanSearch, Send, ShieldCheck } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'

const workspaceBenefits = [
  'Save resumes and readiness reports to your account.',
  'Continue your work from any signed-in session.',
  'Choose when to share a report and revoke access at any time.',
]

const screens = {
  analyzer: {
    label: 'AI Resume Analyzer', icon: ScanSearch, title: 'Sign in to analyze your resume',
    description: 'Compare your resume against any job description for ATS keyword fit, missing skills, and evidence-backed rewrites grounded in your Career Vault.',
    benefits: ['Top 3 high-impact fixes paired with exact job-description quotes and before/after diffs.',
      'Automatic Career Vault matching that surfaces verified metrics missing from your draft.',
      'One-click accept into the Resume Builder and private report tracking.'],
  },
  letter: {
    label: 'Cover Letter Studio', icon: Mail, title: 'Sign in to write a cover letter',
    description: 'Write a letter for a specific opening using experience from your resume.',
    benefits: ['Start with a saved resume or an analysis report.', 'Edit the draft to emphasize the experience that fits the role.', 'Copy the letter or download it as a PDF or Word document.'],
  },
  outreach: {
    label: 'Recruiter Outreach Studio', icon: Send, title: 'Sign in for Recruiter Outreach',
    description: 'Draft a LinkedIn note, InMail or email using your resume and the job description.',
    benefits: ['Choose who you’re writing to.', 'Review and edit a message for each channel.', 'Copy your message or open an email draft in Gmail.'],
  },
  editor: {
    label: 'Resume Builder', icon: FileEdit, title: 'Sign in to improve your resume',
    description: 'Your drafts and saved versions stay with your account.',
    benefits: ['Save drafts and continue editing later.', 'Review suggested changes for your target role.', 'Download your finished resume as a PDF.'],
  },
  reports: {
    label: 'Readiness reports', icon: BarChart3, title: 'Sign in to view your reports',
    description: 'Open your saved analyses and review the recommendations for each role.',
    benefits: ['Revisit your private readiness reports.', 'Continue from report-specific resume suggestions.', 'Create and revoke share links.'],
  },
  account: {
    label: 'Account settings', icon: ShieldCheck, title: 'Sign in to manage your account',
    description: 'Manage your private TryResumeIQ data and account settings.', benefits: workspaceBenefits,
  },
  workspace: {
    label: 'TryResumeIQ', icon: Lock, title: 'Sign in to TryResumeIQ',
    description: 'Access your saved resumes and readiness reports in your private workspace.', benefits: workspaceBenefits,
  },
}

function screenFor(path: string): keyof typeof screens {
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
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">Sample High-Impact Fix</div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
            Quantify vague bullet with verified Career Vault proof
          </h2>
        </div>
        <div className="text-right shrink-0">
          <div className="text-[11px] text-slate-500 dark:text-zinc-400">ATS Fit</div>
          <div className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">
            84<span className="text-xs font-normal text-slate-500">/100</span>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/60 p-3 text-xs text-slate-700 dark:text-zinc-300">
        <span className="font-semibold text-slate-900 dark:text-white">JD requirement:</span>{' '}
        "Familiarity with Redis caching, rate limiting, and distributed systems."
      </div>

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

export default function SignInPanel({ nextPath, error }: { nextPath: string; error?: string }) {
  const { signIn } = useAuth()
  const [connecting, setConnecting] = useState(false)
  const kind = screenFor(nextPath.split(/[?#]/, 1)[0])
  const { icon: Icon, title, label, description, benefits } = screens[kind]
  const example = kind === 'letter' || kind === 'outreach' ? writingExamples[kind] : null
  const hasPreview = kind === 'analyzer' || Boolean(example)

  return (
    <div className={`mx-auto grid w-full items-center gap-8 py-6 ${hasPreview ? 'max-w-6xl lg:grid-cols-2' : 'max-w-xl'}`}>
      <section className="min-w-0 rounded-2xl border border-border-theme bg-surface p-7 shadow-xs sm:p-8">
        <div className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 dark:border-brand-800/70 dark:bg-brand-950/40 dark:text-brand-300">
          <Icon className="size-3.5" aria-hidden="true" />{label}
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-content-primary sm:text-3xl">{title}</h1>
        <p className="mt-2.5 text-sm leading-relaxed text-content-secondary sm:text-base">{description}</p>
        <div className="mt-5 rounded-xl border border-border-theme bg-surface-subtle p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-content-secondary">What you get</h2>
          <ul className="mt-3 space-y-2.5">
            {benefits.map(benefit => <li key={benefit} className="flex items-start gap-2.5 text-sm leading-snug text-content-secondary">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />{benefit}
            </li>)}
          </ul>
        </div>
        {error && <p role="alert" className="mt-4 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        <button type="button" disabled={connecting} onClick={() => { setConnecting(true); signIn(nextPath) }}
          className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-70">
          {connecting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Lock className="size-4" aria-hidden="true" />}
          {connecting ? 'Connecting securely…' : 'Continue to sign in'}
          {!connecting && <ArrowRight className="size-4" aria-hidden="true" />}
        </button>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-content-secondary">
          <span>Need a resume? <Link to="/resume-editor/guest" className="font-semibold text-brand-700 underline underline-offset-2 dark:text-brand-400">Build one free from scratch</Link></span>
          <span className="inline-flex items-center gap-1"><ShieldCheck className="size-3.5" aria-hidden="true" /> Private workspace</span>
        </div>
      </section>
      {hasPreview && <aside aria-label={example?.title ?? 'Sample analysis output preview'} className="min-w-0 space-y-4 rounded-2xl border border-border-theme bg-surface p-6 shadow-xs">
        {example ? <>
          <h2 className="border-b border-border-theme pb-3 text-base font-semibold text-content-primary">{example.title}</h2>
          <blockquote className="rounded-lg border border-border-theme bg-surface-subtle p-4 text-sm leading-relaxed text-content-secondary">{example.text}</blockquote>
        </> : <AnalyzerPreview />}
      </aside>}
    </div>
  )
}
