import { useEffect, useState } from 'react'
import { ArrowRight, BarChart3, ClipboardCheck, FilePlus2, FileText, LayoutTemplate, Mail, RefreshCw, ScanSearch, Send, Sparkles, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useAuth } from '../auth/AuthContext'
import { getManualResumes, getOwnedReports } from '../api/client'
import { BrandMark } from '../components/BrandLogo'
import type { ManualResumeSummary, ReportSummary } from '../types'

const FEATURES = [
  { icon: '01', title: 'Job-specific match', body: 'See how your resume, experience, and skills align with the role you actually want.' },
  { icon: '02', title: 'Gaps and roadmap', body: 'Find the missing skills and projects that matter, with credible resources to close the gaps.' },
  { icon: '03', title: 'Evidence-based improvements', body: 'Review grounded resume suggestions before choosing what belongs in your document.' },
  { icon: '04', title: 'Interview and referral readiness', body: 'Focus your preparation and see whether your current profile is ready for a referral.' },
]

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
  className?: string
}

function LiquidActionButton({
  isNavigating,
  defaultText,
  loadingText,
  theme,
  className = '',
}: LiquidActionButtonProps) {
  const themeDarkBg = {
    brand: 'dark:bg-brand-600',
    indigo: 'dark:bg-sky-600',
    violet: 'dark:bg-sky-600',
    rose: 'dark:bg-[#ff2d95]',
    emerald: 'dark:bg-emerald-600',
  }[theme]

  const themeHoverClasses = {
    brand: 'group-hover:bg-brand-600 dark:group-hover:bg-brand-500 group-hover:shadow-brand-500/25 group-hover:shadow-lg',
    indigo: 'group-hover:bg-sky-600 dark:group-hover:bg-sky-500 group-hover:shadow-sky-500/25 group-hover:shadow-lg',
    violet: 'group-hover:bg-sky-600 dark:group-hover:bg-sky-500 group-hover:shadow-sky-500/25 group-hover:shadow-lg',
    rose: 'group-hover:bg-[#ff2d95] dark:group-hover:bg-[#ff2d95] group-hover:shadow-pink-500/30 group-hover:shadow-lg',
    emerald: 'group-hover:bg-emerald-600 dark:group-hover:bg-emerald-500 group-hover:shadow-emerald-500/25 group-hover:shadow-lg',
  }[theme]

  const themeLiquidGradients = {
    brand: 'from-brand-600 via-sky-600 to-brand-500',
    indigo: 'from-sky-600 via-brand-600 to-sky-500',
    violet: 'from-brand-600 via-sky-600 to-brand-500',
    rose: 'from-[#ff2d95] via-pink-600 to-[#ff2d95]',
    emerald: 'from-emerald-600 via-teal-600 to-emerald-500',
  }[theme]

  if (isNavigating) {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`relative overflow-hidden isolate w-full inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl px-5 py-2.5 font-semibold text-white shadow-md bg-slate-950 dark:bg-slate-900 border border-white/20 dark:border-slate-700/60 ${className}`}
      >
        {/* Liquid Fill Track */}
        <motion.div
          initial={{ width: '0%' }}
          animate={{ width: '100%' }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          className={`absolute inset-0 bg-gradient-to-r ${themeLiquidGradients} opacity-95`}
        />

        {/* Liquid Shimmer Light Beam */}
        <motion.div
          initial={{ x: '-100%' }}
          animate={{ x: '200%' }}
          transition={{ repeat: Infinity, duration: 1.4, ease: 'linear' }}
          className="absolute inset-0 bg-gradient-to-r from-transparent via-white/35 to-transparent -skew-x-12 pointer-events-none"
        />

        {/* Liquid Highlight Accent Line */}
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
          className="absolute bottom-0 inset-x-0 h-[2px] bg-white/70 shadow-[0_0_8px_rgba(255,255,255,0.9)] origin-left"
        />

        {/* Content */}
        <div className="relative z-10 flex items-center justify-center gap-2 text-white">
          <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-white shadow-sm" />
          </span>
          <span className="text-sm font-semibold tracking-wide text-white drop-shadow-sm">
            {loadingText}
          </span>
        </div>
      </div>
    )
  }

  return (
    <div
      className={`w-full inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-slate-900 ${themeDarkBg} px-5 py-2.5 font-semibold text-white shadow-sm transition-all duration-300 ${themeHoverClasses} ${className}`}
    >
      <span>{defaultText}</span>
      <ArrowRight className="h-4 w-4 opacity-70 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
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
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700 dark:text-brand-400">
          <Sparkles className="h-4 w-4" aria-hidden="true" /> WHAT YOU CAN DO
        </div>
        <h2 id="toolkit-heading" className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">Your resume toolkit</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Every step from analysis to a polished, job-ready application — pick up any tool.</p>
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
        <motion.div 
          initial="hidden" 
          animate="show" 
          variants={{
            hidden: { opacity: 0 },
            show: { opacity: 1, transition: { staggerChildren: 0.15 } }
          }}
          className="relative flex flex-col items-center justify-center min-h-[calc(100vh-120px)] -mt-8 px-4"
        >
          {/* Subtle background decorative orbs */}
          <div className="absolute top-1/2 left-1/4 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-[#ff2d95]/15 rounded-full blur-[110px] -z-10 pointer-events-none" />
          <div className="absolute top-1/2 right-1/4 translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-brand-400/25 rounded-full blur-[110px] -z-10 pointer-events-none" />

          <motion.div variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } } }} className="text-center mb-16">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 dark:bg-brand-950/40 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-300 mb-6 backdrop-blur group cursor-pointer transition-all hover:border-brand-500/60 hover:bg-brand-500/20">
              <BrandMark size={16} animated />
              <span>Career Trajectory Engine</span>
            </div>
            <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight mb-6 bg-gradient-to-br from-slate-900 via-brand-800 to-slate-900 dark:from-white dark:via-sky-100 dark:to-[#ff2d95] bg-clip-text text-transparent pb-1">
              Get past the ATS.<br className="hidden sm:block" /> Land the interview.
            </h1>
            <p className="text-xl text-slate-600 dark:text-slate-400 max-w-2xl mx-auto font-medium">
              Choose your path to a better application.
            </p>
          </motion.div>
          
          <motion.div variants={{ hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 24 } } }} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 w-full relative z-10">
            {/* Option 1: Builder */}
            <Link
              to="/resume-editor/guest"
              aria-busy={navigatingPath === '/resume-editor/guest'}
              onClick={(e) => handleNavigate(e, '/resume-editor/guest')}
              onMouseEnter={prefetchResumeEditor}
              onFocus={prefetchResumeEditor}
              className={`group p-6 sm:p-8 rounded-3xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] hover:-translate-y-1 hover:bg-white/90 dark:hover:bg-slate-900/90 transition-all duration-300 text-center flex flex-col items-center h-full active:scale-[0.99] ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/resume-editor/guest' ? 'ring-2 ring-brand-500/70 shadow-lg shadow-brand-500/20' : ''
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100/50 dark:from-brand-950/60 dark:to-brand-900/40 border border-brand-100/50 dark:border-brand-800/60 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-brand-500/20 transition-all duration-300">
                <FilePlus2 className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-3">Build a Resume</h2>
              <p className="text-slate-600 dark:text-slate-400 mb-8 flex-1 leading-relaxed text-sm">
                Start from scratch or upload an existing file. Use our intelligent editor to format your experience perfectly.
              </p>
              <LiquidActionButton
                isNavigating={navigatingPath === '/resume-editor/guest'}
                defaultText="Start Building"
                loadingText="Opening Resume Builder..."
                theme="brand"
              />
            </Link>

            {/* Option 2: Analyzer */}
            <Link
              to="/analyze"
              aria-busy={navigatingPath === '/analyze'}
              onClick={(e) => handleNavigate(e, '/analyze')}
              className={`group p-6 sm:p-8 rounded-3xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] hover:-translate-y-1 hover:bg-white/90 dark:hover:bg-slate-900/90 transition-all duration-300 text-center flex flex-col items-center h-full active:scale-[0.99] ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/analyze' ? 'ring-2 ring-sky-500/70 shadow-lg shadow-sky-500/20' : ''
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-50 to-sky-100/50 dark:from-sky-950/60 dark:to-sky-900/40 border border-sky-100/50 dark:border-sky-800/60 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-sky-500/20 transition-all duration-300">
                <ScanSearch className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-3">Analyze Resume</h2>
              <p className="text-slate-600 dark:text-slate-400 mb-8 flex-1 leading-relaxed text-sm">
                Already have a resume? Compare it against a job description to find missing skills and ATS gaps.
              </p>
              <LiquidActionButton
                isNavigating={navigatingPath === '/analyze'}
                defaultText="Start Analysis"
                loadingText="Opening Analyzer..."
                theme="indigo"
              />
            </Link>

            {/* Option 3: Cover Letter */}
            <Link
              to="/cover-letter"
              aria-busy={navigatingPath === '/cover-letter'}
              onClick={(e) => handleNavigate(e, '/cover-letter')}
              onMouseEnter={prefetchCoverLetter}
              onFocus={prefetchCoverLetter}
              className={`group p-6 sm:p-8 rounded-3xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] hover:-translate-y-1 hover:bg-white/90 dark:hover:bg-slate-900/90 transition-all duration-300 text-center flex flex-col items-center h-full active:scale-[0.99] ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/cover-letter' ? 'ring-2 ring-[#ff2d95]/70 shadow-lg shadow-pink-500/20' : ''
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-pink-50 to-rose-100/50 dark:from-rose-950/60 dark:to-pink-900/40 border border-pink-100/50 dark:border-pink-800/60 text-[#ff2d95] dark:text-[#ff2d95] flex items-center justify-center mb-6 group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-pink-500/20 transition-all duration-300">
                <Mail className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-3">Write Cover Letter</h2>
              <p className="text-slate-600 dark:text-slate-400 mb-8 flex-1 leading-relaxed text-sm">
                Generate a tailored, persuasive cover letter from your resume and any target job description in seconds.
              </p>
              <LiquidActionButton
                isNavigating={navigatingPath === '/cover-letter'}
                defaultText="Start Cover Letter"
                loadingText="Opening Cover Letter..."
                theme="rose"
              />
            </Link>

            {/* Option 4: Recruiter Outreach */}
            <Link
              to="/outreach"
              aria-busy={navigatingPath === '/outreach'}
              onClick={(e) => handleNavigate(e, '/outreach')}
              onMouseEnter={prefetchOutreach}
              onFocus={prefetchOutreach}
              className={`group p-6 sm:p-8 rounded-3xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-xl border border-white/60 dark:border-slate-800/80 shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] hover:-translate-y-1 hover:bg-white/90 dark:hover:bg-slate-900/90 transition-all duration-300 text-center flex flex-col items-center h-full active:scale-[0.99] ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/outreach' ? 'ring-2 ring-emerald-500/70 shadow-lg shadow-emerald-500/20' : ''
              }`}
            >
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100/50 dark:from-emerald-950/60 dark:to-teal-900/40 border border-emerald-100/50 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-6 group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-emerald-500/20 transition-all duration-300">
                <Send className="h-8 w-8" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-3">Recruiter Outreach</h2>
              <p className="text-slate-600 dark:text-slate-400 mb-8 flex-1 leading-relaxed text-sm">
                Generate high-converting LinkedIn connection notes (&lt; 300 chars) and cold emails tailored to hiring managers.
              </p>
              <LiquidActionButton
                isNavigating={navigatingPath === '/outreach'}
                defaultText="Start Outreach"
                loadingText="Opening Outreach..."
                theme="emerald"
              />
            </Link>
          </motion.div>
        </motion.div>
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
              {/* Subtle background decorative orbs */}
              <div className="absolute top-12 left-1/4 -translate-x-1/2 w-96 h-96 bg-[#ff2d95]/15 rounded-full blur-[110px] -z-10 pointer-events-none" />
              <div className="absolute top-12 right-1/4 translate-x-1/2 w-96 h-96 bg-brand-400/20 rounded-full blur-[110px] -z-10 pointer-events-none" />

              <section aria-label="Quick actions" className={`grid gap-6 ${status?.cover_letter_available ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-2 lg:grid-cols-3'}`}>
                {/* Option 1: Builder */}
                <Link
                  to="/resume-editor/new"
                  aria-busy={navigatingPath === '/resume-editor/new'}
                  onClick={(e) => handleNavigate(e, '/resume-editor/new')}
                  onMouseEnter={prefetchResumeEditorNew}
                  onFocus={prefetchResumeEditorNew}
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 p-6 sm:p-8 backdrop-blur-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] transition-all duration-300 hover:-translate-y-1 hover:border-brand-300 dark:hover:border-brand-700 hover:bg-white/95 dark:hover:bg-slate-900/90 hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] active:scale-[0.99] ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/resume-editor/new' ? 'ring-2 ring-brand-500/70 shadow-lg shadow-brand-500/20' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-6">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100/60 dark:from-brand-950/60 dark:to-brand-900/40 border border-brand-100 dark:border-brand-800/60 text-brand-600 dark:text-brand-400 group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-brand-500/20 transition-all duration-300">
                        <FilePlus2 className="h-7 w-7" />
                      </div>
                      <span className="rounded-full bg-brand-50 dark:bg-brand-950/60 px-3 py-1 text-xs font-semibold text-brand-700 dark:text-brand-300 border border-brand-200/60 dark:border-brand-800/60">
                        Resume Builder
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-400 transition-colors">
                      Build a Resume
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                      Start from scratch or upload an existing file. Use our intelligent editor to format your experience perfectly.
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
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 p-6 sm:p-8 backdrop-blur-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] transition-all duration-300 hover:-translate-y-1 hover:border-sky-300 dark:hover:border-sky-700 hover:bg-white/95 dark:hover:bg-slate-900/90 hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] active:scale-[0.99] ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/analyze' ? 'ring-2 ring-sky-500/70 shadow-lg shadow-sky-500/20' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-6">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-50 to-sky-100/60 dark:from-sky-950/60 dark:to-sky-900/40 border border-sky-100 dark:border-sky-800/60 text-sky-600 dark:text-sky-400 group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-sky-500/20 transition-all duration-300">
                        <ScanSearch className="h-7 w-7" />
                      </div>
                      <span className="rounded-full bg-sky-50 dark:bg-sky-950/60 px-3 py-1 text-xs font-semibold text-sky-700 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800/60">
                        Job Fit Match
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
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
                    className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 p-6 sm:p-8 backdrop-blur-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] transition-all duration-300 hover:-translate-y-1 hover:border-pink-300 dark:hover:border-[#ff2d95]/50 hover:bg-white/95 dark:hover:bg-slate-900/90 hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] active:scale-[0.99] ${
                      navigatingPath ? 'pointer-events-none' : ''
                    } ${
                      navigatingPath === '/cover-letter' ? 'ring-2 ring-[#ff2d95]/70 shadow-lg shadow-pink-500/20' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-4 mb-6">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-pink-50 to-rose-100/60 dark:from-rose-950/60 dark:to-pink-900/40 border border-pink-100 dark:border-pink-800/60 text-[#ff2d95] dark:text-[#ff2d95] group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-pink-500/20 transition-all duration-300">
                          <Mail className="h-7 w-7" />
                        </div>
                        <span className="rounded-full bg-pink-50 dark:bg-rose-950/60 px-3 py-1 text-xs font-semibold text-[#ff2d95] dark:text-pink-300 border border-pink-200/60 dark:border-pink-800/60">
                          AI Cover Letter
                        </span>
                      </div>
                      <h2 className="text-2xl font-bold text-slate-900 dark:text-white group-hover:text-[#ff2d95] dark:group-hover:text-[#ff2d95] transition-colors">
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
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-white/80 dark:border-slate-800/80 bg-white/70 dark:bg-slate-900/60 p-6 sm:p-8 backdrop-blur-xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] dark:shadow-[0_8px_30px_rgb(0,0,0,0.3)] transition-all duration-300 hover:-translate-y-1 hover:border-emerald-300 dark:hover:border-emerald-700 hover:bg-white/95 dark:hover:bg-slate-900/90 hover:shadow-[0_20px_40px_rgb(0,0,0,0.08)] active:scale-[0.99] ${
                    navigatingPath ? 'pointer-events-none' : ''
                  } ${
                    navigatingPath === '/outreach' ? 'ring-2 ring-emerald-500/70 shadow-lg shadow-emerald-500/20' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-6">
                      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-100/60 dark:from-emerald-950/60 dark:to-teal-900/40 border border-emerald-100 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 group-hover:scale-110 group-hover:shadow-lg group-hover:shadow-emerald-500/20 transition-all duration-300">
                        <Send className="h-7 w-7" />
                      </div>
                      <span className="rounded-full bg-emerald-50 dark:bg-emerald-950/60 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60">
                        Recruiter Kit
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 dark:text-white group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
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
