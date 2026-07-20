import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AnalyzeForm from '../components/AnalyzeForm'
import { useAuth } from '../auth/AuthContext'
import { getManualResumes, getOwnedReports } from '../api/client'
import type { ManualResumeSummary, ReportSummary } from '../types'

const FEATURES = [
  { icon: '📊', title: 'Resume & ATS score', body: 'See how a recruiter and an ATS will read your resume against the role.' },
  { icon: '🎯', title: 'Missing skills & gaps', body: 'Exactly which skills and projects are missing for this job — not generic advice.' },
  { icon: '🏢', title: 'Company-specific fit', body: 'Fit scored for the company in your job post — with deep profiles for Microsoft, Google, Amazon, Meta & Netflix.' },
  { icon: '🗺️', title: 'Learning roadmap', body: 'Each gap mapped to a resource, time estimate, and the match points you gain.' },
  { icon: '🧭', title: 'Interview prep briefing', body: 'Company & role research, the topics to focus on, a practice plan, and questions from your resume.' },
  { icon: '🔗', title: 'Share when you choose', body: 'Create a secure 24-hour link for a mentor or referrer from a private saved report.' },
]

const ACCESS_SECTIONS = [
  {
    title: 'Try it now',
    tone: 'border-emerald-200 bg-emerald-50',
    items: [
      'Analyze your resume against a job description right away.',
      'See your score, gaps, roadmap, and interview prep in the current session.',
    ],
  },
  {
    title: 'Sign in for more',
    tone: 'border-brand-200 bg-brand-50',
    items: [
      'Save reports to your account and revisit them later.',
      'Keep a private history of your readiness reports.',
      'Create secure share links for mentors and referrers.',
    ],
  },
  {
    title: 'Private by design',
    tone: 'border-slate-200 bg-slate-50',
    items: [
      'Review AI changes before they enter your resume.',
      'Generated PDF files are delivered to you, not stored.',
    ],
  },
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
            {user ? 'YOUR WORKSPACE' : 'Interview & Referral Readiness'}
          </span>
          <h1 className="text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
            {user ? (
              <>Welcome back{firstName ? `, ${firstName}` : ''}.</>
            ) : (
              <>Increase your <span className="text-brand-600">interview chances.</span></>
            )}
          </h1>
          <p className="text-lg text-slate-600">
            {user
              ? 'Start a new role analysis, continue a saved resume, or revisit the reports already in your account.'
              : 'ResumeIQ analyzes your resume against a specific job description and tells you exactly what to improve — scores, missing skills, a learning roadmap, company fit, and interview preparation built from your own resume.'}
          </p>
          {status?.resume_editor_available && (
            <div className="flex flex-wrap items-center gap-3">
              <Link to={editorPath} className="btn-primary">
                {user ? 'Open my resumes' : 'Improve my resume'} <span aria-hidden="true">→</span>
              </Link>
              {user ? (
                <Link to="/reports" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 hover:bg-slate-50">
                  View reports
                </Link>
              ) : (
                <span className="text-sm text-slate-500">Sign in to save and edit</span>
              )}
            </div>
          )}
          {!user && (
            <div className="flex flex-wrap gap-6 text-sm text-slate-500">
              <div><span className="text-2xl font-bold text-slate-900">10+</span><br />readiness signals</div>
              <div><span className="text-2xl font-bold text-slate-900">5</span><br />company profiles</div>
              <div><span className="text-2xl font-bold text-slate-900">1</span><br />actionable report</div>
            </div>
          )}
        </div>
        <div id="analyze">
          {user && (
            <div className="mb-4">
              <div className="text-xs font-semibold text-brand-700">NEW ROLE</div>
              <h2 className="mt-1 text-xl font-bold text-slate-900">Analyze a resume for a job</h2>
              <p className="mt-1 text-sm text-slate-600">Upload a resume and paste the job description or link.</p>
            </div>
          )}
          <AnalyzeForm />
        </div>
      </section>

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
                    to={`/resume-editor/${resume.id}`}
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
        <section id="resume-editor" className="overflow-hidden rounded-lg border border-slate-800 bg-slate-900 text-white">
          <div className="grid items-center gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,0.8fr)] lg:p-10">
            <div className="max-w-2xl">
              <div className="text-sm font-semibold text-emerald-300">NEW · RESUME EDITOR</div>
              <h2 className="mt-3 text-3xl font-bold leading-tight sm:text-4xl">
                Build a strong resume, with or without a starting file.
              </h2>
              <p className="mt-4 text-base leading-7 text-slate-300">
                Start from a blank professional template or choose evidence-backed improvements from a readiness report,
                then edit every section beside an exact PDF preview.
              </p>
              <ul className="mt-6 grid gap-3 text-sm text-slate-200 sm:grid-cols-3">
                <li className="border-l-2 border-emerald-400 pl-3">Review ATS suggestions from a job link</li>
                <li className="border-l-2 border-cyan-400 pl-3">Edit with exact PDF preview</li>
                <li className="border-l-2 border-amber-400 pl-3">Save and download securely</li>
              </ul>
              <Link to={editorPath} className="mt-7 inline-flex items-center justify-center rounded-lg bg-white px-5 py-3 font-semibold text-slate-900 transition hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-300 focus:ring-offset-2 focus:ring-offset-slate-900">
                {user ? 'Open Resume Editor' : 'Sign in to use Resume Editor'}
                <span className="ml-2" aria-hidden="true">→</span>
              </Link>
            </div>

            <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
              <div className="absolute -inset-3 rounded-lg border border-emerald-400/20" />
              <div className="relative grid min-h-80 grid-cols-[minmax(0,1fr)_7rem] overflow-hidden rounded-lg border border-slate-600 bg-slate-800 shadow-2xl sm:grid-cols-[minmax(0,1fr)_9rem]">
                <div className="m-4 bg-white p-5 text-slate-800 shadow-lg">
                  <div className="mx-auto h-3 w-28 max-w-full bg-slate-900" />
                  <div className="mx-auto mt-2 h-1.5 w-40 max-w-full bg-slate-300" />
                  <div className="mt-6 h-2 w-20 bg-slate-800" />
                  <div className="mt-2 h-px bg-slate-300" />
                  <div className="mt-3 space-y-2">
                    <div className="h-1.5 w-full bg-slate-300" />
                    <div className="h-1.5 w-11/12 bg-slate-300" />
                    <div className="h-1.5 w-4/5 bg-slate-300" />
                  </div>
                  <div className="mt-6 h-2 w-24 bg-slate-800" />
                  <div className="mt-2 h-px bg-slate-300" />
                  <div className="mt-3 space-y-2">
                    <div className="h-1.5 w-full bg-slate-300" />
                    <div className="h-1.5 w-5/6 bg-slate-300" />
                  </div>
                </div>
                <div className="border-l border-slate-600 bg-slate-900 p-3">
                  <div className="text-[10px] font-semibold uppercase text-slate-400">Suggestions</div>
                  <div className="mt-3 rounded border border-emerald-500/40 bg-emerald-400/10 p-2">
                    <div className="text-[9px] font-semibold text-emerald-300">SUPPORTED</div>
                    <div className="mt-2 h-1 w-full bg-slate-500" />
                    <div className="mt-1 h-1 w-4/5 bg-slate-500" />
                  </div>
                  <div className="mt-3 rounded border border-amber-500/40 bg-amber-400/10 p-2">
                    <div className="text-[9px] font-semibold text-amber-300">CONFIRM</div>
                    <div className="mt-2 h-1 w-full bg-slate-500" />
                    <div className="mt-1 h-1 w-3/4 bg-slate-500" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {!user && (
        <section className="grid gap-4">
          <h2 className="text-center text-2xl font-semibold text-slate-900">Try it now, sign in when you want to keep progress</h2>
          <p className="mx-auto max-w-2xl text-center text-slate-500">
            The core analysis is available right away. Accounts are for saving progress, managing report history, and sharing results securely.
          </p>
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            {ACCESS_SECTIONS.map((section) => (
              <div key={section.title} className={`rounded-2xl border p-5 ${section.tone}`}>
                <h3 className="font-semibold text-slate-900">{section.title}</h3>
                <ul className="mt-3 space-y-2 text-sm text-slate-600">
                  {section.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {!user && (
        <section className="grid gap-4">
          <h2 className="text-center text-2xl font-semibold text-slate-900">From advice to an actionable plan</h2>
          <p className="mx-auto max-w-2xl text-center text-slate-500">
            ResumeIQ turns a resume and job description into structured signals you can review, act on, and share securely.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="card p-5">
                <div className="text-2xl">{f.icon}</div>
                <h3 className="mt-2 font-semibold text-slate-900">{f.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{f.body}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
