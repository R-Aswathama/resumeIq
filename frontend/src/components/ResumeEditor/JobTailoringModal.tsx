import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AnalysisResult, PlacementSuggestion } from '../../types'
import type { BuiltInEditorTab } from './types'
import { AtsScoreBadge } from '../AtsScoreGuide'

const SECTION_TO_TAB: Record<string, BuiltInEditorTab> = {
  summary: 'summary',
  experience: 'experience',
  projects: 'projects',
  education: 'education',
  skills: 'skills',
  achievements: 'achievements',
}

function targetTab(section: string): BuiltInEditorTab | null {
  return SECTION_TO_TAB[section.trim().toLowerCase()] ?? null
}

interface JobTailoringModalProps {
  loading: boolean
  guidance?: AnalysisResult | null
  sectionSuggestions: Array<{ id: BuiltInEditorTab; label: string; count: number }>
  onAnalyze: (source: { jdText?: string; jdUrl?: string }) => void
  onEditSection: (section: BuiltInEditorTab) => void
  onClose: () => void
}

export default function JobTailoringModal({
  loading,
  guidance,
  sectionSuggestions,
  onAnalyze,
  onEditSection,
  onClose,
}: JobTailoringModalProps) {
  const [mode, setMode] = useState<'url' | 'text'>('url')
  const [jobUrl, setJobUrl] = useState('')
  const [jobText, setJobText] = useState('')
  const ready = mode === 'url' ? jobUrl.trim().length > 5 : jobText.trim().length >= 30
  const placementSuggestions = guidance?.placement_suggestions ?? []

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!ready || loading) return
    onAnalyze(mode === 'url' ? { jdUrl: jobUrl.trim() } : { jdText: jobText.trim() })
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="tailor-resume-title" className="max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="tailor-resume-title" className="text-xl font-bold text-slate-900">Tailor resume to a job</h2>
            <p className="mt-1 text-sm text-slate-600">
              Enter a job description to get AI suggestions tailored to this role.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-slate-300 bg-slate-50 text-xl text-slate-600 hover:bg-slate-100"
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
                  className={`min-h-11 rounded-md px-3 py-2 ${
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
                  className={`min-h-11 rounded-md px-3 py-2 ${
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
            {placementSuggestions.length > 0 && (
              <div className="mt-4 border-t border-slate-200 pt-4">
                <h3 className="text-sm font-semibold text-slate-900">Structure suggestions</h3>
                <p className="mt-1 text-xs text-slate-500">Existing content that would be stronger in another section. Nothing moves automatically.</p>
                <div className="mt-2 grid gap-2">
                  {placementSuggestions.map((suggestion, index) => (
                    <PlacementSuggestionCard key={index} suggestion={suggestion} onReview={onEditSection} />
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 border-t border-slate-200 pt-4">
              <h3 className="text-sm font-semibold text-slate-900">Updates by section</h3>
              {sectionSuggestions.length > 0 ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {sectionSuggestions.map((section) => (
                    <button
                      key={section.id}
                      type="button"
                      aria-label={`Review ${section.label} suggestions`}
                      onClick={() => onEditSection(section.id)}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-sm font-semibold text-amber-950 hover:bg-amber-100"
                    >
                      <span>{section.label}</span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-xs">{section.count}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm leading-5 text-slate-600">No section-specific changes were identified for this draft.</p>
              )}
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

function PlacementSuggestionCard({ suggestion, onReview }: { suggestion: PlacementSuggestion; onReview: (section: BuiltInEditorTab) => void }) {
  const tab = targetTab(suggestion.target_section)
  return (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-indigo-900">
        <span>{suggestion.source_section}</span>
        <span aria-hidden="true">→</span>
        <span className="sr-only">to</span>
        <span>{suggestion.target_section}</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium capitalize text-indigo-700">{suggestion.action}</span>
      </div>
      <p className="mt-2 text-sm italic text-slate-700">“{suggestion.source_text}”</p>
      <p className="mt-2 text-sm text-slate-700">{suggestion.recommendation}</p>
      {suggestion.reason && <p className="mt-1 text-xs text-slate-500">{suggestion.reason}</p>}
      {tab && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => onReview(tab)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-indigo-300 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Review in {suggestion.target_section}
            <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </div>
  )
}
