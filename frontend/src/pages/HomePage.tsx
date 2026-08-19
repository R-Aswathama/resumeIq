import { useEffect, useState } from 'react'
import { ArrowRight, BarChart3, ClipboardCheck, FilePlus2, FileText, LayoutTemplate, Mail, RefreshCw, ScanSearch, Sparkles, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import AnalyzeForm from '../components/AnalyzeForm'
import { useAuth } from '../auth/AuthContext'
import { getManualResumes, getOwnedReports } from '../api/client'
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

export default function HomePage() {
  const { user, status } = useAuth()
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [workspaceError, setWorkspaceError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  
  const firstName = user?.display_name?.trim().split(/\s+/)[0]
  const editorPath = user
    ? '/resume-editor'
    : `/login?next=${encodeURIComponent('/resume-editor')}`
  const newResumePath = user
    ? '/resume-editor/new'
    : `/login?next=${encodeURIComponent('/resume-editor/new')}`

  const authPath = (path: string) => (user ? path : `/login?next=${encodeURIComponent(path)}`)
  const toolkitCards = [
    { key: 'analyze', show: true, Icon: ScanSearch, title: 'Job-fit analysis', body: 'Score your resume against a real job description and see ATS fit, missing skills, and next steps.', href: '#analyze', cta: 'Analyze a resume' },
    { key: 'build', show: !!status?.resume_editor_available, Icon: FilePlus2, title: 'Guided resume builder', body: 'Write a clean, conventional resume section by section, with an exact one- or two-page PDF preview.', href: authPath('/resume-editor/new'), cta: 'Start building' },
    { key: 'tailor', show: !!status?.resume_editor_available, Icon: Target, title: 'Tailor to a job', body: 'Paste a job link to get ATS keyword guidance and section-by-section placement tips.', href: authPath('/resume-editor'), cta: 'Tailor a resume' },
    { key: 'review', show: !!status?.resume_editor_available, Icon: ClipboardCheck, title: 'Review my resume', body: 'Get a job-agnostic quality and structure review, with fixes you can apply inline.', href: authPath('/resume-editor'), cta: 'Review a resume' },
    { key: 'cover-letter', show: !!status?.cover_letter_available, Icon: Mail, title: 'Cover letter', body: 'Generate a tailored cover letter from your resume and a job description in seconds.', href: authPath('/resume-editor'), cta: 'Write a cover letter' },
    { key: 'templates', show: !!(status?.resume_template_gallery_available || status?.resume_style_panel_available), Icon: LayoutTemplate, title: 'Templates & style', body: 'Switch between ATS-safe templates and adjust bounded styling without breaking your layout.', href: authPath('/resume-editor'), cta: 'Browse templates' },
  ].filter((card) => card.show)

  const toolkit = toolkitCards.length > 0 && (
    <section aria-labelledby="toolkit-heading" className="grid gap-6">
      <div>
        <div className="inline-flex items-center gap-2 text-sm font-semibold text-brand-700">
          <Sparkles className="h-4 w-4" aria-hidden="true" /> WHAT YOU CAN DO
        </div>
        <h2 id="toolkit-heading" className="mt-2 text-2xl font-semibold text-slate-900">Your resume toolkit</h2>
        <p className="mt-1 text-sm text-slate-600">Every step from analysis to a polished, job-ready application — pick up any tool.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {toolkitCards.map(({ key, Icon, title, body, href, cta }) => {
          const cardClass = 'group card flex h-full flex-col border border-slate-200 bg-white p-5 transition hover:border-brand-300 hover:shadow-md'
          const inner = (
            <>
              <span className="grid h-10 w-10 place-items-center rounded-lg bg-brand-50 text-brand-600">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-4 font-semibold text-slate-900 group-hover:text-brand-600">{title}</h3>
              <p className="mt-1 flex-1 text-sm leading-6 text-slate-600">{body}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-brand-700 group-hover:text-brand-800">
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
      <section className="grid items-center gap-8 lg:grid-cols-2">
        <div className="grid gap-5">
          <span className="w-fit rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm text-brand-700">
            {user ? 'YOUR WORKSPACE' : 'JOB-SPECIFIC RESUME ANALYSIS'}
          </span>
          <h1 className="text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
            {user ? (
              <>Welcome back{firstName ? `, ${firstName}` : ''}.</>
            ) : (
              <>Know what to improve <span className="text-brand-600">before you apply.</span></>
            )}
          </h1>
          <p className="text-lg text-slate-600">
            {user
              ? 'Start a new role analysis, continue a saved resume, or revisit the reports already in your account.'
              : 'Compare your resume with a real job description. Get ATS fit, missing skills, evidence-based resume suggestions, and focused interview preparation.'}
          </p>
          {user && status?.resume_editor_available && (
            <div className="flex flex-wrap items-center gap-3">
              <Link to={newResumePath} className="btn-primary inline-flex items-center gap-2">
                <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Create new resume
              </Link>
              <Link to={editorPath} className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 hover:bg-slate-50">
                My resumes
              </Link>
            </div>
          )}
          {!user && (
            <ul className="grid gap-2 text-sm text-slate-600 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
              <li><span className="font-semibold text-emerald-700" aria-hidden="true">✓</span> No account needed</li>
              <li><span className="font-semibold text-emerald-700" aria-hidden="true">✓</span> Guest data not retained</li>
              <li><span className="font-semibold text-emerald-700" aria-hidden="true">✓</span> You review every change</li>
            </ul>
          )}
        </div>
        <div id="analyze">
          <div className="mb-4">
            <div className="text-xs font-semibold text-brand-700">{user ? 'NEW ROLE' : 'START HERE'}</div>
            <h2 className="mt-1 text-xl font-bold text-slate-900">Analyze a resume for a job</h2>
            <p className="mt-1 text-sm text-slate-600">Upload a resume and paste the job description or link.</p>
          </div>
          <AnalyzeForm />
          {!user && (
            <p className="mt-3 text-center text-xs leading-5 text-slate-500">
              Free guest review. Your upload and report are not stored by TryResumeIQ. Sign in before analyzing to save your work.
            </p>
          )}
        </div>
      </section>

      {!user && status?.resume_editor_available && (
        <section aria-labelledby="guest-builder-heading" className="grid items-center gap-8 rounded-2xl border border-brand-100 bg-brand-50/40 p-6 lg:grid-cols-2 lg:p-10">
          <div className="grid gap-4">
            <span className="w-fit rounded-full border border-brand-200 bg-white px-3 py-1 text-sm text-brand-700">NO ACCOUNT NEEDED</span>
            <h2 id="guest-builder-heading" className="text-3xl font-bold leading-tight text-slate-900">
              Build and download a resume, free, no sign-in required
            </h2>
            <p className="leading-7 text-slate-600">
              Start from scratch or upload what you already have, edit it section by section beside an exact PDF preview,
              then download it. Sign in only if you want to save it, tailor it to a job, or unlock more templates.
            </p>
            <ul className="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
              <li><span className="font-semibold text-emerald-700" aria-hidden="true">✓</span> Guided, section-by-section editor</li>
              <li><span className="font-semibold text-emerald-700" aria-hidden="true">✓</span> Exact PDF preview as you type</li>
              <li><span className="font-semibold text-emerald-700" aria-hidden="true">✓</span> Nothing saved unless you sign in</li>
              <li><span className="font-semibold text-emerald-700" aria-hidden="true">✓</span> Free, unlimited downloads</li>
            </ul>
          </div>
          <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-6">
            <span className="grid h-11 w-11 place-items-center rounded-lg bg-brand-50 text-brand-600">
              <FilePlus2 className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="text-lg font-semibold text-slate-900">Try the resume builder</h3>
            <p className="text-sm leading-6 text-slate-600">Enter your details or upload an existing resume, then download a polished PDF in minutes.</p>
            <Link to="/resume-editor/guest" className="btn-primary mt-2 inline-flex items-center justify-center gap-2">
              <FilePlus2 className="h-4 w-4" aria-hidden="true" /> Build my resume
            </Link>
            <Link to={newResumePath} className="text-center text-sm font-semibold text-brand-700 hover:text-brand-800">
              Sign in to save, tailor, and unlock more templates
            </Link>
          </div>
        </section>
      )}

      {!user && toolkit}

      {!user && (
        <section className="border-y border-slate-200 py-10">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] sm:items-end">
            <div>
              <div className="text-sm font-semibold text-brand-700">YOUR NEXT MOVE, MADE CLEAR</div>
              <h2 className="mt-2 text-2xl font-semibold text-slate-900">One report, four useful outcomes</h2>
            </div>
            <p className="text-sm leading-6 text-slate-600 sm:text-right">
              TryResumeIQ turns your resume and target job into decisions you can review, act on, and revisit when you sign in.
            </p>
          </div>
          <div className="mt-7 grid gap-x-8 gap-y-7 sm:grid-cols-2">
            {FEATURES.map((feature) => (
              <div key={feature.title} className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-3">
                <span className="text-sm font-bold text-brand-600">{feature.icon}</span>
                <div>
                  <h3 className="font-semibold text-slate-900">{feature.title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{feature.body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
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

          {/* Your Recent Resumes */}
          {!loading && !workspaceError && resumes.length > 0 && (
            <section className="grid gap-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-slate-900">Recent resumes</h2>
                  <p className="mt-1 text-sm text-slate-500">Continue editing your latest private drafts.</p>
                </div>
                <Link to="/resume-editor" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                  See all →
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {resumes.map((resume) => (
                  <Link
                    key={resume.id}
                    to={`/resume/${resume.id}`}
                    className="group card overflow-hidden border border-slate-200 bg-white p-4 transition hover:border-brand-300 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-slate-900 truncate group-hover:text-brand-600">
                          {resume.full_name}&apos;s resume
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Updated {new Date(resume.updated_at).toLocaleDateString()}
                        </p>
                      </div>
                      <FileText className="h-5 w-5 shrink-0 text-slate-400 group-hover:text-brand-500" aria-hidden="true" />
                    </div>
                    <p className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 group-hover:text-brand-700">
                      Continue editing <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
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
                  <h2 className="text-xl font-semibold text-slate-900">Recent reports</h2>
                  <p className="mt-1 text-sm text-slate-500">Review your latest job-specific analyses.</p>
                </div>
                <Link to="/reports" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
                  See all →
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {reports.map((report) => (
                  <Link
                    key={report.id}
                    to={`/report/${report.id}`}
                    className="group card overflow-hidden border border-slate-200 bg-white p-4 transition hover:border-brand-300 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="font-semibold text-slate-900 truncate group-hover:text-brand-600">
                          {reportLabel(report)}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {report.target_company && report.target_role ? `${report.target_company} · ` : ''}
                          {new Date(report.created_at).toLocaleDateString()}
                        </p>
                        <p className="mt-3 inline-flex rounded-md border border-brand-200 bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-700">
                          {report.overall_match != null ? `${report.overall_match}% match` : 'Analysis pending'}
                        </p>
                      </div>
                      <BarChart3 className="h-5 w-5 shrink-0 text-slate-400 group-hover:text-brand-500" aria-hidden="true" />
                    </div>
                    <p className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-600 group-hover:text-brand-700">
                      Open report <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Empty State - Tips when no data */}
          {!loading && !workspaceError && resumes.length === 0 && reports.length === 0 && (
            <section className="border-y border-slate-200 bg-slate-50 p-8 text-center">
              <FileText className="mx-auto h-8 w-8 text-brand-600" aria-hidden="true" />
              <h2 className="text-xl font-bold text-slate-900">Create your first resume</h2>
              <p className="mx-auto mt-2 max-w-xl text-slate-600">
                Start from scratch or import an existing file, then enter your details with section-by-section guidance.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-4">
                <Link to="/resume-editor/new" className="btn-primary">Create new resume</Link>
                <a href="#analyze" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:text-brand-800">Analyze for a job</a>
              </div>
            </section>
          )}

          {toolkit}
        </>
      )}

      {!user && status?.resume_editor_available && (
        <section id="resume-editor" className="border-y border-slate-200 bg-white/60 py-10">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(28rem,1.1fr)] lg:items-center">
            <div>
              <div className="text-sm font-semibold text-brand-700">CONTROLLED RESUME TEMPLATE</div>
              <h2 className="mt-2 text-2xl font-semibold leading-tight text-slate-900 sm:text-3xl">
                Build with a clear, conventional structure.
              </h2>
              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600">
                Use standard section headings, consistent contact placement, a single-column layout, and an exact one-
                or two-page PDF preview. The template reduces common formatting risks without promising compatibility
                with every employer&apos;s ATS.
              </p>
              <Link to={newResumePath} className="btn-primary mt-6">
                Use the controlled template <span aria-hidden="true">→</span>
              </Link>
              <p className="mt-2 text-xs text-slate-500">Sign in to build, save, and download privately.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                ['01', 'Standard structure', 'Use familiar headings and a single-column reading order.'],
                ['02', 'Exact PDF preview', 'Review the final one- or two-page output before download.'],
                ['03', 'Private and truthful', 'Save privately and apply only suggestions you approve.'],
              ].map(([number, title, body]) => (
                <div key={title} className="border-l-2 border-brand-200 pl-4">
                  <div className="text-xs font-bold text-brand-600">{number}</div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900">{title}</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-500">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

    </div>
  )
}
