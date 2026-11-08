import { useEffect, useState } from 'react'
import { ArrowRight, BarChart3, ClipboardCheck, FilePlus2, FileText, LayoutTemplate, Lock, Mail, RefreshCw, ScanSearch, Send, Target, Upload } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { getManualResumes, getOwnedReports, importGuestResume } from '../api/client'
import AnalyzeForm from '../components/AnalyzeForm'
import { RESUME_FILE_ACCEPT, getResumeFileError } from '../resumeUpload'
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
  className?: string
}

function LiquidActionButton({
  isNavigating,
  defaultText,
  loadingText,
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

  return (
    <div
      className={`w-full inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-brand-600 dark:bg-slate-800 dark:hover:bg-brand-600 px-4 py-2 text-sm font-semibold text-white transition-colors duration-150 shadow-xs ${className}`}
    >
      <span>{defaultText}</span>
      <ArrowRight className="h-4 w-4 opacity-70 group-hover:opacity-100 group-hover:translate-x-0.5 transition-transform" />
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

  const [activeTask, setActiveTask] = useState<'build' | 'analyze' | 'outreach'>('build')
  const [candidateName, setCandidateName] = useState('Alex Morgan')
  const [jobTitle, setJobTitle] = useState('Senior Software Engineer')
  const [contactEmail, setContactEmail] = useState('alex.morgan@example.com')
  const [contactPhone, setContactPhone] = useState('+1 (555) 234-5678')
  const [contactLocation, setContactLocation] = useState('San Francisco, CA')
  const [experienceRole, setExperienceRole] = useState('Staff Engineer · Acme Systems (2022–Present)')
  const [experienceBullet1, setExperienceBullet1] = useState('Architected high-throughput event processing pipeline handling 120k events/sec with sub-50ms latency.')
  const [experienceBullet2, setExperienceBullet2] = useState('Reduced cloud infrastructure spend by 28% through autoscaling optimization and query caching.')
  const [skillsText, setSkillsText] = useState('Python, TypeScript, React, PostgreSQL, Docker, AWS, Distributed Systems')
  const [isImporting, setIsImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)

  const handleHomeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const fileError = getResumeFileError(file)
    if (fileError) {
      setImportError(fileError)
      return
    }
    setIsImporting(true)
    setImportError(null)
    try {
      const imported = await importGuestResume(file)
      if (imported.document?.contact?.full_name) {
        setCandidateName(imported.document.contact.full_name)
      }
      if (imported.document?.contact?.email) {
        setContactEmail(imported.document.contact.email)
      }
      if (imported.document?.contact?.phone) {
        setContactPhone(imported.document.contact.phone)
      }
      if (imported.document?.contact?.location) {
        setContactLocation(imported.document.contact.location)
      }
      if (imported.document?.experience?.[0]) {
        const exp = imported.document.experience[0]
        const dates = [exp.start_date, exp.end_date].filter(Boolean).join(' - ') || 'Present'
        setExperienceRole(`${exp.title || 'Engineer'} · ${exp.organization || 'Company'} (${dates})`)
        if (exp.bullets?.[0]?.text) setExperienceBullet1(exp.bullets[0].text)
        if (exp.bullets?.[1]?.text) setExperienceBullet2(exp.bullets[1].text)
      }
      if (imported.document?.skills?.length) {
        setSkillsText(imported.document.skills.flatMap((g) => g.skills).join(', '))
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not import resume file.')
    } finally {
      setIsImporting(false)
      e.target.value = ''
    }
  }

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
        <div className="flex flex-col items-center justify-center -mt-4 px-4 text-center">
          <div className="mb-8 max-w-3xl">
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
              Get past the ATS.<br className="hidden sm:block" /> Land the interview.
            </h1>
            <p className="mt-4 text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-xl mx-auto">
              Write, tailor, and typeset your resume directly in the browser.
            </p>
          </div>

          {/* 3 Direct Core Task Switcher */}
          <div className="mb-6 flex flex-wrap items-center justify-center gap-2">
            <div role="tablist" aria-label="Core tasks" className="inline-flex rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-900/90 p-1.5 shadow-xs">
              <button
                type="button"
                role="tab"
                aria-selected={activeTask === 'build'}
                onClick={() => setActiveTask('build')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  activeTask === 'build'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <FilePlus2 className="h-4 w-4 text-brand-600 dark:text-brand-400" />
                <span>1. Build Resume</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTask === 'analyze'}
                onClick={() => setActiveTask('analyze')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  activeTask === 'analyze'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ScanSearch className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                <span>2. Check ATS Score</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTask === 'outreach'}
                onClick={() => setActiveTask('outreach')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all ${
                  activeTask === 'outreach'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Send className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <span>3. Outreach & Letter</span>
                <span className="inline-flex items-center gap-0.5 rounded-full bg-slate-200 dark:bg-slate-700 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:text-slate-300">
                  <Lock className="h-2.5 w-2.5" /> Sign in
                </span>
              </button>
            </div>
          </div>

          {/* Active Workspace Screen 1 */}
          <div className="w-full text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs mb-8">
            {activeTask === 'build' && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4 mb-5">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <FilePlus2 className="h-5 w-5 text-brand-600 dark:text-brand-400" />
                      Live Resume Builder
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                      Type your details on the left; preview updates instantly on the right.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <label className="journey-btn-secondary inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                      <Upload className="h-3.5 w-3.5 text-slate-500" />
                      <span>{isImporting ? 'Importing...' : 'Upload file to prefill'}</span>
                      <input
                        type="file"
                        accept={RESUME_FILE_ACCEPT}
                        className="sr-only"
                        disabled={isImporting}
                        onChange={handleHomeUpload}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={(e) => handleNavigate(e, '/resume-editor/guest')}
                      className="btn-primary inline-flex items-center gap-1.5 text-xs font-semibold"
                    >
                      <span>Open full-screen editor</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {importError && (
                  <p className="mb-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 p-3 text-xs text-rose-800 dark:text-rose-300">
                    {importError}
                  </p>
                )}

                <div className="grid lg:grid-cols-2 gap-6 items-start">
                  <div className="space-y-4">
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                          Full Name
                        </label>
                        <input
                          type="text"
                          value={candidateName}
                          onChange={(e) => setCandidateName(e.target.value)}
                          className="input text-sm py-2"
                          placeholder="Jane Doe"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                          Target Role
                        </label>
                        <input
                          type="text"
                          value={jobTitle}
                          onChange={(e) => setJobTitle(e.target.value)}
                          className="input text-sm py-2"
                          placeholder="Software Engineer"
                        />
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                          Email
                        </label>
                        <input
                          type="email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          className="input text-sm py-2"
                          placeholder="jane@example.com"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                          Phone
                        </label>
                        <input
                          type="text"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          className="input text-sm py-2"
                          placeholder="+1 (555) 012-3456"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                          Location
                        </label>
                        <input
                          type="text"
                          value={contactLocation}
                          onChange={(e) => setContactLocation(e.target.value)}
                          className="input text-sm py-2"
                          placeholder="San Francisco, CA"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                        Key Experience & Achievements
                      </label>
                      <input
                        type="text"
                        value={experienceRole}
                        onChange={(e) => setExperienceRole(e.target.value)}
                        className="input text-sm py-2 mb-2 font-medium"
                        placeholder="Role · Company (Years)"
                      />
                      <textarea
                        rows={2}
                        value={experienceBullet1}
                        onChange={(e) => setExperienceBullet1(e.target.value)}
                        className="input text-sm py-2 mb-2"
                        placeholder="Key impact bullet..."
                      />
                      <textarea
                        rows={2}
                        value={experienceBullet2}
                        onChange={(e) => setExperienceBullet2(e.target.value)}
                        className="input text-sm py-2"
                        placeholder="Second achievement bullet..."
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400 mb-1">
                        Skills & Technologies
                      </label>
                      <textarea
                        rows={2}
                        value={skillsText}
                        onChange={(e) => setSkillsText(e.target.value)}
                        className="input text-sm py-2"
                        placeholder="Python, React, TypeScript, Docker, SQL..."
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-6 sm:p-7 shadow-md font-sans text-slate-900 dark:text-slate-100 min-h-[420px] flex flex-col justify-between">
                    <div>
                      <div className="text-center border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
                        <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white uppercase">
                          {candidateName || 'Your Name'}
                        </h3>
                        <p className="text-xs sm:text-sm font-semibold text-brand-600 dark:text-brand-400 mt-0.5">
                          {jobTitle || 'Target Role'}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                          {[contactEmail, contactPhone, contactLocation].filter(Boolean).join(' • ')}
                        </p>
                      </div>

                      <div className="space-y-4 text-xs sm:text-sm">
                        <div>
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 pb-0.5 mb-1.5">
                            Experience
                          </h4>
                          <p className="font-semibold text-slate-800 dark:text-slate-200">
                            {experienceRole || 'Role · Company (Years)'}
                          </p>
                          <ul className="list-disc pl-4 mt-1 space-y-1 text-slate-600 dark:text-slate-300 text-xs leading-relaxed">
                            {experienceBullet1 && <li>{experienceBullet1}</li>}
                            {experienceBullet2 && <li>{experienceBullet2}</li>}
                          </ul>
                        </div>

                        <div>
                          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 pb-0.5 mb-1.5">
                            Technical Skills
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                            {skillsText || 'Languages, frameworks, developer tools'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-400 dark:text-slate-500">
                        Exact 1-page PDF formatting
                      </span>
                      <button
                        type="button"
                        onClick={(e) => handleNavigate(e, '/resume-editor/guest')}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:text-brand-700 hover:underline"
                      >
                        <span>Open full editor to customize layout →</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTask === 'analyze' && (
              <div>
                <div className="border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ScanSearch className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                    Score Resume Against a Job
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Upload your resume and a job link to identify missing keywords, ATS fit, and interview prep questions.
                  </p>
                </div>
                <AnalyzeForm />
              </div>
            )}

            {activeTask === 'outreach' && (
              <div>
                <div className="border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <Send className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    Cover Letter & Recruiter Outreach
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    Generate tailored letters and cold messages for hiring managers.
                  </p>
                </div>
                <div className="grid sm:grid-cols-2 gap-4 mt-2">
                  <button
                    type="button"
                    onClick={(e) => handleNavigate(e, '/cover-letter')}
                    className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-brand-400 dark:hover:border-brand-600 bg-slate-50/50 dark:bg-slate-800/40 transition-colors block text-left"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                        <Mail className="h-5 w-5 text-indigo-600" />
                        <span>Tailored Cover Letter</span>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 dark:bg-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                        <Lock className="h-3 w-3" /> Sign in
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Generate a tailored cover letter from your resume and job description.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={(e) => handleNavigate(e, '/outreach')}
                    className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-brand-400 dark:hover:border-brand-600 bg-slate-50/50 dark:bg-slate-800/40 transition-colors block text-left"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                        <Send className="h-5 w-5 text-emerald-600" />
                        <span>Recruiter Outreach Kit</span>
                      </div>
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 dark:bg-slate-700 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                        <Lock className="h-3 w-3" /> Sign in
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Generate LinkedIn connection notes and cold emails tailored to hiring managers.
                    </p>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Primary Action Pillars */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full text-left">
            <Link
              to="/resume-editor/guest"
              aria-busy={navigatingPath === '/resume-editor/guest'}
              onClick={(e) => handleNavigate(e, '/resume-editor/guest')}
              onMouseEnter={prefetchResumeEditor}
              onFocus={prefetchResumeEditor}
              className={`group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-brand-400 dark:hover:border-brand-600 transition-colors flex flex-col justify-between ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/resume-editor/guest' ? 'ring-2 ring-brand-500/70' : ''
              }`}
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/60 border border-brand-100 dark:border-brand-800 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-3">
                  <FilePlus2 className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">Build a Resume</h2>
                <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
                  Start from scratch or upload a file. Full split-screen editor with LaTeX export.
                </p>
              </div>
              <LiquidActionButton
                isNavigating={navigatingPath === '/resume-editor/guest'}
                defaultText="Start Building"
                loadingText="Opening Resume Builder..."
                theme="brand"
                className="mt-4"
              />
            </Link>

            <Link
              to="/analyze"
              aria-busy={navigatingPath === '/analyze'}
              onClick={(e) => handleNavigate(e, '/analyze')}
              className={`group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-sky-400 dark:hover:border-sky-600 transition-colors flex flex-col justify-between ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/analyze' ? 'ring-2 ring-brand-500/70' : ''
              }`}
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-100 dark:border-sky-800 text-sky-600 dark:text-sky-400 flex items-center justify-center mb-3">
                  <ScanSearch className="h-5 w-5" />
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">Analyze Resume</h2>
                <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
                  Compare against a job description to find missing skills and ATS gaps.
                </p>
              </div>
              <LiquidActionButton
                isNavigating={navigatingPath === '/analyze'}
                defaultText="Start Analysis"
                loadingText="Opening Analyzer..."
                theme="indigo"
                className="mt-4"
              />
            </Link>

            <Link
              to="/cover-letter"
              aria-busy={navigatingPath === '/cover-letter'}
              onClick={(e) => handleNavigate(e, '/cover-letter')}
              onMouseEnter={prefetchCoverLetter}
              onFocus={prefetchCoverLetter}
              className={`group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-indigo-400 dark:hover:border-indigo-600 transition-colors flex flex-col justify-between ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/cover-letter' ? 'ring-2 ring-brand-500/70' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-100 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <Mail className="h-5 w-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                    <Lock className="h-3 w-3" /> Sign in
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">Write Cover Letter</h2>
                <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
                  Generate a tailored cover letter from your resume and any job description.
                </p>
              </div>
              <LiquidActionButton
                isNavigating={navigatingPath === '/cover-letter'}
                defaultText="Start Cover Letter"
                loadingText="Opening Cover Letter..."
                theme="rose"
                className="mt-4"
              />
            </Link>

            <Link
              to="/outreach"
              aria-busy={navigatingPath === '/outreach'}
              onClick={(e) => handleNavigate(e, '/outreach')}
              onMouseEnter={prefetchOutreach}
              onFocus={prefetchOutreach}
              className={`group p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-emerald-400 dark:hover:border-emerald-600 transition-colors flex flex-col justify-between ${
                navigatingPath ? 'pointer-events-none' : ''
              } ${
                navigatingPath === '/outreach' ? 'ring-2 ring-brand-500/70' : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-100 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <Send className="h-5 w-5" />
                  </div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                    <Lock className="h-3 w-3" /> Sign in
                  </span>
                </div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white mb-1">Recruiter Outreach</h2>
                <p className="text-slate-600 dark:text-slate-400 text-xs leading-relaxed">
                  Generate LinkedIn notes and cold emails tailored to hiring managers.
                </p>
              </div>
              <LiquidActionButton
                isNavigating={navigatingPath === '/outreach'}
                defaultText="Start Outreach"
                loadingText="Opening Outreach..."
                theme="emerald"
                className="mt-4"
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
