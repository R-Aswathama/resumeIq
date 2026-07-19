import AnalyzeForm from '../components/AnalyzeForm'
import { useAuth } from '../auth/AuthContext'

const FEATURES = [
  { icon: '📊', title: 'Resume & ATS score', body: 'See how a recruiter and an ATS will read your resume against the role.' },
  { icon: '🎯', title: 'Missing skills & gaps', body: 'Exactly which skills and projects are missing for this job — not generic advice.' },
  { icon: '🏢', title: 'Company-specific fit', body: 'Fit scored for the company in your job post — with deep profiles for Microsoft, Google, Amazon, Meta & Netflix.' },
  { icon: '🗺️', title: 'Learning roadmap', body: 'Each gap mapped to a resource, time estimate, and the match points you gain.' },
  { icon: '🧭', title: 'Interview prep briefing', body: 'Company & role research, the topics to focus on, a practice plan, and questions from your resume.' },
  { icon: '🔗', title: 'Shareable report', body: 'Every analysis gets a link you can send to a referrer or mentor — valid for 24 hours.' },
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
    title: 'Coming soon',
    tone: 'border-slate-200 bg-slate-50',
    items: [
      'Edit and refine saved resume content inside your account.',
      'Download improved versions after review and iteration.',
    ],
  },
]

export default function HomePage() {
  const { user } = useAuth()

  return (
    <div className="grid gap-12">
      <section className="grid items-center gap-8 lg:grid-cols-2">
        <div className="grid gap-5">
          <span className="w-fit rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-sm text-brand-700">
            Interview &amp; Referral Readiness
          </span>
          <h1 className="text-4xl font-bold leading-tight text-slate-900 sm:text-5xl">
            Increase your <span className="text-brand-600">interview chances.</span>
          </h1>
          <p className="text-lg text-slate-600">
            ResumeIQ analyzes your resume against a specific job description and tells you exactly what to improve —
            scores, missing skills, a learning roadmap, company fit, and an interview-prep briefing built from your own resume.
          </p>
          <div className="flex flex-wrap gap-6 text-sm text-slate-500">
            <div><span className="text-2xl font-bold text-slate-900">10+</span><br />readiness signals</div>
            <div><span className="text-2xl font-bold text-slate-900">5</span><br />company profiles</div>
            <div><span className="text-2xl font-bold text-slate-900">1</span><br />shareable report</div>
          </div>
        </div>
        <div id="analyze">
          <AnalyzeForm />
        </div>
      </section>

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

      <section className="grid gap-4">
        <h2 className="text-center text-2xl font-semibold text-slate-900">Why not just ask ChatGPT?</h2>
        <p className="mx-auto max-w-2xl text-center text-slate-500">
          Because a chatbot gives you a paragraph. ResumeIQ gives you a structured, shareable readiness workflow —
          scores you can track, gaps you can close, and questions you can practice.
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
    </div>
  )
}
