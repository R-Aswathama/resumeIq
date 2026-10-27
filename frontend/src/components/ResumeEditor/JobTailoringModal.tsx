import { useState } from 'react'
import type { FormEvent } from 'react'
import type { AnalysisResult, VaultRemediation } from '../../types'
import type { BuiltInEditorTab } from './types'
import { AtsScoreBadge } from '../AtsScoreGuide'
import SuggestionQualityNotice from '../SuggestionQualityNotice'
import { PlacementSuggestionCard } from './PlacementSuggestionCard'
import VaultRemediationCards from '../VaultRemediationCards'

interface JobTailoringModalProps {
  loading: boolean
  guidance?: AnalysisResult | null
  sectionSuggestions: Array<{ id: BuiltInEditorTab; label: string; count: number }>
  onAnalyze: (source: { jdText?: string; jdUrl?: string }) => void
  onEditSection: (section: BuiltInEditorTab) => void
  onClose: () => void
  onApplyRemediation?: (remediation: VaultRemediation) => void
}

export default function JobTailoringModal({
  loading,
  guidance,
  sectionSuggestions,
  onAnalyze,
  onEditSection,
  onClose,
  onApplyRemediation,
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
      <div role="dialog" aria-modal="true" aria-labelledby="tailor-resume-title" className="max-h-[calc(100vh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-border-theme bg-surface p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="tailor-resume-title" className="text-xl font-bold text-content-primary">Tailor resume to a job</h2>
            <p className="mt-1 text-sm text-content-muted">
              Enter a job description to get AI suggestions tailored to this role.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-border-theme-strong bg-surface-subtle text-xl text-content-secondary hover:bg-surface-hover"
          >
            ×
          </button>
        </div>

        <form className="mt-5 grid gap-4" onSubmit={submit}>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor={mode === 'url' ? 'tailor-job-url' : 'tailor-job-text'}
                className="text-sm font-medium text-content-secondary"
              >
                Job description
              </label>
              <div className="inline-flex rounded-lg border border-border-theme bg-surface-subtle p-0.5 text-xs">
                <button
                  type="button"
                  aria-pressed={mode === 'url'}
                  onClick={() => setMode('url')}
                  className={`min-h-11 rounded-md px-3 py-2 ${
                    mode === 'url'
                      ? 'bg-brand-600 text-white'
                      : 'text-content-secondary hover:text-content-primary'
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
                      : 'text-content-secondary hover:text-content-primary'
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
              className="btn-outline px-4 py-2 font-medium"
            >
              Close
            </button>
          </div>
        </form>

        {guidance && (
          <div className="mt-6 border-t border-border-theme pt-4">
            <SuggestionQualityNotice quality={guidance.suggestion_quality} className="mb-4" />
            <div className="grid gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <div>
                <div className="text-xs font-medium text-content-muted">ATS alignment</div>
                <div className="mt-1 flex flex-wrap items-baseline gap-2">
                  <span className="text-3xl font-bold text-content-primary">{guidance.ats_score}%</span>
                  {typeof guidance.potential_score === 'number' && guidance.potential_score > guidance.ats_score && (
                    <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">
                      ⚡ Potential: {guidance.potential_score}% (+{guidance.vault_score_delta ?? (guidance.potential_score - guidance.ats_score)} with Vault)
                    </span>
                  )}
                </div>
                <div className="mt-2"><AtsScoreBadge score={guidance.ats_score} /></div>
              </div>
              <div>
                {(guidance.target_role || guidance.target_company) && (
                  <>
                    <div className="text-xs font-medium text-brand-600 dark:text-brand-400">
                      {[guidance.target_role, guidance.target_company].filter(Boolean).join(' · ')}
                    </div>
                    <p className="mt-2 text-sm leading-5 text-content-secondary">{guidance.summary}</p>
                  </>
                )}
              </div>
            </div>

            {guidance.vault_remediations && guidance.vault_remediations.length > 0 && (
              <div className="mt-4 border-t border-border-theme pt-4">
                <VaultRemediationCards
                  remediations={guidance.vault_remediations}
                  potentialScore={guidance.potential_score}
                  vaultScoreDelta={guidance.vault_score_delta}
                  onApplyRemediation={onApplyRemediation}
                />
              </div>
            )}

            {placementSuggestions.length > 0 && (
              <div className="mt-4 border-t border-border-theme pt-4">
                <h3 className="text-sm font-semibold text-content-primary">Structure suggestions</h3>
                <p className="mt-1 text-xs text-content-muted">Existing content that would be stronger in another section. Nothing moves automatically.</p>
                <div className="mt-2 grid gap-2">
                  {placementSuggestions.map((suggestion, index) => (
                    <PlacementSuggestionCard key={index} suggestion={suggestion} onReview={onEditSection} />
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 border-t border-border-theme pt-4">
              <h3 className="text-sm font-semibold text-content-primary">Updates by section</h3>
              {sectionSuggestions.length > 0 ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {sectionSuggestions.map((section) => (
                    <button
                      key={section.id}
                      type="button"
                      aria-label={`Review ${section.label} suggestions`}
                      onClick={() => onEditSection(section.id)}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-left text-sm font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-800/60 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50"
                    >
                      <span>{section.label}</span>
                      <span className="rounded-full bg-surface text-content-primary px-2 py-0.5 text-xs">{section.count}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-sm leading-5 text-content-muted">No section-specific changes were identified for this draft.</p>
              )}
            </div>
            <p className="mt-3 text-xs text-content-muted">
              Directional estimate only; employer systems differ. Check each section for tailored suggestions and verify every proposal before applying.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
