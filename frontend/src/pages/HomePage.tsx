import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'

const prefetchResumeEditor = () => { void import('./ResumeEditorPage').catch(() => {}) }
const secondaryTools = [
  { to: '/vault', name: 'Career Vault', description: 'Keep project notes and achievements together.' },
  { to: '/cover-letter', name: 'Cover letter', description: 'Turn your experience into a letter for a specific role.' },
  { to: '/outreach', name: 'Recruiter outreach', description: 'Draft a short email or LinkedIn message.' },
]

function ResumeEditExample() {
  return (
    <figure aria-labelledby="example-caption" className="min-w-0 rounded-xl border border-border-theme bg-surface p-5 sm:p-7">
      <figcaption id="example-caption" className="border-b border-border-theme pb-4">
        <span className="block text-sm font-semibold text-brand-700 dark:text-brand-300">Fictional example</span>
        <span className="mt-1 block text-xl font-semibold tracking-tight text-content-primary">
          A resume bullet for a database role
        </span>
      </figcaption>
      <dl className="mt-5 space-y-5">
        <div>
          <dt className="text-sm font-semibold text-content-secondary">Before</dt>
          <dd className="mt-1 text-content-secondary">Improved dashboard performance.</dd>
        </div>
        <div className="border-l-2 border-brand-500 pl-4">
          <dt className="text-sm font-semibold text-brand-700 dark:text-brand-300">After</dt>
          <dd className="mt-1 text-lg font-medium leading-snug text-content-primary">
            Added a database index that cut p95 dashboard query time from 620 ms to 140 ms.
          </dd>
        </div>
        <div className="border-t border-border-theme pt-4">
          <dt className="text-sm font-semibold text-content-secondary">Source · Project notes</dt>
          <dd className="mt-1 text-sm leading-relaxed text-content-secondary">
            <blockquote>“I added an index to the dashboard query. Its p95 time dropped from 620 ms to 140 ms.”</blockquote>
          </dd>
        </div>
      </dl>
    </figure>
  )
}

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-1 sm:px-2">
      <section aria-labelledby="home-title" className="grid items-center gap-8 py-3 sm:gap-12 lg:grid-cols-12 lg:gap-10 lg:py-10">
        <div className="min-w-0 lg:col-span-7">
          <h1 id="home-title" className="marketing-title !mt-0 max-w-[17ch] text-balance">
            Build a resume you can tailor to each job.
          </h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-content-secondary sm:text-lg">
            Start from scratch, write about your experience, and see your PDF update as you edit.
          </p>
          <div className="mt-6 flex flex-col items-start gap-4 sm:flex-row sm:items-start sm:gap-7">
            <div>
              <Link to="/resume-editor/guest" aria-describedby="build-access" className="btn-primary min-h-12"
                onMouseEnter={prefetchResumeEditor} onFocus={prefetchResumeEditor}>
                Build a resume <ArrowRight aria-hidden="true" className="h-4 w-4" />
              </Link>
              <p id="build-access" className="mt-1.5 text-sm text-content-secondary">Free PDF without an account</p>
            </div>
            <div>
              <Link to={ANALYZE_PATH} aria-describedby="analyze-access"
                className="inline-flex min-h-12 items-center rounded-sm font-semibold text-content-primary underline decoration-border-theme-strong underline-offset-4 hover:decoration-current focus-visible:outline-brand-600">
                Analyze an existing resume
              </Link>
              <p id="analyze-access" className="mt-1.5 text-sm text-content-secondary">Sign-in required</p>
            </div>
          </div>
        </div>
        <div className="lg:col-span-5"><ResumeEditExample /></div>
      </section>

      <nav aria-labelledby="other-tools-heading" className="mt-6 border-t border-border-theme pt-6 sm:mt-10">
        <h2 id="other-tools-heading" className="text-lg font-semibold text-content-primary">More tools with an account</h2>
        <ul className="mt-3 grid gap-x-8 gap-y-1 sm:grid-cols-3">
          {secondaryTools.map(({ to, name, description }) => (
            <li key={to}>
              <Link to={to} className="group block rounded-sm py-2 focus-visible:outline-brand-600">
                <span className="inline-flex items-center gap-2 font-semibold text-content-primary group-hover:underline">
                  {name}<ArrowRight aria-hidden="true" className="h-4 w-4 text-content-secondary" />
                </span>
                <span className="mt-1 block text-sm leading-relaxed text-content-secondary">{description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  )
}
