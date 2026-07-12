const LINKS = {
  linkedin: 'https://www.linkedin.com/in/rasharma5076/',
  github: 'https://github.com/R-Aswathama',
  email: 'mailto:rahulsharma22459@gmail.com',
}

function LinkedInIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path d="M4.98 3.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM3 9h4v12H3zM9 9h3.8v1.7h.05c.53-.95 1.83-1.95 3.76-1.95 4.02 0 4.76 2.5 4.76 5.75V21h-4v-5.3c0-1.26-.02-2.9-1.77-2.9-1.77 0-2.04 1.38-2.04 2.8V21H9z" />
    </svg>
  )
}

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.48 2 2 6.58 2 12.26c0 4.5 2.87 8.32 6.84 9.67.5.1.68-.22.68-.48v-1.7c-2.78.62-3.37-1.2-3.37-1.2-.46-1.18-1.11-1.5-1.11-1.5-.9-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.56 2.34 1.11 2.91.85.09-.66.35-1.11.63-1.36-2.22-.26-4.55-1.14-4.55-5.07 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.7 0 0 .84-.28 2.75 1.05a9.4 9.4 0 015 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.4.2 2.44.1 2.7.64.72 1.03 1.63 1.03 2.75 0 3.94-2.34 4.8-4.57 5.06.36.32.68.94.68 1.9v2.82c0 .27.18.59.69.48A10.02 10.02 0 0022 12.26C22 6.58 17.52 2 12 2z"
      />
    </svg>
  )
}

function MailIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </svg>
  )
}

export default function Footer({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <footer className="mt-12 border-t border-slate-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 text-center text-sm text-slate-500">
          © 2026 · Designed &amp; built by Rahul Sharma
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
                Resume<span className="text-brand-600">IQ</span>
              </span>
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-700">Increase your interview chances.</p>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-500">
              AI reads your resume against the job description and shows you exactly what to fix — match scores,
              missing skills, a learning roadmap, tailored interview questions, and a shareable readiness report.
            </p>
          </div>

          {/* Created by */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Created by</h3>
            <div className="mt-4 flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-glow">
                RS
              </span>
              <div>
                <div className="font-semibold text-slate-900">Rahul Sharma</div>
                <div className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  Software Engineer · Microsoft
                </div>
              </div>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-slate-500">
              I build tools that turn a messy job hunt into clear, actionable signal. Have feedback or want to
              collaborate? Reach out on any channel.
            </p>
          </div>

          {/* Connect */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">Connect</h3>
            <ul className="mt-4 space-y-3 text-sm">
              <li>
                <a
                  href={LINKS.linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 text-slate-600 hover:text-brand-600"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition group-hover:border-brand-300 group-hover:text-brand-600">
                    <LinkedInIcon />
                  </span>
                  <span className="font-medium">LinkedIn</span>
                </a>
              </li>
              <li>
                <a
                  href={LINKS.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-center gap-3 text-slate-600 hover:text-brand-600"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition group-hover:border-brand-300 group-hover:text-brand-600">
                    <GitHubIcon />
                  </span>
                  <span className="font-medium">GitHub</span>
                </a>
              </li>
              <li>
                <a
                  href={LINKS.email}
                  className="group flex items-center gap-3 text-slate-600 hover:text-brand-600"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition group-hover:border-brand-300 group-hover:text-brand-600">
                    <MailIcon />
                  </span>
                  <span className="font-medium">Email</span>
                </a>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-200 pt-6 text-sm text-slate-500 sm:flex-row">
          <p>© 2026 · Designed &amp; built by Rahul Sharma</p>
          <div className="flex items-center gap-5">
            <a href={LINKS.github} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600">
              GitHub
            </a>
            <a href={LINKS.linkedin} target="_blank" rel="noopener noreferrer" className="hover:text-brand-600">
              LinkedIn
            </a>
          </div>
        </div>
      </div>
    </footer>
  )
}
