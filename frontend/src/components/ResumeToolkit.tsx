import { ArrowRight, ClipboardCheck, FilePlus2, LayoutTemplate, Mail, ScanSearch, Target } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'

export default function ResumeToolkit() {
  const { user, status, loading } = useAuth()
  const editorAvailable = !loading && Boolean(status?.resume_editor_available)
  const galleryAvailable = Boolean(status?.resume_template_gallery_available)
  const styleAvailable = Boolean(status?.resume_style_panel_available)
  const accountPath = user ? '/resume-editor' : `/login?next=${encodeURIComponent('/resume-editor')}`
  const accountAccess = Boolean(user) || Boolean(status?.sign_in_available)
  const tools = [
    {
      id: 'analyze', show: true, Icon: ScanSearch, title: 'Job-fit analysis',
      body: 'Compare your resume with a real job description for ATS alignment, missing skills, and next steps.',
      href: '/#analyze', cta: 'Analyze a resume', accountOnly: false,
    },
    {
      id: 'build', show: editorAvailable, Icon: FilePlus2, title: 'Guided resume builder',
      body: 'Start from scratch or import a resume. Edit section by section beside an exact PDF preview.',
      href: user ? '/resume-editor/new' : '/resume-editor/guest', cta: 'Start building', accountOnly: false,
    },
    {
      id: 'tailor', show: editorAvailable, Icon: Target, title: 'Tailor to a job',
      body: 'Get job-specific keyword guidance and section-by-section placement tips.',
      href: accountPath, cta: 'Tailor a resume', accountOnly: true,
      instruction: 'Open Tailor to a job under Resume tools.',
    },
    {
      id: 'review', show: editorAvailable, Icon: ClipboardCheck, title: 'Review my resume',
      body: 'Review quality and structure without a job description, then address issues in the editor.',
      href: accountPath, cta: 'Review a resume', accountOnly: true,
      instruction: 'Open Review my resume under Resume tools.',
    },
    {
      id: 'cover-letter', show: editorAvailable && Boolean(status?.cover_letter_available), Icon: Mail, title: 'Cover letter',
      body: 'Draft a tailored letter from your resume and a job description. Review it before sending.',
      href: accountPath, cta: 'Write a cover letter', accountOnly: true,
      instruction: 'Open Cover letter under Resume tools.',
    },
    {
      id: 'templates', show: editorAvailable && (galleryAvailable || styleAvailable), Icon: LayoutTemplate, title: 'Templates & style',
      body: galleryAvailable && styleAvailable
        ? 'Choose a layout and adjust its appearance without rewriting your resume.'
        : galleryAvailable
          ? 'Choose a resume layout without rewriting your content.'
          : 'Adjust fonts, colors, spacing, and appearance without rewriting your content.',
      href: accountPath, cta: galleryAvailable ? 'Browse templates' : 'Open style settings', accountOnly: true,
      instruction: 'Open Design in the resume editor.',
    },
  ].filter((tool) => tool.show)

  return (
    <section id="resume-toolkit" aria-labelledby="toolkit-heading" className="grid scroll-mt-24 gap-6">
      <div>
        <p className="marketing-eyebrow">All your tools</p>
        <h2 id="toolkit-heading" className="marketing-heading">Your resume toolkit</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Build, tailor, review, and prepare. Account tools start with a resume you choose or create in your workspace.
        </p>
        {loading && <p role="status" className="mt-2 text-sm text-slate-600">Checking which tools are available...</p>}
        {!loading && !status && <p role="status" className="mt-2 text-sm text-slate-600">Could not load available tools. Refresh the page to try again.</p>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tools.map(({ id, Icon, title, body, href, cta, accountOnly, instruction }) => (
          <article key={id} aria-labelledby={`tool-${id}`} className="card flex min-w-0 flex-col p-5">
            <Icon className="h-5 w-5 text-brand-600" aria-hidden="true" />
            <h3 id={`tool-${id}`} className="mt-4 font-semibold text-slate-900">{title}</h3>
            <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{body}</p>
            <div className="mt-4">
              {accountOnly && !accountAccess ? (
                <>
                  <button type="button" disabled aria-describedby={`tool-${id}-help`} className="journey-btn-secondary">{cta}</button>
                  <p id={`tool-${id}-help`} className="mt-2 text-xs leading-5 text-slate-600">
                    Sign-in is temporarily unavailable. Please try again later to use this tool.
                  </p>
                </>
              ) : (
                <>
                  <Link to={href} aria-describedby={accountOnly ? `tool-${id}-help` : undefined} className="journey-btn-quiet -ml-2">
                    {cta} <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </Link>
                  {accountOnly && (
                    <p id={`tool-${id}-help`} className="mt-1 text-xs leading-5 text-slate-600">
                      {user ? 'Choose' : 'Sign in, then choose'} or create a resume. {instruction}
                    </p>
                  )}
                </>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
