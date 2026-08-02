import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AnalysisResult } from '../../types'
import { AtsScoreBadge } from '../AtsScoreGuide'

interface JobTailoringModalProps {
  loading: boolean
  guidance?: AnalysisResult | null
  onAnalyze: (source: { jdText?: string; jdUrl?: string }) => void
  onClose: () => void
}

export default function JobTailoringModal({
  loading,
  guidance,
  onAnalyze,
  onClose,
}: JobTailoringModalProps) {
  const [mode, setMode] = useState<'url' | 'text'>('url')
  const [jobUrl, setJobUrl] = useState('')
  const [jobText, setJobText] = useState('')
  const ready = mode === 'url' ? jobUrl.trim().length > 5 : jobText.trim().length >= 30

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || loading) return
    onAnalyze(mode === 'url' ? { jdUrl: jobUrl.trim() } : { jdText: jobText.trim() })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Tailor resume to a job</h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter a job description to get AI suggestions tailored to this role.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-300 bg-slate-50 text-xl text-slate-600 hover:bg-slate-100"
          >
            ×
          </button>
        </div>

        <form className="mt-5 grid gap-4" onSubmit={submit}>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={mode === 'url' ? 'tailor-job-url' : 'tailor-job-text'}
                className="text-sm font-medium text-slate-700"
              >
                Job description
              </label>
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  aria-pressed={mode === 'url'}
                  onClick={() => setMode('url')}
                  className={`rounded-md px-2.5 py-1 ${
                    mode === 'url'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Job link
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'text'}
                  onClick={() => setMode('text')}
                  className={`rounded-md px-2.5 py-1 ${
                    mode === 'text'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Paste text
                </button>
              </div>
            </div>
            {mode === 'url' ? (
              <input
                id="tailor-job-url"
                type="url"
                className="input"
                placeholder="https://careers.company.com/job/12345"
                value={jobUrl}
                onChange={(event) => setJobUrl(event.target.value)}
              />
            ) : (
              <textarea
                id="tailor-job-text"
                className="input min-h-32 resize-y"
                placeholder="Paste the full job description"
                value={jobText}
                onChange={(event) => setJobText(event.target.value)}
              />
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              className="btn-primary flex-1"
              disabled={!ready || loading}
            >
              {loading
                ? 'Analyzing job...'
                : guidance
                  ? 'Re-analyze'
                  : 'Analyze'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </div>
        </form>

        {guidance && (
          <div className="mt-6 border-t border-slate-200 pt-4">
            <div className="grid gap-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
              <div>
                <div className="text-xs font-medium text-slate-500">ATS alignment</div>
                <div className="mt-1 text-3xl font-bold text-slate-900">{guidance.ats_score}%</div>
                <div className="mt-2"><AtsScoreBadge score={guidance.ats_score} /></div>
              </div>
              <div>
                {(guidance.target_role || guidance.target_company) && (
                  <>
                    <div className="text-xs font-medium text-brand-600">
                      {[guidance.target_role, guidance.target_company].filter(Boolean).join(' · ')}
                    </div>
                    <p className="mt-2 text-sm leading-5 text-slate-700">{guidance.summary}</p>
                  </>
                )}
              </div>
            </div>
            <p className="mt-3 text-xs text-slate-500">
              Directional estimate only; employer systems differ. Check each section for tailored suggestions and verify every proposal before applying.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
