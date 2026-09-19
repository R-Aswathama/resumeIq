import { useEffect, useRef, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import { FileText, LoaderCircle, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { analyze } from '../api/client'
import { clearTransientReview, saveTransientReview } from '../transientReview'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'

// Match the analysis API's minimum after trimming whitespace.
const MIN_JD_CHARACTERS = 30

function getJobDescriptionError(mode: 'text' | 'url', text: string, url: string): string | null {
  if (mode === 'text') {
    if (!text.trim()) return 'Paste the full job description to continue.'
    if (Array.from(text.trim()).length < MIN_JD_CHARACTERS) {
      return `Paste at least ${MIN_JD_CHARACTERS} characters from the job description.`
    }
    return null
  }
  if (!url.trim()) return 'Add the job posting link to continue.'
  const message = 'Enter a complete job link starting with http:// or https://.'
  if (!/^https?:\/\//i.test(url.trim())) return message
  try {
    const parsed = new URL(url.trim())
    return parsed.hostname && ['http:', 'https:'].includes(parsed.protocol) ? null : message
  } catch (error) {
    if (error instanceof TypeError) return message
    throw error
  }
}

export default function AnalyzeForm() {
  const navigate = useNavigate()
  const { loading: authLoading } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const uploadButtonRef = useRef<HTMLButtonElement>(null)
  const jdTextRef = useRef<HTMLTextAreaElement>(null)
  const jdUrlRef = useRef<HTMLInputElement>(null)
  const submissionInFlight = useRef(false)

  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [jdMode, setJdMode] = useState<'text' | 'url'>('text')
  const [jdText, setJdText] = useState('')
  const [jdUrl, setJdUrl] = useState('')
  const [jdTouched, setJdTouched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [longWait, setLongWait] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const jdError = getJobDescriptionError(jdMode, jdText, jdUrl)
  const canSubmit = !!file && !fileError && !jdError && !loading && !authLoading
  const jdEmpty = !(jdMode === 'text' ? jdText : jdUrl).trim()
  const requirements = authLoading
    ? 'Checking your account before starting the analysis...'
    : fileError
      ? 'Choose a valid resume file to continue.'
      : !file && jdEmpty
        ? 'Add a resume and job description to continue.'
        : !file
          ? 'Choose a resume file to continue.'
          : jdError ?? 'Ready to analyze your resume against this job.'
  const uploadDescription = [
    'resume-upload-help',
    ...(file ? ['resume-selected-file'] : []),
    ...(fileError ? ['resume-upload-error'] : []),
  ].join(' ')

  useEffect(() => {
    if (!loading) return
    const timeout = window.setTimeout(() => setLongWait(true), 20_000)
    return () => window.clearTimeout(timeout)
  }, [loading])

  function rejectFile(message: string) {
    setFile(null)
    setFileError(message)
    setError(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
    uploadButtonRef.current?.focus()
  }

  function selectFile(nextFile: File | undefined) {
    if (submissionInFlight.current || !nextFile) return
    const issue = getResumeFileError(nextFile)
    if (issue) {
      rejectFile(issue)
      return
    }
    setFile(nextFile)
    setFileError(null)
    setError(null)
  }

  function onDrop(e: DragEvent<HTMLButtonElement>) {
    e.preventDefault()
    setDragOver(false)
    if (submissionInFlight.current) return
    if (e.dataTransfer.files.length !== 1) {
      rejectFile('Choose one resume file at a time.')
      return
    }
    selectFile(e.dataTransfer.files[0])
  }

  function changeJdMode(mode: 'text' | 'url') {
    setJdMode(mode)
    setJdTouched(false)
    setError(null)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (submissionInFlight.current || authLoading) return
    if (!file) {
      rejectFile(fileError ?? 'Please upload your resume first.')
      return
    }
    const issue = getResumeFileError(file)
    if (issue) {
      rejectFile(issue)
      return
    }
    if (jdError) {
      setJdTouched(true)
      if (jdMode === 'text') jdTextRef.current?.focus()
      else jdUrlRef.current?.focus()
      return
    }
    submissionInFlight.current = true
    setLoading(true)
    setLongWait(false)
    setError(null)
    try {
      const res = await analyze({
        resume: file,
        jdText: jdMode === 'text' ? jdText.trim() : undefined,
        jdUrl: jdMode === 'url' ? jdUrl.trim() : undefined,
      })
      if (res.persisted) clearTransientReview()
      else saveTransientReview(res)
      navigate(res.persisted && res.id ? `/report/${res.id}` : '/review', { state: { report: res } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Analysis could not finish. Please try again.')
    } finally {
      submissionInFlight.current = false
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Resume readiness analysis" className="card journey-panel grid min-w-0 gap-6">
      <fieldset disabled={loading} aria-busy={loading} className="grid min-w-0 gap-6">
        <div className="min-w-0">
          <label htmlFor="resume-upload" className="journey-label">Your resume</label>
          <input
            id="resume-upload"
            ref={fileInputRef}
            type="file"
            accept={RESUME_FILE_ACCEPT}
            tabIndex={-1}
            aria-invalid={Boolean(fileError)}
            aria-describedby={uploadDescription}
            className="sr-only"
            onChange={(e) => selectFile(e.target.files?.[0])}
          />
          <button
            type="button"
            ref={uploadButtonRef}
            aria-label={file ? 'Replace resume file' : 'Choose resume file'}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              if (!submissionInFlight.current) setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            aria-invalid={Boolean(fileError)}
            aria-describedby={uploadDescription}
            data-drag-over={dragOver}
            className="journey-upload"
          >
            {file ? (
              <div id="resume-selected-file" className="w-full min-w-0 text-slate-800">
                <FileText className="mx-auto h-6 w-6 text-brand-600" aria-hidden="true" />
                <div className="journey-subheading mt-2">{file.name}</div>
                <div className="journey-copy mt-1">
                  {file.size < 1024 ? `${file.size} bytes` : `${Math.ceil(file.size / 1024)} KB`} · File selected
                </div>
                <div className="mt-1 text-sm font-medium text-brand-700">Choose another file to replace</div>
              </div>
            ) : (
              <div className="journey-copy">
                <Upload className="mx-auto h-6 w-6 text-brand-600" aria-hidden="true" />
                <div className="mt-2">
                  <span className="font-medium text-brand-600">Choose a file</span> or drag and drop
                </div>
              </div>
            )}
          </button>
          <p id="resume-upload-help" className="journey-copy mt-2">PDF, DOCX, TXT, or MD · up to 10 MB</p>
          {fileError && <p id="resume-upload-error" role="alert" className="journey-copy mt-2 text-rose-700">{fileError}</p>}
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={jdMode === 'text' ? 'job-description-text' : 'job-description-url'} className="journey-label mb-0">Job description</label>
            <div className="inline-flex max-w-full flex-wrap rounded-2xl border border-slate-200 bg-slate-50 p-0.5" role="group" aria-label="Job description input method">
              <button
                type="button"
                onClick={() => changeJdMode('text')}
                aria-pressed={jdMode === 'text'}
                className="journey-tab"
              >
                Paste text
              </button>
              <button
                type="button"
                onClick={() => changeJdMode('url')}
                aria-pressed={jdMode === 'url'}
                className="journey-tab"
              >
                Job link
              </button>
            </div>
          </div>
          {jdMode === 'text' ? (
            <textarea
              id="job-description-text"
              ref={jdTextRef}
              className="journey-input min-h-[140px] resize-y"
              placeholder="Paste the full job description here…"
              value={jdText}
              aria-describedby={jdTouched && jdError ? 'job-description-help job-description-error' : 'job-description-help'}
              aria-invalid={jdTouched && Boolean(jdError)}
              onBlur={() => setJdTouched(true)}
              onChange={(e) => { setJdText(e.target.value); setError(null) }}
            />
          ) : (
            <input
              id="job-description-url"
              ref={jdUrlRef}
              type="url"
              inputMode="url"
              className="journey-input"
              placeholder="https://careers.company.com/job/12345"
              value={jdUrl}
              aria-describedby={jdTouched && jdError ? 'job-description-help job-description-error' : 'job-description-help'}
              aria-invalid={jdTouched && Boolean(jdError)}
              onBlur={() => setJdTouched(true)}
              onChange={(e) => { setJdUrl(e.target.value); setError(null) }}
            />
          )}
          <p id="job-description-help" className="journey-copy mt-2">
            {jdMode === 'text'
              ? 'Include the responsibilities and requirements, not just the job title.'
              : 'Use a public job posting. If the link cannot be read, switch to Paste text.'}
          </p>
          {jdTouched && jdError && <p id="job-description-error" role="alert" className="journey-copy mt-2 text-rose-700">{jdError}</p>}
        </div>
      </fieldset>

      <div id="analysis-status" role="status" aria-label="Analysis progress" aria-live="polite" aria-atomic="true" className={loading ? 'flex gap-3 rounded-xl border border-brand-300 bg-brand-50 p-4' : 'sr-only'}>
        {loading && (
          <>
            <LoaderCircle className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-brand-600 motion-reduce:animate-none" aria-hidden="true" />
            <div>
              <p className="journey-subheading text-brand-700">{longWait ? 'Still waiting for your report' : 'Preparing your readiness review'}</p>
              <p className="journey-copy mt-1">
                {longWait
                  ? 'The request is still in progress. Keep this page open; you do not need to submit again.'
                  : 'Keep this page open. We will open your report when it is ready.'}
              </p>
            </div>
          </>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-700">
          <p className="font-medium">{error}</p>
          <p className="mt-1 leading-6">Your resume selection and job description are still here. Review them or try the analysis again.</p>
        </div>
      )}

      {!loading && (
        <p id="analysis-requirements" aria-live="polite" className={`journey-copy ${canSubmit ? 'text-emerald-700' : ''}`}>{requirements}</p>
      )}
      <button type="submit" className="journey-btn-primary w-full" disabled={!canSubmit} aria-describedby={loading ? 'analysis-status' : 'analysis-requirements'}>
        {loading ? 'Analyzing…' : error ? 'Try analysis again' : 'Analyze my readiness →'}
      </button>
    </form>
  )
}
