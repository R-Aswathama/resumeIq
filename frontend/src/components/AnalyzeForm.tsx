import { useRef, useState } from 'react'
import type { DragEvent, FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { analyze } from '../api/client'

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

  function onDrop(e: DragEvent<HTMLDivElement>) {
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
          <span className="label">Your resume</span>
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault()
              setDragOver(true)
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition ${
              dragOver ? 'border-brand-500 bg-brand-50' : 'border-slate-300 bg-slate-50 hover:border-brand-400'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            />
            {file ? (
              <div className="text-slate-800">
                <div className="text-2xl">📄</div>
                <div className="mt-1 font-medium">{file.name}</div>
                <div className="text-xs text-slate-500">{(file.size / 1024).toFixed(0)} KB · click to replace</div>
              </div>
            ) : (
              <div className="text-slate-500">
                <div className="text-2xl">⬆️</div>
                <div className="mt-1">
                  <span className="font-medium text-brand-600">Click to upload</span> or drag &amp; drop
                </div>
                <div className="text-xs">PDF, DOCX, or TXT · up to 10 MB</div>
              </div>
            )}
          </div>
        </div>

        {/* Job description */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="label mb-0">Job description</span>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-sm">
              <button
                type="button"
                onClick={() => setJdMode('text')}
                className={`rounded-md px-3 py-1 ${jdMode === 'text' ? 'bg-brand-600 text-white' : 'text-slate-500'}`}
              >
                Paste text
              </button>
              <button
                type="button"
                onClick={() => setJdMode('url')}
                className={`rounded-md px-3 py-1 ${jdMode === 'url' ? 'bg-brand-600 text-white' : 'text-slate-500'}`}
              >
                Job link
              </button>
            </div>
          </div>
          {jdMode === 'text' ? (
            <textarea
              className="input min-h-[140px] resize-y"
              placeholder="Paste the full job description here…"
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
            />
          ) : (
            <input
              type="url"
              className="input"
              placeholder="https://careers.company.com/job/12345"
              value={jdUrl}
              onChange={(e) => setJdUrl(e.target.value)}
            />
          )}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
        )}

        <button type="submit" className="btn-primary w-full" disabled={!canSubmit}>
          {loading ? 'Analyzing…' : 'Analyze my readiness →'}
        </button>
        <p className="text-center text-xs text-slate-500">
          Guest results stay in this browser session. Sign in to save, share, edit, and download when accounts are enabled.
        </p>
      </div>
    </form>
  )
}
