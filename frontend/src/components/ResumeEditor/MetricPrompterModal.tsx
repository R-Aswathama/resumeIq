import { useEffect, useState } from 'react'
import { ArrowRight, Check, CheckCircle2, LoaderCircle, Sparkles, TrendingUp, X } from 'lucide-react'
import { enrichVaultMetricBullet } from '../../api/client'
import type {
  VaultMetricEnrichResponse,
  VaultMetricScanResponse,
  WeakVaultBullet,
} from '../../types'

interface MetricPrompterModalProps {
  open: boolean
  scanResult: VaultMetricScanResponse | null
  scanning: boolean
  onApplyEnrichedBullet: (bullet: WeakVaultBullet, enrichedText: string) => Promise<boolean>
  onClose: () => void
}

export default function MetricPrompterModal({
  open,
  scanResult,
  scanning,
  onApplyEnrichedBullet,
  onClose,
}: MetricPrompterModalProps) {
  const weakBullets = scanResult?.weak_bullets ?? []
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [answersByBullet, setAnswersByBullet] = useState<Record<string, Record<string, string>>>({})
  const [previewByBullet, setPreviewByBullet] = useState<Record<string, VaultMetricEnrichResponse>>({})
  const [appliedIds, setAppliedIds] = useState<Set<string>>(() => new Set())
  const [enriching, setEnriching] = useState(false)
  const [applying, setApplying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setSelectedIndex(0)
    setAnswersByBullet({})
    setPreviewByBullet({})
    setAppliedIds(new Set())
    setError(null)
  }, [open, scanResult])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    return () => window.removeEventListener('keydown', handleKeyDown, true)
  }, [open, onClose])

  if (!open) return null

  const activeBullet = weakBullets[selectedIndex] ?? null
  const activeAnswers = activeBullet ? (answersByBullet[activeBullet.id] ?? {}) : {}
  const activePreview = activeBullet ? (previewByBullet[activeBullet.id] ?? null) : null
  const hasAnyAnswer = Boolean(
    activeBullet && activeBullet.questions.some((q) => (activeAnswers[q.id] ?? '').trim().length > 0),
  )

  function updateAnswer(bulletId: string, questionId: string, value: string) {
    setAnswersByBullet((prev) => ({
      ...prev,
      [bulletId]: {
        ...(prev[bulletId] ?? {}),
        [questionId]: value,
      },
    }))
    setError(null)
  }

  async function handlePreviewRewrite() {
    if (!activeBullet || !hasAnyAnswer || enriching) return
    setEnriching(true)
    setError(null)
    try {
      const answered = activeBullet.questions
        .map((q) => ({ question: q.question, answer: (activeAnswers[q.id] ?? '').trim() }))
        .filter((item) => item.answer.length > 0)

      const response = await enrichVaultMetricBullet({
        original_bullet: activeBullet.original,
        section_title: activeBullet.section_title,
        answers: answered,
      })
      setPreviewByBullet((prev) => ({
        ...prev,
        [activeBullet.id]: response,
      }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not generate XYZ rewrite right now.')
    } finally {
      setEnriching(false)
    }
  }

  async function handleAcceptRewrite() {
    if (!activeBullet || !activePreview || applying) return
    setApplying(true)
    setError(null)
    try {
      const ok = await onApplyEnrichedBullet(activeBullet, activePreview.enriched)
      if (!ok) {
        setError('Could not save the enriched bullet to your Career Vault.')
        return
      }
      const nextApplied = new Set(appliedIds)
      nextApplied.add(activeBullet.id)
      setAppliedIds(nextApplied)

      // Advance to the next un-applied bullet if one remains
      const nextUnapplied = weakBullets.findIndex((item, idx) => idx > selectedIndex && !nextApplied.has(item.id))
      if (nextUnapplied >= 0) {
        setSelectedIndex(nextUnapplied)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save the enriched bullet.')
    } finally {
      setApplying(false)
    }
  }

  const remainingCount = weakBullets.filter((b) => !appliedIds.has(b.id)).length

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="metric-prompter-title"
      className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="flex flex-col w-full max-w-3xl max-h-[88dvh] rounded-2xl sm:rounded-3xl border border-amber-500/30 bg-surface shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-theme px-5 py-4 bg-surface-elevated/80">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30">
              <TrendingUp className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 id="metric-prompter-title" className="text-base sm:text-lg font-bold text-content-primary truncate">
                Impact Metric Prompter
              </h3>
              <p className="text-xs text-content-muted truncate">
                Answer 1 or 2 quick questions to turn unquantified notes into Google XYZ bullets.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close metric prompter"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary transition cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4">
          {scanning ? (
            <div className="flex flex-col items-center justify-center py-12 gap-3 text-content-muted">
              <LoaderCircle className="h-6 w-6 animate-spin text-amber-500" aria-hidden="true" />
              <p className="text-sm font-medium">Scanning Career Vault for accomplishments missing metrics...</p>
            </div>
          ) : weakBullets.length === 0 ? (
            <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-6 text-center space-y-2">
              <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-content-primary">
                {scanResult?.summary || 'All scanned Career Vault accomplishments already include metrics!'}
              </p>
              <p className="text-xs text-content-muted">
                Every AI tool in ResumeIQ will automatically reuse these verified numbers.
              </p>
            </div>
          ) : (
            <>
              {/* Bullet selector strip */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Accomplishments to strengthen">
                  {weakBullets.map((item, idx) => {
                    const isApplied = appliedIds.has(item.id)
                    const isSelected = idx === selectedIndex
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="tab"
                        aria-selected={isSelected}
                        onClick={() => {
                          setSelectedIndex(idx)
                          setError(null)
                        }}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                          isSelected
                            ? 'border-amber-500 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                            : isApplied
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                              : 'border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover'
                        }`}
                      >
                        {isApplied && <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />}
                        <span>#{idx + 1}</span>
                      </button>
                    )
                  })}
                </div>
                <span className="text-xs font-medium text-content-muted">
                  {appliedIds.size} upgraded · {remainingCount} remaining
                </span>
              </div>

              {activeBullet && (
                <div className="space-y-4">
                  {/* Original bullet card */}
                  <div className="rounded-xl border border-border-theme bg-surface-subtle/70 p-3.5 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-brand-500/10 border border-brand-500/20 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:text-sky-300">
                        {activeBullet.section_title}
                      </span>
                      {appliedIds.has(activeBullet.id) && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" /> Saved to Vault
                        </span>
                      )}
                    </div>
                    <p className="text-sm font-medium text-content-primary leading-relaxed">
                      "{activeBullet.original}"
                    </p>
                    <p className="text-[11px] text-content-muted">{activeBullet.reason}</p>
                  </div>

                  {/* Tailored metric questions */}
                  <div className="space-y-3">
                    {activeBullet.questions.map((q) => (
                      <div key={q.id} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`metric-q-${activeBullet.id}-${q.id}`}
                            className="text-xs font-semibold text-content-primary"
                          >
                            {q.question}
                          </label>
                          <span className="shrink-0 rounded-full border border-border-theme bg-surface-subtle px-2 py-0.5 text-[10px] font-medium text-content-muted">
                            {q.metric_type}
                          </span>
                        </div>
                        <input
                          id={`metric-q-${activeBullet.id}-${q.id}`}
                          type="text"
                          value={activeAnswers[q.id] ?? ''}
                          onChange={(e) => updateAnswer(activeBullet.id, q.id, e.target.value)}
                          placeholder={q.placeholder}
                          disabled={enriching || applying}
                          className="w-full rounded-xl border border-border-theme bg-surface px-3 py-2 text-xs sm:text-sm text-content-primary placeholder:text-content-muted/70 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                        />
                      </div>
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!hasAnyAnswer || enriching || applying}
                      onClick={() => void handlePreviewRewrite()}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {enriching ? (
                        <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>{enriching ? 'Drafting XYZ rewrite...' : activePreview ? 'Regenerate preview' : 'Preview XYZ rewrite'}</span>
                    </button>
                  </div>

                  {error && (
                    <p role="alert" className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                      {error}
                    </p>
                  )}

                  {/* Rewritten preview card */}
                  {activePreview && (
                    <div
                      role="region"
                      aria-label="XYZ bullet preview"
                      className="rounded-2xl border border-emerald-300/90 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Google XYZ Rewrite Preview</span>
                        </span>
                        {activePreview.metrics_incorporated.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1">
                            {activePreview.metrics_incorporated.map((m) => (
                              <span
                                key={m}
                                className="rounded-full bg-emerald-600/15 border border-emerald-600/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-200"
                              >
                                {m}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-slate-900 dark:text-white leading-relaxed">
                        {activePreview.enriched}
                      </p>

                      {activePreview.xyz_breakdown && (
                        <p className="text-[11px] text-content-secondary">{activePreview.xyz_breakdown}</p>
                      )}

                      <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          disabled={applying}
                          onClick={() => void handleAcceptRewrite()}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition cursor-pointer disabled:opacity-50"
                        >
                          {applying ? (
                            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Check className="h-4 w-4" aria-hidden="true" />
                          )}
                          <span>{applying ? 'Saving to Vault...' : 'Apply & save to Vault'}</span>
                          {!applying && remainingCount > 1 && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border-theme px-5 py-3 bg-surface-subtle/60">
          <span className="text-xs text-content-muted">
            Only numbers you provide are added. Zero fabricated metrics.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border-theme bg-surface px-4 py-1.5 text-xs sm:text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary transition cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
