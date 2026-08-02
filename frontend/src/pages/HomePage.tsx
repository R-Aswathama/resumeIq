import { useEffect, useState } from 'react'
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

export default function HomePage() {
  const { user, status } = useAuth()
  const [resumes, setResumes] = useState<ManualResumeSummary[]>([])
  const [reports, setReports] = useState<ReportSummary[]>([])
  const [loading, setLoading] = useState(true)
  
  const firstName = user?.display_name?.trim().split(/\s+/)[0]
  const editorPath = user
    ? '/resume-editor'
    : `/login?next=${encodeURIComponent('/resume-editor')}`

  useEffect(() => {
    if (!user) {
      setLoading(false)
      return
    }

    (async () => {
      try {
        const [resumesData, reportsData] = await Promise.all([
          getManualResumes(),
          getOwnedReports(),
        ])
        setResumes(resumesData.slice(0, 6)) // Show up to 6 recent items
        setReports(reportsData.slice(0, 6))
      } catch (err) {
        console.error('Failed to load resumes and reports:', err)
      } finally {
        setLoading(false)
      }
    })()
  }, [user])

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
              <Link to={editorPath} className="btn-primary">
                Open my resumes <span aria-hidden="true">→</span>
              </Link>
              <Link to="/reports" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 hover:bg-slate-50">
                View reports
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
          {/* Your Recent Resumes */}
          {!loading && resumes.length > 0 && (
            <section className="grid gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900">Your Recent Resumes</h2>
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
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-slate-900 truncate group-hover:text-brand-600">
                          {resume.full_name}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          Updated {new Date(resume.updated_at).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex-shrink-0 text-xl">📄</div>
                    </div>
                    <p className="mt-3 text-xs text-slate-600">Click to edit resume</p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Recent Reports */}
          {!loading && reports.length > 0 && (
            <section className="grid gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-slate-900">Recent Reports</h2>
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
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-slate-900 truncate group-hover:text-brand-600">
                          {report.candidate_name || 'Untitled Report'}
                        </h3>
                        <p className="mt-1 text-xs text-slate-500">
                          {report.target_role && `${report.target_role} `}
                          {report.target_company && `@ ${report.target_company}`}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-brand-600">
                          {report.overall_match != null ? `${report.overall_match}% match` : 'Analysis pending'}
                        </p>
                      </div>
                      <div className="flex-shrink-0 text-2xl font-bold text-slate-300 group-hover:text-brand-200">
                        {report.overall_match != null ? Math.round(report.overall_match / 20) : '–'}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Empty State - Tips when no data */}
          {!loading && resumes.length === 0 && reports.length === 0 && (
            <section className="rounded-lg border border-slate-200 bg-slate-50 p-8 text-center">
              <div className="text-4xl mb-3">🚀</div>
              <h2 className="text-xl font-bold text-slate-900">Get started</h2>
              <p className="mt-2 text-slate-600">
                Upload a resume and analyze it against a job description to create your first report.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 text-sm text-slate-600">
                <span className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                    1
                  </span>
                  Upload resume
                </span>
                <span className="text-slate-400">→</span>
                <span className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                    2
                  </span>
                  Paste job description
                </span>
                <span className="text-slate-400">→</span>
                <span className="flex items-center gap-2">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">
                    3
                  </span>
                  See your report
                </span>
              </div>
            </section>
          )}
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
              <Link to={editorPath} className="btn-primary mt-6">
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
