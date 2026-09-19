import { ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'

const LINKS = {
  linkedin: 'https://www.linkedin.com/in/rasharma5076/',
  github: 'https://github.com/R-Aswathama',
}

export default function Footer({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-6 text-center text-sm text-slate-500">
          <span>© 2026 TryResumeIQ · Built independently by Rahul Sharma</span>
          <Link to="/privacy" className="font-medium text-slate-600 hover:text-brand-600">Privacy</Link>
        </div>
      </footer>
    )
  }

  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-10 md:grid-cols-3">
          {/* Product */}
          <div>
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-white shadow-glow">🎯</span>
              <span className="text-lg">
                TryResume<span className="text-brand-600">IQ</span>
              </span>
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-700">Build your resume. Prepare for your next opportunity.</p>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
              Start from scratch, download a readable PDF, and review job-specific feedback before deciding what to change.
            </p>
          </div>

          {/* Product */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Product</h3>
            <nav className="mt-4 grid gap-3 text-sm" aria-label="Footer product links">
              <Link to="/resume-builder" className="journey-btn-quiet w-fit no-underline">Resume builder</Link>
              <Link to="/#analyze" className="journey-btn-quiet w-fit no-underline">Resume checker</Link>
              <Link to="/#resume-toolkit" className="journey-btn-quiet w-fit no-underline">All tools</Link>
              <Link to="/resume-builder#how-it-works" className="journey-btn-quiet w-fit no-underline">How it works</Link>
              <Link to="/privacy" className="journey-btn-quiet w-fit no-underline">Privacy</Link>
            </nav>
          </div>

          {/* Built by */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Built by</h3>
            <div className="mt-4 flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-lg bg-slate-900 text-sm font-semibold text-white">RS</span>
              <div>
                <div className="font-semibold text-slate-900">Rahul Sharma</div>
                <div className="text-sm text-slate-500">Independent project</div>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-500">Built to turn a messy job search into specific, reviewable next steps.</p>
            <div className="mt-4 flex items-center gap-4 text-sm">
              <a href={LINKS.linkedin} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 font-medium text-slate-600 hover:text-brand-600">
                <ExternalLink className="h-4 w-4" aria-hidden="true" /> LinkedIn
              </a>
              <a href={LINKS.github} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 font-medium text-slate-600 hover:text-brand-600">
                <ExternalLink className="h-4 w-4" aria-hidden="true" /> GitHub
              </a>
            </div>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-200 pb-14 pt-6 text-sm text-slate-500 sm:flex-row sm:pb-0 sm:pr-40">
          <p>© 2026 TryResumeIQ</p>
          <p>Private by default. Suggestions stay reviewable.</p>
        </div>
      </div>
    </footer>
  )
}
