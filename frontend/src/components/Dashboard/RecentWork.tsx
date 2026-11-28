import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ANALYZE_PATH } from '../../routes'

interface RecentItem {
  key: string
  id: string
  kind: 'report' | 'resume'
  title: string
  company: string | null
  dateIso: string
}

interface Props {
  items: RecentItem[]
  loading: boolean
  error: string | null
  retry: () => void
  canCreate: boolean
  canWriteLetter: boolean
}

export default function RecentWork({ items, loading, error, retry, canCreate, canWriteLetter }: Props) {
  const empty = !loading && !error && items.length === 0
  const textLink = 'inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300'

  return (
    <section aria-labelledby="workspace-heading" className="mx-auto w-full max-w-5xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="workspace-heading" className="text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">Workspace</h1>
        {canCreate && !empty && <Link to="/resume-editor/new" className={textLink}>New resume</Link>}
      </header>

      {error && <div role="alert" className="flex flex-wrap items-center gap-x-4 rounded-lg border border-amber-300 px-4 text-sm text-amber-900 dark:border-amber-800 dark:text-amber-200">
        {error}<button type="button" className={textLink} onClick={retry}>Try again</button>
      </div>}
      {loading && <p role="status" className="text-sm text-slate-600 dark:text-zinc-300">Loading recent work…</p>}
      {empty && <div className="border-y border-slate-200 py-6 dark:border-zinc-800">
        <h2 className="mb-4 text-xl font-semibold dark:text-white">{canCreate ? 'Create your first resume' : 'Start your first job analysis'}</h2>
        <Link className="btn-primary" to={canCreate ? '/resume-editor/new' : ANALYZE_PATH}>{canCreate ? 'Create a resume' : 'Analyze a resume'}</Link>
      </div>}
      {items.length > 0 && <section aria-labelledby="recent-work-heading">
        <h2 id="recent-work-heading" className="mb-2 text-lg font-semibold dark:text-white">Recent work</h2>
        <ol className="divide-y divide-slate-200 border-y border-slate-200 dark:divide-zinc-800 dark:border-zinc-800">
          {items.map((item, index) => {
            const draft = item.kind === 'resume'
            const date = new Date(item.dateIso)
            return <li key={item.key}>
              <Link to={`/${item.kind}/${encodeURIComponent(item.id)}`} className="group flex min-h-16 items-center justify-between gap-4 rounded-sm px-2 py-3 hover:bg-slate-50 focus-visible:outline-brand-600 dark:hover:bg-zinc-900">
                <div className="min-w-0">
                  <span className="block break-words font-semibold leading-tight text-slate-900 dark:text-white">{item.title}</span>
                  <span className="mt-1 block text-sm text-slate-600 dark:text-zinc-400">
                    {draft ? 'Resume' : 'Report'}{item.company && item.company !== item.title && ` · ${item.company}`}
                    {!Number.isNaN(date.getTime()) && <> · {draft ? 'Last edited' : 'Analyzed'} <time dateTime={item.dateIso}>{date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time></>}
                  </span>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-brand-700 dark:text-brand-300">
                  {index === 0 && (draft ? 'Open draft' : 'Open report')}<ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
            </li>
          })}
        </ol>
      </section>}
      <div className="flex flex-wrap gap-x-6">
        {!empty && <Link className={textLink} to="/dashboard?view=all">Browse all saved work</Link>}
        {(!empty || canCreate) && <Link className={textLink} to={ANALYZE_PATH}>Analyze a resume</Link>}
        <Link className={textLink} to="/vault">Career Vault</Link>
        {canWriteLetter && <Link className={textLink} to="/cover-letter">Cover letter</Link>}
        <Link className={textLink} to="/outreach">Recruiter outreach</Link>
      </div>
    </section>
  )
}
