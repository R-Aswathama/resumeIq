import { useEffect, useRef, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import { FileText, LoaderCircle, Upload } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import AnalysisProgress from './AnalysisProgress'
import { useAuth } from '../auth/AuthContext'
import { analyze } from '../api/client'
import { clearFlow, startFlow } from '../api/tracing'
import { clearTransientReview, saveTransientReview } from '../transientReview'
import { saveAnalysisJdContext } from '../analysisJdStorage'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import { resolveJdUrlFallback, type JdUrlFallbackInfo } from '../jobUrlFallback'
import JdUrlFallbackBanner from './JdUrlFallbackBanner'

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
  const [urlFallback, setUrlFallback] = useState<JdUrlFallbackInfo | null>(null)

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
    if (mode === 'url') setUrlFallback(null)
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
    const flowId = startFlow('analyze')
    try {
      const jdTextVal = jdMode === 'text' ? jdText.trim() : undefined
      const jdUrlVal = jdMode === 'url' ? jdUrl.trim() : undefined
      const res = await analyze({
        resume: file,
        jdText: jdTextVal,
        jdUrl: jdUrlVal,
        ...(jdMode === 'text' && urlFallback?.company ? { company: urlFallback.company } : {}),
        ...(jdMode === 'text' && urlFallback?.role ? { role: urlFallback.role } : {}),
      })
      const activeJd = {
        reportId: res.id ?? null,
        jdText: jdTextVal,
        jdUrl: jdUrlVal ?? urlFallback?.sourceUrl,
        targetCompany: res.result.target_company ?? urlFallback?.company ?? undefined,
        targetRole: res.result.target_role ?? urlFallback?.role ?? undefined,
      }
      saveAnalysisJdContext(activeJd)
      if (res.persisted) clearTransientReview()
      else saveTransientReview(res)
      navigate(res.persisted && res.id ? `/report/${res.id}` : '/review', {
        state: {
          report: res,
          ...activeJd,
        },
      })
    } catch (err) {
      if (jdMode === 'url') {
        const fallback = resolveJdUrlFallback(err, jdUrl)
        if (fallback) {
          setUrlFallback(fallback)
          setJdMode('text')
          setJdTouched(false)
          setError(null)
          window.setTimeout(() => jdTextRef.current?.focus(), 0)
          return
        }
      }
      setError(err instanceof Error ? err.message : 'Analysis could not finish. Please try again.')
    } finally {
      submissionInFlight.current = false
      setLoading(false)
      clearFlow(flowId)
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-label="Resume readiness analysis" className="card journey-panel grid min-w-0 gap-4">
      <fieldset disabled={loading} aria-busy={loading} className="grid min-w-0 gap-4">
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
            className={`journey-upload group relative flex flex-col items-center justify-center rounded-2xl border-2 border-dashed py-4 px-4 transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out active:scale-[0.99] ${dragOver ? 'border-brand-500 bg-brand-50/50 dark:bg-zinc-800/60 scale-[1.01]' : fileError ? 'border-rose-400 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40' : 'border-slate-300 dark:border-zinc-700 hover:border-brand-400 dark:hover:border-zinc-600 hover:bg-slate-50/50 dark:hover:bg-zinc-800/50'}`}
          >
            {file ? (
              <div id="resume-selected-file" className="w-full min-w-0 text-slate-800 dark:text-zinc-200 relative z-10 flex flex-col items-center text-center">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 dark:bg-zinc-800 mb-1.5 group-hover:scale-105 transition-transform duration-200 shadow-xs">
                  <FileText className="h-5 w-5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{file.name}</div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400 font-medium">
                  {file.size < 1024 ? `${file.size} bytes` : `${Math.ceil(file.size / 1024)} KB`} · File selected
                </div>
                <div className="mt-2 inline-flex items-center text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-zinc-300 bg-brand-50 dark:bg-zinc-800 px-2.5 py-0.5 rounded-full group-hover:bg-brand-100 dark:group-hover:bg-zinc-700 transition-colors">Replace</div>
              </div>
            ) : (
              <div className="relative z-10 flex flex-col items-center text-center">
                <div className={`flex h-8 w-8 items-center justify-center rounded-full mb-1.5 transition-all duration-200 shadow-xs ${dragOver ? 'bg-brand-600 text-white scale-105' : 'bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 group-hover:bg-brand-50 dark:group-hover:bg-zinc-700 group-hover:text-brand-600 dark:group-hover:text-zinc-200'}`}>
                  <Upload className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="mt-1 text-sm font-medium text-slate-700 dark:text-zinc-300">
                  <span className="text-brand-600 dark:text-brand-400 font-semibold group-hover:underline decoration-brand-300 dark:decoration-zinc-600 underline-offset-4 transition-all">Click to browse</span> or drag and drop
                </div>
              </div>
            )}
          </button>
          <p id="resume-upload-help" className="journey-copy mt-2">PDF, DOCX, TXT, or MD · up to 10 MB</p>
          {fileError && <p id="resume-upload-error" role="alert" className="journey-copy mt-2 text-rose-700 dark:text-rose-400">{fileError}</p>}
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={jdMode === 'text' ? 'job-description-text' : 'job-description-url'} className="journey-label mb-0">Job description</label>
            <div className="inline-flex max-w-full flex-wrap rounded-2xl border border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800/80 p-0.5" role="group" aria-label="Job description input method">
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
          {jdMode === 'text' && urlFallback && (
            <div className="mb-2.5">
              <JdUrlFallbackBanner
                fallback={urlFallback}
                onPasteText={(pasted) => {
                  setJdText(pasted)
                  setJdTouched(false)
                  setError(null)
                  window.setTimeout(() => jdTextRef.current?.focus(), 0)
                }}
                onTryUrlAgain={() => {
                  changeJdMode('url')
                  window.setTimeout(() => jdUrlRef.current?.focus(), 0)
                }}
              />
            </div>
          )}
          {jdMode === 'text' ? (
            <textarea
              id="job-description-text"
              ref={jdTextRef}
              className="journey-input min-h-[80px] resize-y w-full rounded-2xl border-2 border-slate-200 dark:border-zinc-700 bg-white/50 dark:bg-zinc-950/60 px-3 py-2 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-brand-600 focus:bg-white dark:focus:bg-zinc-900 focus:ring-2 focus:ring-brand-600/20 transition-colors duration-150 ease-out text-base sm:text-sm"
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
              className="journey-input w-full rounded-xl border-2 border-slate-200 dark:border-zinc-700 bg-white/50 dark:bg-zinc-950/60 px-3 py-2 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-brand-600 focus:bg-white dark:focus:bg-zinc-900 focus:ring-2 focus:ring-brand-600/20 transition-colors duration-150 ease-out text-base sm:text-sm"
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
          {jdTouched && jdError && <p id="job-description-error" role="alert" className="journey-copy mt-2 text-rose-700 dark:text-rose-400">{jdError}</p>}
        </div>
      </fieldset>

      <AnalysisProgress loading={loading} longWait={longWait} />

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm leading-6 text-rose-700 dark:text-rose-400">
          <p className="font-medium">{error}</p>
          <p className="mt-1 leading-6">Your resume selection and job description are still here. Review them or try the analysis again.</p>
          {jdMode === 'url' && (
            <button
              type="button"
              onClick={() => {
                changeJdMode('text')
                window.setTimeout(() => jdTextRef.current?.focus(), 0)
              }}
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950"
            >
              Switch to Paste text
            </button>
          )}
        </div>
      )}

      {!loading && (
        <p id="analysis-requirements" aria-live="polite" className={`text-sm font-medium transition-colors duration-300 ${canSubmit ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
          {requirements}
        </p>
      )}
      <button 
        type="submit" 
        disabled={!canSubmit} 
        aria-describedby={loading ? 'analysis-status' : 'analysis-requirements'}
        className={`group relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl px-6 py-3 font-bold transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-brand-600 focus:ring-offset-2 ${
          canSubmit
            ? 'bg-slate-900 hover:bg-brand-600 text-white shadow-xs active:scale-[0.99] dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200'
            : 'border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-800/60 text-slate-400 dark:text-zinc-500 cursor-not-allowed shadow-none'
        }`}
      >
        <span className="relative z-10 flex items-center gap-2 text-base sm:text-lg">
          {loading ? (
            <>
              <LoaderCircle className="h-5 w-5 animate-spin" />
              Analyzing...
            </>
          ) : error ? (
            'Try analysis again'
          ) : (
            'Analyze my readiness →'
          )}
        </span>
      </button>
    </form>
  )
}
