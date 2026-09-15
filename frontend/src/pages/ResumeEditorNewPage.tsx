import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, FileText, Upload } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { createManualResume, importManualResume } from '../api/client'
import { useAuth } from '../auth/AuthContext'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import { getResumeBuilderStartPath, INVALID_RESUME_START_NOTICE, parseResumeStartIntent } from '../resumeBuilderEntry'
import type { ResumeStartMethod } from '../resumeBuilderEntry'

export default function ResumeEditorNewPage() {
  const { user, status, loading, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const startIntent = parseResumeStartIntent(location.search)
  const [method, setMethod] = useState<ResumeStartMethod | null>(startIntent.method)
  const [fullName, setFullName] = useState('')
  const fullNameEdited = useRef(false)
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user || fullNameEdited.current) return
    setFullName((value) => value || user.display_name?.trim() || '')
  }, [user])

  useEffect(() => {
    setMethod(startIntent.method)
    setError(null)
  }, [startIntent.key, startIntent.method])

  if (loading) {
    return <div className="grid place-items-center py-24 text-slate-500">Checking your account...</div>
  }

  if (!status?.resume_editor_available) {
    return (
      <StatePanel title="Resume Builder is temporarily unavailable" body="Please try again later.">
        <Link to="/" className="btn-primary mt-6">Back to analysis</Link>
      </StatePanel>
    )
  }

  if (!user) {
    return (
      <StatePanel title="Sign in to create a resume" body="Resume drafts are private and saved to your account so you can continue later.">
        {startIntent.invalid && <p className="mt-4 text-sm text-slate-600" role="status">{INVALID_RESUME_START_NOTICE}</p>}
        <button type="button" className="btn-primary mt-6" onClick={() => signIn(startIntent.method ? getResumeBuilderStartPath(true, startIntent.method) : '/resume-editor/new')}>
          Continue to sign in
        </button>
        <p className="mt-4 text-sm text-slate-600">
          Just want a quick PDF?{' '}
          <Link to={startIntent.method ? getResumeBuilderStartPath(false, startIntent.method) : '/resume-editor/guest'} className="font-semibold text-brand-700 hover:text-brand-800">
            Try it without an account
          </Link>
        </p>
      </StatePanel>
    )
  }

  async function openCreatedResume(operation: () => ReturnType<typeof createManualResume>) {
    if (working) return
    setWorking(true)
    setError(null)
    try {
      const created = await operation()
      if (!created.resume_id) throw new Error('We could not open the new resume. Please try again.')
      navigate(`/resume/${created.resume_id}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create this resume.')
      setWorking(false)
    }
  }

  function chooseMethod(nextMethod: ResumeStartMethod) {
    setMethod(nextMethod)
    setError(null)
  }

  function selectFile(file: File | null) {
    setSourceFile(null)
    setError(null)
    if (!file) return
    const fileError = getResumeFileError(file)
    if (fileError) {
      setError(fileError)
      return
    }
    setSourceFile(file)
  }

  return (
    <section className="mx-auto max-w-4xl py-4">
      <Link to="/resume-editor" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My resumes
      </Link>

      <header className="mt-2 border-b border-slate-200 pb-6">
        <div className="text-sm font-semibold text-brand-700">NEW RESUME</div>
        <h1 className="mt-1 text-3xl font-bold text-slate-900">How do you want to start?</h1>
        <p className="mt-2 max-w-2xl leading-7 text-slate-600">
          Import what you already have or begin with a guided blank resume.
        </p>
      </header>

      {startIntent.invalid && <p className="mt-5 text-sm text-slate-600" role="status">{INVALID_RESUME_START_NOTICE}</p>}

      <div className="mt-7 grid gap-4 sm:grid-cols-2" role="group" aria-label="Resume starting method">
        <button
          type="button"
          aria-pressed={method === 'upload'}
          onClick={() => chooseMethod('upload')}
          className={`min-h-40 border p-5 text-left transition ${method === 'upload' ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:border-brand-300'}`}
        >
          <Upload className="h-6 w-6 text-brand-600" aria-hidden="true" />
          <span className="mt-4 block text-lg font-semibold text-slate-900">Use an existing resume</span>
          <span className="mt-2 block text-sm leading-6 text-slate-600">Upload a file, then review and update the information before saving or downloading.</span>
        </button>
        <button
          type="button"
          aria-pressed={method === 'scratch'}
          onClick={() => chooseMethod('scratch')}
          className={`min-h-40 border p-5 text-left transition ${method === 'scratch' ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:border-brand-300'}`}
        >
          <FileText className="h-6 w-6 text-brand-600" aria-hidden="true" />
          <span className="mt-4 block text-lg font-semibold text-slate-900">Start from scratch</span>
          <span className="mt-2 block text-sm leading-6 text-slate-600">Enter your contact details, education, projects, skills, and experience one section at a time.</span>
        </button>
      </div>

      {(method === 'upload' || sourceFile !== null) && (
        <form hidden={method !== 'upload'} className="mt-6 border border-slate-200 bg-white p-5 sm:p-6" onSubmit={(event) => {
          event.preventDefault()
          if (sourceFile) void openCreatedResume(() => importManualResume(sourceFile))
        }}>
          <h2 className="text-lg font-semibold text-slate-900">Upload your current resume</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">We will use the file to prefill your resume. Review each field, especially if the original uses columns, tables, or unusual formatting.</p>
          <label className="mt-5 block">
            <span className="label">Resume file</span>
            <input
              type="file"
              accept={RESUME_FILE_ACCEPT}
              className="input"
              aria-describedby="resume-import-help"
              onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
            />
          </label>
          <p id="resume-import-help" className="mt-2 text-xs text-slate-500">PDF, DOCX, TXT, or MD. Maximum 10 MB. The original file is not retained.</p>
          {error && <p className="mt-4 text-sm text-rose-700" role="alert">{error}</p>}
          <button type="submit" className="btn-primary mt-5" disabled={!sourceFile || working}>
            {working ? 'Importing resume...' : 'Import and continue'}
          </button>
        </form>
      )}

      {method === 'scratch' && (
        <form className="mt-6 border border-slate-200 bg-white p-5 sm:p-6" onSubmit={(event) => {
          event.preventDefault()
          const candidateName = fullName.trim()
          if (candidateName) void openCreatedResume(() => createManualResume(candidateName))
        }}>
          <h2 className="text-lg font-semibold text-slate-900">Start with your name</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Use the name you want employers to see. You will add the rest one section at a time.</p>
          <label className="mt-5 block max-w-lg">
            <span className="label">Full name</span>
            <input
              className="input"
              value={fullName}
              maxLength={200}
              autoComplete="name"
              required
              onChange={(event) => { fullNameEdited.current = true; setFullName(event.target.value) }}
            />
          </label>
          {error && <p className="mt-4 text-sm text-rose-700" role="alert">{error}</p>}
          <button type="submit" className="btn-primary mt-5" disabled={!fullName.trim() || working}>
            {working ? 'Creating resume...' : 'Create resume and continue'}
          </button>
        </form>
      )}
    </section>
  )
}

function StatePanel({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return <section className="mx-auto max-w-xl py-16 text-center"><h1 className="text-2xl font-semibold text-slate-900">{title}</h1><p className="mt-3 text-slate-600">{body}</p>{children}</section>
}