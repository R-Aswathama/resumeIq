import { useEffect, useState } from 'react'
import { ArrowRight, BarChart3, ClipboardCheck, FilePlus2, FileText, LayoutTemplate, Lock, Mail, RefreshCw, ScanSearch, Send, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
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
  theme: 'brand' | 'indigo' | 'violet' | 'rose' | 'emerald' | 'blue' | 'purple'
  className?: string
}

const ACTION_THEME_CLASSES: Record<string, { text: string; hover: string }> = {
  blue: {
    text: 'text-blue-600 dark:text-blue-400',
    hover: 'group-hover:text-blue-700 dark:group-hover:text-blue-300',
  },
  purple: {
    text: 'text-purple-600 dark:text-purple-400',
    hover: 'group-hover:text-purple-700 dark:group-hover:text-purple-300',
  },
  rose: {
    text: 'text-rose-600 dark:text-rose-400',
    hover: 'group-hover:text-rose-700 dark:group-hover:text-rose-300',
  },
  emerald: {
    text: 'text-emerald-600 dark:text-emerald-400',
    hover: 'group-hover:text-emerald-700 dark:group-hover:text-emerald-300',
  },
  brand: {
    text: 'text-blue-600 dark:text-blue-400',
    hover: 'group-hover:text-blue-700 dark:group-hover:text-blue-300',
  },
  indigo: {
    text: 'text-purple-600 dark:text-purple-400',
    hover: 'group-hover:text-purple-700 dark:group-hover:text-purple-300',
  },
  violet: {
    text: 'text-purple-600 dark:text-purple-400',
    hover: 'group-hover:text-purple-700 dark:group-hover:text-purple-300',
  },
}

function LiquidActionButton({
  isNavigating,
  defaultText,
  loadingText,
  theme,
  className = '',
}: LiquidActionButtonProps) {
  const themeStyle = ACTION_THEME_CLASSES[theme] ?? ACTION_THEME_CLASSES.blue

  if (isNavigating) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2 pt-2 text-sm font-semibold ${themeStyle.text} ${className}`}
      >
        <span className="h-2 w-2 rounded-full bg-current animate-pulse" aria-hidden="true" />
        <span>{loadingText}</span>
      </div>
    )
  }

  return (
    <div
      className={`inline-flex items-center gap-1.5 pt-2 text-sm font-semibold transition-colors duration-150 ${themeStyle.text} ${themeStyle.hover} ${className}`}
    >
      <span>{defaultText}</span>
      <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1" />
    </div>
  )
}

export default function HomePage() {
  const { user, status } = useAuth()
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
        <div className="flex flex-col items-center justify-center min-h-[calc(100vh-140px)] -mt-4 px-4 text-center">
          <div className="mb-12 max-w-3xl">
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
              Get past the ATS.<br className="hidden sm:block" /> Land the interview.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
              Choose your path to a better application.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 w-full text-left">
            {/* Option 1: Builder */}
            <Link
              to="/resume-editor/guest"
              aria-label="Build a Resume"
              aria-busy={navigatingPath === '/resume-editor/guest'}
              onClick={(e) => handleNavigate(e, '/resume-editor/guest')}
              onMouseEnter={prefetchResumeEditor}
              onFocus={prefetchResumeEditor}
              className={`group p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-blue-400 dark:hover:border-blue-500 transition-colors flex flex-col h-full ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/resume-editor/guest' ? 'ring-2 ring-blue-500/70' : ''
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/60 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4 transition-colors">
                <FilePlus2 className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Resume Builder</h2>
              <p className="text-slate-600 dark:text-slate-400 mb-6 flex-1 text-sm leading-relaxed">
                Create a professional, ATS-friendly resume from scratch.
              </p>
              <LiquidActionButton
                isNavigating={navigatingPath === '/resume-editor/guest'}
                defaultText="Build Resume"
                loadingText="Opening Resume Builder..."
                theme="blue"
              />
            </Link>

            {/* Option 2: Analyzer */}
            <Link
              to="/analyze"
              aria-label="Analyze Resume"
              aria-busy={navigatingPath === '/analyze'}
              onClick={(e) => handleNavigate(e, '/analyze')}
              className={`group p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-purple-400 dark:hover:border-purple-500 transition-colors flex flex-col h-full ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/analyze' ? 'ring-2 ring-purple-500/70' : ''
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-100 dark:border-purple-900/60 text-purple-600 dark:text-purple-400 flex items-center justify-center mb-4 transition-colors">
                <ScanSearch className="h-6 w-6" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Resume Analysis</h2>
              <p className="text-slate-600 dark:text-slate-400 mb-6 flex-1 text-sm leading-relaxed">
                Discover skill gaps and improve your job match.
              </p>
              <LiquidActionButton
                isNavigating={navigatingPath === '/analyze'}
                defaultText="Analyze Resume"
                loadingText="Opening Analyzer..."
                theme="purple"
              />
            </Link>

            {/* Option 3: Cover Letter */}
            <Link
              to="/cover-letter"
              aria-label="Write Cover Letter"
              aria-busy={navigatingPath === '/cover-letter'}
              onClick={(e) => handleNavigate(e, '/cover-letter')}
              onMouseEnter={prefetchCoverLetter}
              onFocus={prefetchCoverLetter}
              className={`group p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-rose-400 dark:hover:border-rose-500 transition-colors flex flex-col h-full ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/cover-letter' ? 'ring-2 ring-rose-500/70' : ''
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-100 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mb-4 transition-colors">
                <Mail className="h-6 w-6" />
              </div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Cover Letter</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <Lock className="h-3 w-3" /> Sign in
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 mb-6 flex-1 text-sm leading-relaxed">
                Generate tailored cover letters for each opportunity.
              </p>
              <LiquidActionButton
                isNavigating={navigatingPath === '/cover-letter'}
                defaultText="Create Letter"
                loadingText="Opening Cover Letter..."
                theme="rose"
              />
            </Link>

            {/* Option 4: Recruiter Outreach */}
            <Link
              to="/outreach"
              aria-label="Recruiter Outreach"
              aria-busy={navigatingPath === '/outreach'}
              onClick={(e) => handleNavigate(e, '/outreach')}
              onMouseEnter={prefetchOutreach}
              onFocus={prefetchOutreach}
              className={`group p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-emerald-400 dark:hover:border-emerald-500 transition-colors flex flex-col h-full ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/outreach' ? 'ring-2 ring-emerald-500/70' : ''
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4 transition-colors">
                <Send className="h-6 w-6" />
              </div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">Recruiter Outreach</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <Lock className="h-3 w-3" /> Sign in
                </span>
              </div>
              <p className="text-slate-600 dark:text-slate-400 mb-6 flex-1 text-sm leading-relaxed">
                Write personalized messages to recruiters and hiring managers.
              </p>
              <LiquidActionButton
                isNavigating={navigatingPath === '/outreach'}
                defaultText="Start Outreach"
                loadingText="Opening Outreach..."
                theme="emerald"
              />
            </Link>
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
                  aria-label="Build a Resume"
                  aria-busy={navigatingPath === '/resume-editor/new'}
                  onClick={(e) => handleNavigate(e, '/resume-editor/new')}
                  onMouseEnter={prefetchResumeEditorNew}
                  onFocus={prefetchResumeEditorNew}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs transition-colors hover:border-blue-400 dark:hover:border-blue-500 ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/resume-editor/new' ? 'ring-2 ring-blue-500/70' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-100 dark:border-blue-900/60 text-blue-600 dark:text-blue-400">
                        <FilePlus2 className="h-6 w-6" />
                      </div>
                      <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 px-2.5 py-0.5 text-xs font-semibold text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60">
                        Resume Builder
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                      Resume Builder
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Create a professional, ATS-friendly resume from scratch.
                    </p>
                  </div>
                  <LiquidActionButton
                    isNavigating={navigatingPath === '/resume-editor/new'}
                    defaultText="Build Resume"
                    loadingText="Opening Resume Builder..."
                    theme="blue"
                    className="mt-6"
                  />
                </Link>

                {/* Option 2: Analyzer */}
                <Link
                  to="/analyze"
                  aria-label="Analyze Resume"
                  aria-busy={navigatingPath === '/analyze'}
                  onClick={(e) => handleNavigate(e, '/analyze')}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs transition-colors hover:border-purple-400 dark:hover:border-purple-500 ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/analyze' ? 'ring-2 ring-purple-500/70' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50 dark:bg-purple-950/60 border border-purple-100 dark:border-purple-900/60 text-purple-600 dark:text-purple-400">
                        <ScanSearch className="h-6 w-6" />
                      </div>
                      <span className="rounded-full bg-purple-50 dark:bg-purple-950/60 px-2.5 py-0.5 text-xs font-semibold text-purple-700 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60">
                        Job Fit Match
                      </span>
                    </div>
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-purple-600 dark:group-hover:text-purple-400 transition-colors">
                      Resume Analysis
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Discover skill gaps and improve your job match.
                    </p>
                  </div>
                  <LiquidActionButton
                    isNavigating={navigatingPath === '/analyze'}
                    defaultText="Analyze Resume"
                    loadingText="Opening Analyzer..."
                    theme="purple"
                    className="mt-6"
                  />
                </Link>

                {/* Option 3: Cover Letter */}
                {status?.cover_letter_available && (
                  <Link
                    to="/cover-letter"
                    aria-label="Write a Cover Letter"
                    aria-busy={navigatingPath === '/cover-letter'}
                    onClick={(e) => handleNavigate(e, '/cover-letter')}
                    onMouseEnter={prefetchCoverLetter}
                    onFocus={prefetchCoverLetter}
                    className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs transition-colors hover:border-rose-400 dark:hover:border-rose-500 ${
                      navigatingPath ? 'pointer-events-none' : ''
                    } ${
                      navigatingPath === '/cover-letter' ? 'ring-2 ring-rose-500/70' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-4 mb-5">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-100 dark:border-rose-900/60 text-rose-600 dark:text-rose-400">
                          <Mail className="h-6 w-6" />
                        </div>
                        <span className="rounded-full bg-rose-50 dark:bg-rose-950/60 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60">
                          Cover Letter
                        </span>
                      </div>
                      <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors">
                        Cover Letter
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                        Generate tailored cover letters for each opportunity.
                      </p>
                    </div>
                    <LiquidActionButton
                      isNavigating={navigatingPath === '/cover-letter'}
                      defaultText="Create Letter"
                      loadingText="Opening Cover Letter..."
                      theme="rose"
                      className="mt-6"
                    />
                  </Link>
                )}

                {/* Option 4: Recruiter Outreach */}
                <Link
                  to="/outreach"
                  aria-label="Recruiter Outreach"
                  aria-busy={navigatingPath === '/outreach'}
                  onClick={(e) => handleNavigate(e, '/outreach')}
                  onMouseEnter={prefetchOutreach}
                  onFocus={prefetchOutreach}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-7 shadow-xs transition-colors hover:border-emerald-400 dark:hover:border-emerald-500 ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/outreach' ? 'ring-2 ring-emerald-500/70' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-5">
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400">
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
                      Write personalized messages to recruiters and hiring managers.
                    </p>
                  </div>
                  <LiquidActionButton
                    isNavigating={navigatingPath === '/outreach'}
                    defaultText="Start Outreach"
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
