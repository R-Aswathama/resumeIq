import { useEffect, useState } from 'react'
import { Archive, ChevronDown, ChevronUp, Lightbulb, RefreshCw, Rocket, Sparkles, Target, Zap } from 'lucide-react'
import type { BulletUpgrade, StructuredResume, VaultAddition, VaultUpgradeResponse } from '../../types'
import { upgradeResumeWithVault } from '../../api/client'
import { applyAllUpgradesToResume, applyBulletUpgradeToResume, applyVaultAdditionToResume } from './vaultUpgradeApply'

interface VaultUpgradeModalProps {
  open: boolean
  activeDraft: StructuredResume
  targetRole?: string | null
  jobDescription?: string | null
  initialResult?: VaultUpgradeResponse | null
  onResultLoaded?: (result: VaultUpgradeResponse) => void
  onApplyDraft: (updatedDraft: StructuredResume, message: string) => void
  onOpenVault: () => void
  onClose: () => void
}

export default function VaultUpgradeModal({
  open,
  activeDraft,
  targetRole,
  jobDescription,
  initialResult = null,
  onResultLoaded,
  onApplyDraft,
  onOpenVault,
  onClose,
}: VaultUpgradeModalProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<VaultUpgradeResponse | null>(initialResult)

  // Target Job Lens state
  const [customRole, setCustomRole] = useState(targetRole || '')
  const [customJd, setCustomJd] = useState(jobDescription || '')
  const [showJdEditor, setShowJdEditor] = useState(!targetRole && !jobDescription)

  // Staged state for tracking accepted/edited upgrades
  const [stagedDraft, setStagedDraft] = useState<StructuredResume>(activeDraft)
  const [acceptedUpgradeIds, setAcceptedUpgradeIds] = useState<Set<string>>(new Set())
  const [editingUpgradeId, setEditingUpgradeId] = useState<string | null>(null)
  const [customTextMap, setCustomTextMap] = useState<Record<string, string>>({})
  const [acceptedAdditions, setAcceptedAdditions] = useState<Set<string>>(new Set())

  const runUpgrade = (roleToUse: string, jdToUse: string) => {
    setLoading(true)
    setError(null)
    setAcceptedUpgradeIds(new Set())
    setAcceptedAdditions(new Set())
    setEditingUpgradeId(null)
    setCustomTextMap({})
    setStagedDraft(activeDraft)

    upgradeResumeWithVault({
      resume: activeDraft,
      target_role: roleToUse.trim() || null,
      job_description: jdToUse.trim() || null,
    })
      .then((data) => {
        setResult(data)
        onResultLoaded?.(data)
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Could not upgrade resume with vault.')
      })
      .finally(() => {
        setLoading(false)
      })
  }

  useEffect(() => {
    if (!open) return
    setCustomRole(targetRole || '')
    setCustomJd(jobDescription || '')
    setShowJdEditor(!targetRole && !jobDescription)
    runUpgrade(targetRole || '', jobDescription || '')
    // Only re-fetch when modal opens with active draft snapshot
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  if (!open) return null

  const upgrades = result?.upgrades || []
  const additions = result?.recommended_additions || []
  const metricPrompts = result?.metric_prompts || []
  const wordCount = result?.vault_word_count ?? 0

  function getUpgradeKey(up: BulletUpgrade, index: number): string {
    return up.bullet_id || `up-${index}-${up.original.substring(0, 20)}`
  }

  function handleAcceptUpgrade(upgrade: BulletUpgrade, index: number) {
    const key = getUpgradeKey(upgrade, index)
    const textToApply = customTextMap[key] || upgrade.improved
    const nextDraft = applyBulletUpgradeToResume(stagedDraft, upgrade, textToApply)
    setStagedDraft(nextDraft)
    setAcceptedUpgradeIds((prev) => new Set([...prev, key]))
    setEditingUpgradeId(null)
  }

  function handleAcceptAddition(addition: VaultAddition, index: number) {
    const key = `add-${index}-${addition.bullet.substring(0, 20)}`
    const nextDraft = applyVaultAdditionToResume(stagedDraft, addition)
    setStagedDraft(nextDraft)
    setAcceptedAdditions((prev) => new Set([...prev, key]))
  }

  function handleApplyAll() {
    if (!result) return
    const unaccepted = upgrades.filter((up, idx) => !acceptedUpgradeIds.has(getUpgradeKey(up, idx)))
    const finalDraft = applyAllUpgradesToResume(stagedDraft, unaccepted)
    onApplyDraft(finalDraft, `Applied ${unaccepted.length + acceptedUpgradeIds.size} bullet upgrades from Career Vault!`)
    onClose()
  }

  function handleFinishAndClose() {
    if (acceptedUpgradeIds.size > 0 || acceptedAdditions.size > 0) {
      onApplyDraft(stagedDraft, `Saved upgrades to active resume!`)
    }
    onClose()
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        handleFinishAndClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleFinishAndClose])

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleFinishAndClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vault-upgrade-title"
        className="animate-modal-in flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col rounded-2xl border border-border-theme bg-surface shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-border-theme p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="vault-upgrade-title" className="text-xl font-bold text-content-primary">
                  Upgrade Resume with Career Vault
                </h2>
                {wordCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-content-secondary border border-border-theme">
                    <Archive className="h-3 w-3 text-content-muted" />
                    <span>{wordCount} words in Vault</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-content-muted">
                AI cross-references your master career notes to inject real math, latency, and scale into your draft.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-9 w-9 place-items-center rounded-lg border border-border-theme bg-surface-subtle text-xl text-content-secondary transition hover:bg-surface-hover hover:text-content-primary"
          >
            ×
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-6 space-y-6">
          {/* Loading state */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-16 text-center space-y-4">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
              <div>
                <h3 className="text-base font-semibold text-content-primary">
                  Mining Math & Metrics from Career Vault...
                </h3>
                <p className="mt-1 text-xs text-content-muted max-w-md">
                  Scanning your master notes, brag sheets, and achievements against active resume bullets and target role requirements.
                </p>
              </div>
            </div>
          )}

          {/* Error state */}
          {!loading && error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-600 dark:text-red-400">
              <div className="font-semibold">Unable to analyze Career Vault</div>
              <div className="mt-1 text-xs">{error}</div>
            </div>
          )}

          {/* Empty Vault state */}
          {!loading && !error && wordCount === 0 && (
            <div className="rounded-2xl border border-dashed border-border-theme p-10 text-center space-y-4 bg-surface-subtle/40">
              <div className="text-4xl">🗄️</div>
              <div>
                <h3 className="text-lg font-bold text-content-primary">Your Career Vault is Empty</h3>
                <p className="mt-1 text-sm text-content-muted max-w-md mx-auto">
                  Add your raw project notes, performance review achievements, team sizes, and metrics to your Career Vault so the AI can upgrade your resume bullets with verified math.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenVault()
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition"
              >
                <span>🗄️</span>
                <span>Open Career Vault</span>
              </button>
            </div>
          )}

          {/* Upgrades Results */}
          {!loading && !error && wordCount > 0 && (
            <div className="space-y-6">
              {/* Target Job Requirement Lens Banner */}
              <div className="rounded-2xl border border-brand-500/25 bg-gradient-to-br from-brand-500/5 via-surface to-brand-500/5 p-4 text-xs shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-400">
                      <Target className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-content-primary">
                          {customRole || customJd ? `Target Job Lens: ${customRole || 'Custom Job Description'}` : 'Target Job Requirement Lens'}
                        </span>
                        {customRole || customJd ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <Target className="h-3 w-3" />
                            <span>Role-Targeted Mode</span>
                          </span>
                        ) : (
                          <span className="rounded-full bg-surface border border-border-theme px-2 py-0.5 text-[10px] font-medium text-content-muted">
                            General Mode
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-content-muted mt-0.5">
                        {customRole || customJd
                          ? 'Filtering your Career Vault to cherry-pick ONLY accomplishments that directly match this job.'
                          : 'Mining general metrics from your vault. Specify a job below to filter for relevant skills only.'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowJdEditor(!showJdEditor)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border-theme bg-surface text-content-secondary hover:text-content-primary hover:bg-surface-hover text-xs font-medium transition"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Target className="h-3.5 w-3.5 text-brand-500" />
                      <span>{showJdEditor ? 'Hide Job Lens' : 'Target Specific Job / JD'}</span>
                    </span>
                    {showJdEditor ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                </div>

                {/* Collapsible Job Description / Role Editor */}
                {showJdEditor && (
                  <div className="mt-3.5 pt-3.5 border-t border-border-theme/70 space-y-3 animate-fade-in">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div className="md:col-span-1">
                        <label htmlFor="vault-target-role" className="block text-[11px] font-semibold text-content-primary mb-1">
                          Target Role Title
                        </label>
                        <input
                          id="vault-target-role"
                          type="text"
                          value={customRole}
                          onChange={(e) => setCustomRole(e.target.value)}
                          placeholder="e.g. Senior Backend Engineer"
                          className="w-full px-3 py-1.5 rounded-lg border border-border-theme bg-surface text-content-primary text-xs focus:outline-none focus:border-brand-500"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label htmlFor="vault-target-jd" className="block text-[11px] font-semibold text-content-primary mb-1">
                          Job Requirements or Posting Snippet
                        </label>
                        <textarea
                          id="vault-target-jd"
                          rows={2}
                          value={customJd}
                          onChange={(e) => setCustomJd(e.target.value)}
                          placeholder="Paste key requirements (e.g. distributed systems, Kafka, low-latency APIs, 99.99% SLAs)..."
                          className="w-full px-3 py-1.5 rounded-lg border border-border-theme bg-surface text-content-primary text-xs focus:outline-none focus:border-brand-500 resize-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-content-muted italic">
                        Tip: Adding requirements ensures your resume highlights the exact skills hiring managers search for.
                      </span>
                      <button
                        type="button"
                        disabled={loading}
                        aria-busy={loading}
                        onClick={() => runUpgrade(customRole, customJd)}
                        className={`group relative overflow-hidden inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-600 text-white font-semibold text-xs shadow-sm transition ${
                          loading
                            ? 'cursor-wait opacity-90'
                            : 'hover:bg-brand-700 active:scale-[0.98]'
                        }`}
                      >
                        {loading && (
                          <span className="absolute inset-0 bg-white/20 animate-pulse pointer-events-none" aria-hidden="true" />
                        )}
                        <RefreshCw className={`relative z-10 h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                        <span className="relative z-10">{loading ? 'Re-mining Vault...' : 'Re-mine Vault for this Job'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Bullet Upgrades Section */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-base font-bold text-content-primary flex items-center gap-2">
                    <Zap className="h-4 w-4 text-amber-500" />
                    <span>Quantified Bullet Upgrades</span>
                    <span className="rounded-full bg-brand-500/10 text-brand-600 dark:text-brand-400 px-2 py-0.5 text-xs font-semibold">
                      {upgrades.length}
                    </span>
                  </h3>
                  {upgrades.length > 0 && (
                    <span className="text-xs text-content-muted">
                      {acceptedUpgradeIds.size} of {upgrades.length} accepted
                    </span>
                  )}
                </div>

                {upgrades.length === 0 ? (
                  <div className="rounded-xl border border-border-theme bg-surface-subtle p-5 text-center text-xs text-content-muted">
                    No vague bullets found in your resume that could be further enhanced by current vault notes. Check out the suggestions below!
                  </div>
                ) : (
                  <div className="space-y-4">
                    {upgrades.map((up, idx) => {
                      const key = getUpgradeKey(up, idx)
                      const isAccepted = acceptedUpgradeIds.has(key)
                      const isEditing = editingUpgradeId === key
                      const currentText = customTextMap[key] || up.improved

                      return (
                        <div
                          key={key}
                          className={`rounded-2xl border p-5 transition ${
                            isAccepted
                              ? 'border-emerald-500/40 bg-emerald-500/5'
                              : 'border-border-theme bg-surface hover:border-brand-500/40'
                          }`}
                        >
                          {/* Card Top Metadata */}
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400">
                                {up.section.toUpperCase()}{up.entry_title ? ` • ${up.entry_title}` : ''}
                              </span>
                              {isAccepted && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                                  ✓ Accepted
                                </span>
                              )}
                            </div>
                            {up.metrics_added && up.metrics_added.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {up.metrics_added.map((m, mIdx) => (
                                  <span
                                    key={mIdx}
                                    className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300"
                                  >
                                    +{m}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Matched JD Requirement Badge */}
                          {up.matched_jd_requirement && (
                            <div className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-brand-500/25 bg-brand-500/10 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:text-brand-300">
                              <Target className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400 shrink-0" />
                              <span>
                                Matches Job Requirement: <span className="font-bold underline decoration-brand-500/40">{up.matched_jd_requirement}</span>
                              </span>
                            </div>
                          )}

                          {/* Original Bullet */}
                          <div className="mb-2 text-xs">
                            <span className="font-semibold text-content-muted">Original: </span>
                            <span className="line-through text-content-muted">{up.original}</span>
                          </div>

                          {/* Upgraded Bullet */}
                          <div className="mb-3 text-sm">
                            <span className="font-semibold text-content-primary">Upgraded: </span>
                            {isEditing ? (
                              <div className="mt-1">
                                <textarea
                                  value={currentText}
                                  onChange={(e) =>
                                    setCustomTextMap((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  rows={3}
                                  className="w-full rounded-lg border border-brand-500 bg-surface-subtle p-2 text-sm text-content-primary focus:outline-none"
                                />
                                <div className="mt-1 flex justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditingUpgradeId(null)}
                                    className="text-xs text-content-muted hover:underline"
                                  >
                                    Done Editing
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <span className="font-medium text-emerald-700 dark:text-emerald-300">
                                {currentText}
                              </span>
                            )}
                          </div>

                          {/* Grounding & Alignment Reason */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs rounded-xl bg-surface-subtle p-3 text-content-secondary mb-3">
                            {up.vault_source_excerpt && (
                              <div>
                                <span className="inline-flex items-center gap-1 font-semibold text-content-primary">
                                  <Lightbulb className="h-3.5 w-3.5 text-amber-500" />
                                  <span>Grounded in Vault:</span>
                                </span>
                                <div className="italic text-content-muted mt-0.5">"{up.vault_source_excerpt}"</div>
                              </div>
                            )}
                            {up.jd_alignment_reason && (
                              <div>
                                <span className="inline-flex items-center gap-1 font-semibold text-content-primary">
                                  <Target className="h-3.5 w-3.5 text-brand-500" />
                                  <span>Role Relevance:</span>
                                </span>
                                <div className="text-content-muted mt-0.5">{up.jd_alignment_reason}</div>
                              </div>
                            )}
                          </div>

                          {/* Card Action Buttons */}
                          <div className="flex items-center justify-end gap-2 pt-2 border-t border-border-theme/40">
                            {!isAccepted ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => setEditingUpgradeId(isEditing ? null : key)}
                                  className="rounded-lg border border-border-theme px-3 py-1.5 text-xs font-medium text-content-secondary hover:bg-surface-subtle"
                                >
                                  {isEditing ? 'Cancel Edit' : '✏️ Edit Wording'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAcceptUpgrade(up, idx)}
                                  className="rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 transition"
                                >
                                  ✓ Accept Upgrade
                                </button>
                              </>
                            ) : (
                              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                                Staged in active draft
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Recommended High-Value Additions */}
              {additions.length > 0 && (
                <div>
                  <h3 className="text-base font-bold text-content-primary flex items-center gap-2 mb-3">
                    <span>🌟</span>
                    <span>High-Value Contributions Found in Vault</span>
                    <span className="rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 px-2 py-0.5 text-xs font-semibold">
                      {additions.length}
                    </span>
                  </h3>
                  <div className="space-y-3">
                    {additions.map((addition, aIdx) => {
                      const aKey = `add-${aIdx}-${addition.bullet.substring(0, 20)}`
                      const isAdded = acceptedAdditions.has(aKey)

                      return (
                        <div
                          key={aKey}
                          className="rounded-xl border border-border-theme bg-surface p-4 text-xs space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-content-primary">
                              {addition.entry_title} ({addition.section})
                            </span>
                            <span className="text-[11px] text-content-muted">{addition.reason}</span>
                          </div>
                          {addition.matched_jd_requirement && (
                            <div className="inline-flex items-center gap-1.5 rounded-md border border-brand-500/25 bg-brand-500/10 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:text-brand-300">
                              <Target className="h-3 w-3 text-brand-600 dark:text-brand-400 shrink-0" />
                              <span>Matches Requirement: {addition.matched_jd_requirement}</span>
                            </div>
                          )}
                          <div className="text-sm font-medium text-content-secondary">
                            • {addition.bullet}
                          </div>
                          <div className="flex justify-end pt-1">
                            {!isAdded ? (
                              <button
                                type="button"
                                onClick={() => handleAcceptAddition(addition, aIdx)}
                                className="rounded-lg border border-brand-500/40 bg-brand-500/10 px-3 py-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-500/20"
                              >
                                + Add to Resume Draft
                              </button>
                            ) : (
                              <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                                ✓ Added to draft
                              </span>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}

              {/* Targeted Metric Prompts */}
              {metricPrompts.length > 0 && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-content-primary flex items-center gap-1.5">
                      <span>❓</span> Prompting for Missing Numbers
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose()
                        onOpenVault()
                      }}
                      className="text-amber-700 dark:text-amber-300 font-semibold hover:underline"
                    >
                      Update Career Vault →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {metricPrompts.map((prompt, pIdx) => (
                      <div key={pIdx} className="rounded-lg bg-surface p-3 border border-border-theme">
                        <div className="font-semibold text-content-primary">{prompt.question}</div>
                        {prompt.suggested_metric_types && prompt.suggested_metric_types.length > 0 && (
                          <div className="mt-1 flex items-center gap-1 text-[11px] text-content-muted">
                            <span>Suggested metrics:</span>
                            {prompt.suggested_metric_types.map((type, tIdx) => (
                              <span key={tIdx} className="rounded bg-surface-subtle px-1.5 py-0.5 font-mono">
                                {type}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-theme p-5 bg-surface-subtle/50 rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border-theme bg-surface px-4 py-2 text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            {upgrades.length > 0 && (
              <button
                type="button"
                onClick={handleApplyAll}
                className="flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition"
              >
                <Rocket className="h-4 w-4" />
                <span>Apply All Upgrades ({upgrades.length})</span>
              </button>
            )}

            {(acceptedUpgradeIds.size > 0 || acceptedAdditions.size > 0) && (
              <button
                type="button"
                onClick={handleFinishAndClose}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 transition"
              >
                Done ({acceptedUpgradeIds.size + acceptedAdditions.size} applied)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
