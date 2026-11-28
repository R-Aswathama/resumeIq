import { useState } from 'react'
import { ArrowRight, Check, FileText, GraduationCap, Mail, Upload } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ANALYZE_PATH } from '../routes'
import { useAuth } from '../auth/AuthContext'
import { getResumeBuilderStartPath } from '../resumeBuilderEntry'
import { RESUME_DESIGN_PRESETS } from './ResumeEditor/resumeDesignPresets'

const SAMPLE_SECTIONS = [
  {
    name: 'Education',
    label: 'Your studies count',
    detail: 'Example University',
    supporting: 'B.S. Computer Science',
    note: 'Include relevant coursework, even before your first internship.',
    top: '14.3%',
    height: '12.6%',
  },
  {
    name: 'Projects',
    label: 'Show what you made',
    detail: 'Campus Planner',
    supporting: 'React, FastAPI, PostgreSQL',
    note: 'Describe the project, your contribution, and the tools you used.',
    top: '33.8%',
    height: '11.6%',
  },
  {
    name: 'Skills',
    label: 'Keep it specific',
    detail: 'Python, TypeScript, SQL',
    supporting: 'Skills you can explain and demonstrate',
    note: 'Use your own experience. A sample is a guide, not a claim to copy.',
    top: '55.4%',
    height: '7.6%',
  },
] as const

export function BuildResumeAction() {
  const { user, status, loading } = useAuth()
  const available = !loading && status?.resume_editor_available
  const message = loading
    ? 'Checking builder availability...'
    : !status
      ? 'Could not check builder availability. Refresh the page to try again.'
      : !status.resume_editor_available
        ? 'The resume builder is temporarily unavailable. Job-specific checking is still available.'
        : null

  return (
    <div className="min-w-0">
      {available ? (
        <Link to={getResumeBuilderStartPath(Boolean(user))} className="journey-btn-primary marketing-build-action">
          Build my resume <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      ) : (
        <button type="button" disabled className="journey-btn-primary marketing-build-action">
          Build my resume
        </button>
      )}
      {message && <p role="status" className="mt-2 max-w-sm text-sm leading-6 text-slate-600">{message}</p>}
    </div>
  )
}

export function ResumeBuilderExample() {
  const [selected, setSelected] = useState(1)
  const [imageFailed, setImageFailed] = useState(false)
  const sample = SAMPLE_SECTIONS[selected]
  const preset = RESUME_DESIGN_PRESETS.professional

  return (
    <figure className="builder-example">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 px-5 py-4">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <FileText className="h-4 w-4 text-brand-600 dark:text-brand-400" aria-hidden="true" /> Your details, on the page
        </span>
        <span className="text-xs text-slate-600 dark:text-slate-400">Interactive sample</span>
      </figcaption>
      <div className="p-4 sm:p-5">
        <div role="group" aria-label="Explore sample resume sections" className="grid gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 [grid-template-columns:repeat(auto-fit,minmax(min(100%,5.5rem),1fr))]">
          {SAMPLE_SECTIONS.map((section, index) => (
            <button
              key={section.name}
              type="button"
              aria-pressed={selected === index}
              aria-controls="builder-example-detail"
              onClick={() => setSelected(index)}
              className="builder-example-tab"
            >
              {section.name}
            </button>
          ))}
        </div>
        <div className="mt-5 grid items-start gap-4 [grid-template-columns:minmax(0,0.8fr)_minmax(0,1fr)]">
          <div id="builder-example-detail" aria-live="polite" aria-atomic="true" className="min-w-0 py-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-700 dark:text-brand-400">{sample.label}</p>
            <p className="mt-3 text-sm font-semibold leading-6 text-slate-900 dark:text-white">{sample.detail}</p>
            <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{sample.supporting}</p>
            <p className="mt-5 border-l-2 border-brand-300 dark:border-brand-700 pl-3 text-xs leading-5 text-slate-600 dark:text-slate-400">{sample.note}</p>
          </div>
          <div className="relative aspect-[17/22] overflow-hidden rounded-sm border border-slate-200 dark:border-slate-800 bg-white shadow-sm">
            {imageFailed ? (
              <p role="alert" className="p-4 text-sm leading-6 text-slate-700 dark:text-slate-300">Sample image unavailable. Open the sample PDF below to see the layout.</p>
            ) : (
              <>
                <img
                  src={preset.previewImage}
                  alt="Example student resume with education, a campus project, and skills in the Classic layout"
                  width={816}
                  height={1056}
                  decoding="async"
                  className="h-auto w-full"
                  onError={() => setImageFailed(true)}
                />
                {/* Bounds follow sections in the renderer-generated Classic sample. */}
                <span
                  aria-hidden="true"
                  className="builder-example-highlight"
                  style={{ top: sample.top, height: sample.height }}
                />
              </>
            )}
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">
          <span>Sample content, not your saved resume.</span>
          <a href={preset.previewPdf} target="_blank" rel="noreferrer" className="journey-btn-quiet text-xs">
            Open sample PDF <span className="sr-only">(new tab)</span>
          </a>
        </div>
      </div>
    </figure>
  )
}

export function ResumeBuilderHero({ landing = false }: { landing?: boolean }) {
  const { status, loading } = useAuth()
  return (
    <section id="build-resume" aria-labelledby="builder-hero-heading" className="marketing-hero">
      <div className="min-w-0">
        <p className="marketing-eyebrow">Resume builder &amp; job application feedback</p>
        <h1 id="builder-hero-heading" className="marketing-title">
          {landing ? <>Build your resume, <span>one section at a time.</span></> : <>Build a resume for <span>your next opportunity.</span></>}
        </h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 sm:text-lg sm:leading-8">
          Start from scratch with guided sections and a live PDF preview. Already have a resume?
          Check it against a job description and see what to improve.
        </p>
        <div className="mt-7 grid items-start gap-3 sm:flex sm:flex-wrap">
          <BuildResumeAction />
          <Link to={ANALYZE_PATH} className="journey-btn-secondary marketing-check-action">Check against a job</Link>
        </div>
        <p className="mt-4 max-w-lg text-sm leading-6 text-slate-600">
          No resume or job description needed to build. Free PDF download; sign in to save your work.
        </p>
        <p className="mt-6 max-w-lg border-l-2 border-brand-200 pl-4 text-sm leading-6 text-slate-600">
          <strong className="font-semibold text-slate-900">No work experience yet?</strong>{' '}
          Start with your education, projects, volunteering, and campus activities.
        </p>
        {!loading && status?.resume_editor_available && status.cover_letter_available && (
          <Link to={landing ? '/resume-builder#cover-letter' : '/#cover-letter'} className="journey-btn-quiet mt-3 -ml-2">
            <Mail className="h-4 w-4 shrink-0" aria-hidden="true" /> Need a cover letter?
          </Link>
        )}
      </div>
      <ResumeBuilderExample />
    </section>
  )
}

export function ResumeBuilderSteps() {
  const steps = [
    { title: 'Add your details', body: 'Start fresh or import a resume. Add education, projects, skills, and any experience you want to include.' },
    { title: 'Preview as you edit', body: 'See your actual PDF beside your sections. Refine the wording and check the layout before you download.' },
    { title: 'Download your PDF', body: 'Get your finished resume without an account. Sign in when you want to save a draft and come back later.' },
  ]
  return (
    <section id="how-it-works" aria-labelledby="builder-steps-heading" className="marketing-section">
      <p className="marketing-eyebrow">How it works</p>
      <h2 id="builder-steps-heading" className="marketing-heading">From a blank page to a resume you can use.</h2>
      <ol className="mt-8 grid gap-7 md:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step.title} className="border-t border-slate-200 pt-5">
            <span className="text-sm font-semibold text-brand-700">Step {index + 1}</span>
            <h3 className="mt-3 text-lg font-semibold text-slate-900">{step.title}</h3>
            <p className="mt-2 text-sm leading-7 text-slate-600">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

export function CoverLetterFeature() {
  const { user, status, loading } = useAuth()
  if (loading || !status?.resume_editor_available || !status.cover_letter_available) return null
  const canStart = Boolean(user) || status.sign_in_available
  const href = user ? '/resume-editor' : `/login?next=${encodeURIComponent('/resume-editor')}`

  return (
    <section id="cover-letter" aria-labelledby="cover-letter-heading" className="marketing-section grid items-center gap-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,18rem)]">
      <div className="min-w-0">
        <p className="marketing-eyebrow inline-flex items-center gap-2">
          <Mail className="h-4 w-4 shrink-0" aria-hidden="true" /> Alongside your resume
        </p>
        <h2 id="cover-letter-heading" className="marketing-heading">Cover letters</h2>
        <p className="mt-3 max-w-xl text-base leading-7 text-slate-600">
          Draft a tailored letter from your resume and a job description. Review and personalize it before sending.
        </p>
      </div>
      <div className="min-w-0">
        {canStart ? (
          <Link to={href} aria-describedby="cover-letter-start-help" className="journey-btn-secondary min-h-12">
            Write a cover letter <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
          </Link>
        ) : (
          <button type="button" disabled aria-describedby="cover-letter-start-help" className="journey-btn-secondary min-h-12">
            Write a cover letter
          </button>
        )}
        {canStart ? (
          <p id="cover-letter-start-help" className="mt-3 text-sm leading-6 text-slate-600">
            {user ? 'Choose' : 'Sign in, choose'} or create a resume, then select Cover letter under Resume tools.
          </p>
        ) : (
          <p id="cover-letter-start-help" role="status" className="mt-3 text-sm leading-6 text-slate-600">
            Sign-in is temporarily unavailable. Please try again later to use cover letters.
          </p>
        )}
      </div>
    </section>
  )
}

export function ResumeBuilderTemplates() {
  const { status } = useAuth()
  const presets = status?.resume_editor_available && status.resume_template_gallery_available
    ? Object.values(RESUME_DESIGN_PRESETS)
    : [RESUME_DESIGN_PRESETS.professional]
  const [failedImages, setFailedImages] = useState<string[]>([])
  return (
    <section aria-labelledby="builder-templates-heading" className="marketing-section">
      <div className="max-w-2xl">
        <p className="marketing-eyebrow">The finished document</p>
        <h2 id="builder-templates-heading" className="marketing-heading">Your story. A clean, readable layout.</h2>
        <p className="mt-3 text-base leading-7 text-slate-600">
          Start with the Classic layout as a guest. These samples are generated by the same PDF renderer as your resume.
          {presets.length > 1 && ' Sign in to choose from more layouts.'}
        </p>
      </div>
      <div className="mt-7 grid gap-6 sm:grid-cols-3">
        {presets.map((preset) => (
          <figure key={preset.id} className="min-w-0">
            <a href={preset.previewPdf} target="_blank" rel="noreferrer" className="marketing-template">
              {failedImages.includes(preset.id) ? (
                <span role="alert" className="p-5 text-sm leading-6 text-slate-700">Sample image unavailable. Open the {preset.name} sample PDF.</span>
              ) : (
                <img
                  src={preset.previewImage}
                  alt={`${preset.name} sample resume`}
                  width={816}
                  height={1056}
                  loading="lazy"
                  decoding="async"
                  className="h-auto w-full"
                  onError={() => setFailedImages((current) => [...current, preset.id])}
                />
              )}
              <span className="sr-only">Open {preset.name} sample PDF in a new tab</span>
            </a>
            <figcaption className="mt-4">
              <h3 className="font-semibold text-slate-900">{preset.name}</h3>
              <p className="mt-1 text-sm leading-6 text-slate-600">{preset.description}</p>
              <p className="mt-1 text-xs leading-5 text-brand-700">{preset.id === 'professional' ? 'Available without an account' : 'Sign in to use this layout'}</p>
            </figcaption>
          </figure>
        ))}
        {presets.length === 1 && (
          <div className="flex flex-col justify-center sm:col-span-2 sm:pl-6">
            <GraduationCap className="h-7 w-7 text-brand-600" aria-hidden="true" />
            <h3 className="mt-4 text-xl font-semibold text-slate-900">You do not need a long work history.</h3>
            <p className="mt-3 max-w-lg text-base leading-7 text-slate-600">
              A class project, club responsibility, or volunteering experience can show what you contributed.
              Describe what you actually did, rather than filling space with claims you cannot support.
            </p>
          </div>
        )}
      </div>
    </section>
  )
}

export function ResumeBuilderQuestions() {
  const questions = [
    { question: 'Can I build a resume without work experience?', answer: 'Yes. Start with your education, projects, skills, volunteering, or campus activities. Only include experience you actually have; you do not need to fill every section.' },
    { question: 'Do I need a job description?', answer: 'Not to build or edit a resume. A job description is needed for the separate job-specific checker, so its feedback is relevant to that role.' },
    { question: 'Is the PDF download free?', answer: 'Yes. When the builder is available, you can create or import a resume and download the finished PDF without signing in. Sign in to save drafts to your account and use account-only tools.' },
    { question: 'Is my guest draft saved to an account?', answer: 'No. Guest drafts are temporary browser-tab work, not saved account resumes. Download your PDF before refreshing or closing the tab, or sign in to save a draft so you can return to it later.' },
    { question: 'Will the tool invent experience for me?', answer: 'You control the contents of your resume. Review any suggested changes and only use statements you can support. A job requirement or an AI suggestion is not proof that you have that experience.' },
  ]
  return (
    <section aria-labelledby="builder-faq-heading" className="marketing-section grid gap-7 lg:grid-cols-[0.7fr_1.3fr]">
      <div>
        <p className="marketing-eyebrow">Before you start</p>
        <h2 id="builder-faq-heading" className="marketing-heading">A few useful answers.</h2>
        <Link to="/privacy" className="journey-btn-quiet mt-3 -ml-2">How we handle your data</Link>
      </div>
      <div className="divide-y divide-slate-200 border-y border-slate-200">
        {questions.map(({ question, answer }) => (
          <details key={question} className="py-2">
            <summary className="journey-disclosure px-0 py-3 text-base">{question}</summary>
            <p className="pb-4 pr-3 text-sm leading-7 text-slate-600">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

export function ResumeBuilderClosing() {
  return (
    <section id="build-resume-end" aria-labelledby="builder-closing-heading" className="marketing-closing">
      <div>
        <p className="marketing-eyebrow">Your next step</p>
        <h2 id="builder-closing-heading" className="marketing-heading">Start with what you have.</h2>
        <p className="mt-3 text-base leading-7 text-slate-600">You bring the experience. We help you put it on the page.</p>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
          <li className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Guided sections</li>
          <li className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-emerald-700" aria-hidden="true" /> PDF preview</li>
          <li className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-emerald-700" aria-hidden="true" /> Free download</li>
        </ul>
      </div>
      <BuildResumeAction />
    </section>
  )
}

export function ResumeImportLink() {
  const { user, status, loading } = useAuth()
  if (loading || !status?.resume_editor_available) return null
  return (
    <Link to={getResumeBuilderStartPath(Boolean(user), 'upload')} className="journey-btn-quiet -ml-2">
      <Upload className="h-4 w-4 shrink-0" aria-hidden="true" /> Import and edit instead
    </Link>
  )
}
