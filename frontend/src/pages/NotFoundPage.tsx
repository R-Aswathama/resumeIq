import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function NotFoundPage() {
  const { user } = useAuth()

  return (
    <section className="mx-auto max-w-xl py-16 text-center">
      <div className="text-sm font-semibold text-brand-700">PAGE NOT FOUND</div>
      <h1 className="mt-3 text-3xl font-bold text-slate-900">This page does not exist</h1>
      <p className="mt-3 text-slate-600">The link may be outdated or the address may be incomplete.</p>
      <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
        <Link to={user ? '/resume-editor' : '/'} className="btn-primary">
          {user ? 'Go to my resumes' : 'Go to homepage'}
        </Link>
        <Link to="/#analyze" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 font-semibold text-slate-700 hover:bg-slate-50">
          Analyze a resume
        </Link>
      </div>
    </section>
  )
}