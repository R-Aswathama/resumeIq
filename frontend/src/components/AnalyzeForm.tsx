import { useRef, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { analyze } from '../api/client'
import { clearTransientReview, saveTransientReview } from '../transientReview'

export default function AnalyzeForm() {
  const navigate = useNavigate()
  const { loading: authLoading } = useAuth()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [file, setFile] = useState<File | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [jdMode, setJdMode] = useState<'text' | 'url'>('text')
  const [jdText, setJdText] = useState('')
  const [jdUrl, setJdUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const jdReady = jdMode === 'text' ? jdText.trim().length > 20 : jdUrl.trim().length > 5
  const canSubmit = !!file && jdReady && !loading && !authLoading

  function onDrop(e: DragEvent<HTMLButtonElement>) {
    e.preventDefault()
    setDragOver(false)
    const dropped = e.dataTransfer.files?.[0]
    if (dropped) setFile(dropped)
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (!file) {
      setError('Please upload your resume first.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const res = await analyze({
        resume: file,
        jdText: jdMode === 'text' ? jdText : undefined,
        jdUrl: jdMode === 'url' ? jdUrl : undefined,
      })
      if (res.persisted) clearTransientReview()
      else saveTransientReview(res)
      navigate(res.persisted && res.id ? `/report/${res.id}` : '/review', { state: { report: res } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="card p-6 shadow-glow sm:p-8">
      <div className="grid gap-6">
        {/* Resume upload */}
        <div>
          <label htmlFor="resume-upload" className="label">Your resume</label>
          <input
            id="resume-upload"
            ref={fileInputRef}
            type="file"
            accept=".pdf,.docx,.txt,.md"
            className="sr-only"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            aria-describedby="resume-upload-help"
            className={`flex w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2 ${
              dragOver ? 'border-brand-500 bg-brand-50' : 'border-slate-300 bg-slate-50 hover:border-brand-400'
            }`}
          >
            {file ? (
              <div className="text-slate-800">
                <div className="text-2xl">📄</div>
                <div className="mt-1 font-medium">{file.name}</div>
                <div id="resume-upload-help" className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB · choose another file to replace</div>
              </div>
            ) : (
              <div className="text-slate-500">
                <div className="text-2xl">⬆️</div>
                <div className="mt-1">
                  <span className="font-medium text-brand-600">Choose a file</span> or drag and drop
                </div>
                <div id="resume-upload-help" className="text-xs">PDF, DOCX, TXT, or MD · up to 10 MB</div>
              </div>
            )}
          </button>
        </div>

        {/* Job description */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor={jdMode === 'text' ? 'job-description-text' : 'job-description-url'} className="label mb-0">Job description</label>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-sm" role="group" aria-label="Job description input method">
              <button
                type="button"
                onClick={() => setJdMode('text')}
                aria-pressed={jdMode === 'text'}
                className={`rounded-md px-3 py-1 ${jdMode === 'text' ? 'bg-brand-600 text-white' : 'text-slate-500'}`}
              >
                Paste text
              </button>
              <button
                type="button"
                onClick={() => setJdMode('url')}
                aria-pressed={jdMode === 'url'}
                className={`rounded-md px-3 py-1 ${jdMode === 'url' ? 'bg-brand-600 text-white' : 'text-slate-500'}`}
              >
                Job link
              </button>
            </div>
          </div>
          {jdMode === 'text' ? (
            <textarea
              id="job-description-text"
              className="input min-h-[140px] resize-y"
              placeholder="Paste the full job description here…"
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
            />
          ) : (
            <input
              id="job-description-url"
              type="url"
              className="input"
              placeholder="https://careers.company.com/job/12345"
              value={jdUrl}
              onChange={(e) => setJdUrl(e.target.value)}
            />
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        )}

        {!canSubmit && !loading && (
          <p id="analysis-requirements" className="text-center text-xs text-slate-500">Add a resume and job description to continue.</p>
        )}
        <button type="submit" className="btn-primary w-full" disabled={!canSubmit} aria-describedby={!canSubmit ? 'analysis-requirements' : undefined}>
          {loading ? 'Analyzing…' : 'Analyze my readiness →'}
        </button>
      </div>
    </form>
  )
}
