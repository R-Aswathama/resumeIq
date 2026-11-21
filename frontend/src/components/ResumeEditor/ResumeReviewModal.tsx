import { useEffect, useMemo, useState } from 'react'
import { Archive, Check, Lightbulb, Pencil, Plus, RefreshCw, Rocket, Sparkles, Target, X, Zap } from 'lucide-react'
import type {
  BulletImprovement,
  BulletUpgrade,
  ResumeReview,
  StructuredResume,
  VaultAddition,
  VaultUpgradeResponse,
} from '../../types'
import type { BuiltInEditorTab } from './types'
import { PlacementSuggestionCard, targetTab } from './PlacementSuggestionCard'
import { normalizeEvidence } from './resumeGuidance'
import {
  applyAllUpgradesToResume,
  applyBulletUpgradeToResume,
  applyVaultAdditionToResume,
} from './vaultUpgradeApply'

interface ResumeReviewModalProps {
  loading: boolean
  review: ResumeReview | null
  error: string | null
  vaultUpgrade?: VaultUpgradeResponse | null
  vaultLoading?: boolean
  vaultError?: string | null
  activeDraft?: StructuredResume | null
  onApplyDraft?: (updatedDraft: StructuredResume, message: string) => void
  onOpenVault?: () => void
  onReview: () => void
  onEditSection: (section: BuiltInEditorTab) => void
  onClose: () => void
}

type ModalFilter = 'all' | 'vault' | 'audit'

function getUpgradeKey(up: BulletUpgrade, index: number): string {
  return up.bullet_id || `up-${index}-${up.original.slice(0, 24)}`
}

function getAdditionKey(addition: VaultAddition, index: number): string {
  return `add-${index}-${addition.bullet.slice(0, 24)}`
}

export default function ResumeReviewModal({
  loading,
  review,
  error,
  vaultUpgrade = null,
  vaultLoading = false,
  vaultError = null,
  activeDraft = null,
  onApplyDraft,
  onOpenVault,
  onReview,
  onEditSection,
  onClose,
}: ResumeReviewModalProps) {
  const [filter, setFilter] = useState<ModalFilter>('all')
  const [appliedUpgradeKeys, setAppliedUpgradeKeys] = useState<Set<string>>(new Set())
  const [appliedAdditionKeys, setAppliedAdditionKeys] = useState<Set<string>>(new Set())
  const [appliedReviewKeys, setAppliedReviewKeys] = useState<Set<string>>(new Set())
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [customTextMap, setCustomTextMap] = useState<Record<string, string>>({})

  useEffect(() => {
    setAppliedUpgradeKeys(new Set())
    setAppliedAdditionKeys(new Set())
    setAppliedReviewKeys(new Set())
    setEditingKey(null)
    setCustomTextMap({})
  }, [review, vaultUpgrade])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  const isRunning = loading || vaultLoading
  const upgrades = vaultUpgrade?.upgrades ?? []
  const additions = vaultUpgrade?.recommended_additions ?? []
  const vaultWordCount = vaultUpgrade?.vault_word_count ?? 0
  const metricPrompts = vaultWordCount > 0 ? (vaultUpgrade?.metric_prompts ?? []) : []

  // Deduplicate review bullet improvements already covered by Vault bullet upgrades
  const extraReviewBullets = useMemo(() => {
    if (!review?.bullet_improvements?.length) return []
    const vaultOriginals = new Set(upgrades.map((up) => normalizeEvidence(up.original)).filter(Boolean))
    return review.bullet_improvements.filter((item) => {
      const norm = normalizeEvidence(item.original)
      return !norm || !vaultOriginals.has(norm)
    })
  }, [review, upgrades])

  const vaultSectionCount = upgrades.length + additions.length + metricPrompts.length
  const reviewStrengths = review?.strengths ?? []
  const reviewFixes = review?.fixes ?? []
  const reviewPlacements = review?.placement_suggestions ?? []
  const auditSectionCount =
    reviewFixes.length +
    reviewPlacements.length +
    extraReviewBullets.length

  const unappliedUpgrades = upgrades.filter((up, idx) => !appliedUpgradeKeys.has(getUpgradeKey(up, idx)))
  const canApplyDirectly = Boolean(activeDraft && onApplyDraft)

  function handleApplyUpgrade(upgrade: BulletUpgrade, index: number) {
    if (!activeDraft || !onApplyDraft) return
    const key = getUpgradeKey(upgrade, index)
    const textToApply = (customTextMap[key] || upgrade.improved).trim()
    if (!textToApply) return
    const updated = applyBulletUpgradeToResume(activeDraft, upgrade, textToApply)
    onApplyDraft(updated, 'Applied Career Vault bullet upgrade.')
    setAppliedUpgradeKeys((prev) => new Set([...prev, key]))
    setEditingKey(null)
  }

  function handleApplyAllUpgrades() {
    if (!activeDraft || !onApplyDraft || unappliedUpgrades.length === 0) return
    const upgradesWithCustomText = unappliedUpgrades.map((up) => {
      const idx = upgrades.indexOf(up)
      const key = getUpgradeKey(up, idx)
      return customTextMap[key] ? { ...up, improved: customTextMap[key].trim() || up.improved } : up
    })
    const updated = applyAllUpgradesToResume(activeDraft, upgradesWithCustomText)
    onApplyDraft(updated, `Applied ${upgradesWithCustomText.length} Career Vault upgrades.`)
    setAppliedUpgradeKeys(new Set(upgrades.map((up, idx) => getUpgradeKey(up, idx))))
    setEditingKey(null)
  }

  function handleApplyAddition(addition: VaultAddition, index: number) {
    if (!activeDraft || !onApplyDraft) return
    const key = getAdditionKey(addition, index)
    const updated = applyVaultAdditionToResume(activeDraft, addition)
    onApplyDraft(updated, `Added Career Vault highlight to ${addition.entry_title}.`)
    setAppliedAdditionKeys((prev) => new Set([...prev, key]))
  }

  function handleApplyReviewBullet(improvement: BulletImprovement, index: number) {
    if (!activeDraft || !onApplyDraft) return
    const key = `rev-${index}-${improvement.original.slice(0, 24)}`
    const syntheticUpgrade: BulletUpgrade = {
      bullet_id: null,
      section: 'experience',
      entry_title: '',
      original: improvement.original,
      improved: improvement.improved,
      metrics_added: [],
      jd_alignment_reason: improvement.reason || '',
      vault_source_excerpt: '',
    }
    const updated = applyBulletUpgradeToResume(activeDraft, syntheticUpgrade, improvement.improved)
    onApplyDraft(updated, 'Applied stronger bullet rewrite.')
    setAppliedReviewKeys((prev) => new Set([...prev, key]))
  }

  const hasAnyResults = Boolean(review || (vaultUpgrade && (vaultWordCount > 0 || upgrades.length > 0)))
  const showVault = filter === 'all' || filter === 'vault'
  const showAudit = filter === 'all' || filter === 'audit'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-resume-title"
        className="animate-modal-in flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-6 py-5 shrink-0">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-sky-400">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 id="review-resume-title" className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  Review &amp; upgrade
                </h2>
                {vaultWordCount > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    <Archive className="h-3 w-3 text-brand-600 dark:text-sky-400" aria-hidden="true" />
                    <span>{vaultWordCount} words in Vault</span>
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                Quality audit and Career Vault metric upgrades in one pass. Remaining suggestions stay highlighted inline.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Action + Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/60 px-6 py-3 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-primary !min-h-9 !py-1.5 !px-3.5 text-xs sm:text-sm inline-flex items-center gap-1.5"
              onClick={onReview}
              disabled={isRunning}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRunning ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>
                {isRunning
                  ? 'Reviewing & checking Vault...'
                  : hasAnyResults
                    ? 'Re-run review'
                    : 'Review & upgrade'}
              </span>
            </button>

            {canApplyDirectly && unappliedUpgrades.length > 0 && (
              <button
                type="button"
                onClick={handleApplyAllUpgrades}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 transition cursor-pointer"
              >
                <Rocket className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Apply all Vault upgrades ({unappliedUpgrades.length})</span>
              </button>
            )}
          </div>

          {hasAnyResults && (vaultSectionCount > 0 || auditSectionCount > 0) && (
            <div
              role="tablist"
              aria-label="Filter review sections"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 text-xs"
            >
              <button
                type="button"
                role="tab"
                aria-selected={filter === 'all'}
                onClick={() => setFilter('all')}
                className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                  filter === 'all'
                    ? 'bg-brand-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All
              </button>
              {vaultSectionCount > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'vault'}
                  onClick={() => setFilter('vault')}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    filter === 'vault'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Vault upgrades ({vaultSectionCount})
                </button>
              )}
              {auditSectionCount > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={filter === 'audit'}
                  onClick={() => setFilter('audit')}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    filter === 'audit'
                      ? 'bg-brand-600 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Audit &amp; fixes ({auditSectionCount})
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-6 py-5 space-y-5">
          {error && (
            <p className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-300" role="alert">
              {error}
            </p>
          )}
          {vaultError && !error && (
            <p className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
              Career Vault metrics could not be checked right now ({vaultError}). Resume audit results are shown below.
            </p>
          )}

          {/* Initial Loading State */}
          {isRunning && !hasAnyResults && (
            <div className="flex flex-col items-center justify-center py-12 text-center space-y-3">
              <div className="h-9 w-9 animate-spin rounded-full border-4 border-brand-500 border-t-transparent" />
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Reviewing resume &amp; mining Career Vault metrics...
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-sm">
                  Checking structure, active voice, and cross-referencing your Career Vault for verified numbers.
                </p>
              </div>
            </div>
          )}

          {/* Gentle non-blocking prompt when Career Vault is empty */}
          {!vaultLoading && vaultUpgrade && vaultWordCount === 0 && onOpenVault && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 px-4 py-3 text-xs">
              <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                <Archive className="h-4 w-4 text-brand-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
                <span>Add project notes or metrics to your Career Vault to unlock verified bullet upgrades.</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenVault()
                }}
                className="font-semibold text-brand-700 dark:text-sky-400 hover:underline shrink-0 cursor-pointer"
              >
                Open Career Vault
              </button>
            </div>
          )}

          {/* Partial loading hint if one pass finished ahead of the other */}
          {isRunning && hasAnyResults && (
            <p className="inline-flex items-center gap-2 rounded-lg bg-brand-50 dark:bg-brand-950/40 px-3 py-1.5 text-xs font-medium text-brand-700 dark:text-sky-300">
              <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              <span>{vaultLoading ? 'Checking Career Vault for verified metrics...' : 'Finishing resume quality audit...'}</span>
            </p>
          )}

          {/* Executive Summary */}
          {review && (
            <p className="text-sm leading-6 text-slate-700 dark:text-slate-300">{review.summary}</p>
          )}

          {/* VAULT UPGRADES SECTION */}
          {showVault && vaultSectionCount > 0 && (
            <div className="space-y-4">
              {upgrades.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                      <Zap className="h-4 w-4 text-amber-500" aria-hidden="true" />
                      <span>Career Vault bullet upgrades</span>
                      <span className="rounded-full bg-brand-500/10 text-brand-700 dark:text-sky-300 px-2 py-0.5 text-[11px] font-semibold">
                        {upgrades.length}
                      </span>
                    </h3>
                    {appliedUpgradeKeys.size > 0 && (
                      <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {appliedUpgradeKeys.size} of {upgrades.length} applied
                      </span>
                    )}
                  </div>

                  <div className="space-y-3">
                    {upgrades.map((up, idx) => {
                      const key = getUpgradeKey(up, idx)
                      const isApplied = appliedUpgradeKeys.has(key)
                      const isEditing = editingKey === key
                      const currentText = customTextMap[key] ?? up.improved

                      return (
                        <div
                          key={key}
                          className={`rounded-xl border p-4 text-sm transition ${
                            isApplied
                              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-brand-700 dark:text-sky-400">
                              {up.section}{up.entry_title ? ` · ${up.entry_title}` : ''}
                            </span>
                            {up.metrics_added && up.metrics_added.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {up.metrics_added.map((m, mIdx) => (
                                  <span
                                    key={mIdx}
                                    className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-300"
                                  >
                                    +{m}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {up.matched_jd_requirement && (
                            <div className="mb-2 inline-flex items-center gap-1 rounded-md bg-brand-500/10 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:text-sky-300">
                              <Target className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span>Matches: {up.matched_jd_requirement}</span>
                            </div>
                          )}

                          <p className="text-xs text-slate-500 dark:text-slate-400 line-through decoration-rose-400">
                            {up.original}
                          </p>

                          {isEditing ? (
                            <div className="mt-2 space-y-1.5">
                              <textarea
                                value={currentText}
                                onChange={(e) => setCustomTextMap((prev) => ({ ...prev, [key]: e.target.value }))}
                                rows={3}
                                aria-label="Edit upgraded bullet wording"
                                className="w-full rounded-lg border border-brand-500 bg-slate-50 dark:bg-slate-800 p-2 text-sm text-slate-900 dark:text-white focus:outline-none"
                              />
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => setEditingKey(null)}
                                  className="text-xs font-medium text-slate-500 hover:underline cursor-pointer"
                                >
                                  Done editing
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-1.5 font-medium text-slate-900 dark:text-white">{currentText}</p>
                          )}

                          {(up.vault_source_excerpt || up.jd_alignment_reason) && (
                            <div className="mt-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                              {up.vault_source_excerpt && (
                                <p className="flex items-start gap-1.5">
                                  <Lightbulb className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
                                  <span className="italic">Vault note: &ldquo;{up.vault_source_excerpt}&rdquo;</span>
                                </p>
                              )}
                              {up.jd_alignment_reason && (
                                <p className="text-slate-500 dark:text-slate-400">{up.jd_alignment_reason}</p>
                              )}
                            </div>
                          )}

                          {canApplyDirectly && (
                            <div className="mt-3 flex items-center justify-end gap-2">
                              {isApplied ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Applied</span>
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => setEditingKey(isEditing ? null : key)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                                  >
                                    <Pencil className="h-3 w-3" aria-hidden="true" />
                                    <span>{isEditing ? 'Cancel' : 'Edit'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleApplyUpgrade(up, idx)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                                  >
                                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Apply upgrade</span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {additions.length > 0 && (
                <section className="space-y-2.5 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <span>Strong highlights in your Career Vault</span>
                    <span className="rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">
                      {additions.length}
                    </span>
                  </h3>
                  <div className="space-y-2">
                    {additions.map((addition, aIdx) => {
                      const aKey = getAdditionKey(addition, aIdx)
                      const isAdded = appliedAdditionKeys.has(aKey)
                      return (
                        <div
                          key={aKey}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3.5 text-xs space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {addition.entry_title} ({addition.section})
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">{addition.reason}</span>
                          </div>
                          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                            {addition.bullet}
                          </p>
                          {canApplyDirectly && (
                            <div className="flex justify-end pt-1">
                              {isAdded ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Added to resume</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleApplyAddition(addition, aIdx)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-brand-500/40 bg-brand-500/10 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:text-sky-300 hover:bg-brand-500/20 cursor-pointer"
                                >
                                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Add to resume</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {metricPrompts.length > 0 && (
                <section className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-slate-900 dark:text-white">Missing metrics to quantify</h3>
                    {onOpenVault && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose()
                          onOpenVault()
                        }}
                        className="font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
                      >
                        Update Career Vault
                      </button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {metricPrompts.map((prompt, pIdx) => (
                      <div key={pIdx} className="rounded-lg bg-white dark:bg-slate-900 p-3 border border-amber-200/70 dark:border-slate-800">
                        <p className="font-semibold text-slate-900 dark:text-white">{prompt.question}</p>
                        {prompt.suggested_metric_types && prompt.suggested_metric_types.length > 0 && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                            <span>Try adding:</span>
                            {prompt.suggested_metric_types.map((type, tIdx) => (
                              <span key={tIdx} className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 font-mono">
                                {type}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          )}

          {/* AUDIT & FIXES SECTION */}
          {showAudit && review && (
            <div className="space-y-4">
              {reviewStrengths.length > 0 && (
                <section className={showVault && vaultSectionCount > 0 ? 'border-t border-slate-200 dark:border-slate-800 pt-4' : ''}>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">What&apos;s working</h3>
                  <ul className="mt-2 grid gap-1 text-sm text-slate-700 dark:text-slate-300">
                    {reviewStrengths.map((strength, index) => (
                      <li key={index} className="flex gap-2">
                        <span aria-hidden="true" className="text-emerald-600 dark:text-emerald-400">✓</span>
                        <span>{strength}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {reviewPlacements.length > 0 && (
                <section className="border-t border-slate-200 dark:border-slate-800 pt-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Structure suggestions</h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Existing content that would be stronger in another section. Nothing moves automatically.
                  </p>
                  <div className="mt-2 grid gap-2">
                    {reviewPlacements.map((suggestion, index) => (
                      <PlacementSuggestionCard key={index} suggestion={suggestion} onReview={onEditSection} />
                    ))}
                  </div>
                </section>
              )}

              {reviewFixes.length > 0 && (
                <section className="border-t border-slate-200 dark:border-slate-800 pt-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Quality fixes</h3>
                  <div className="mt-2 grid gap-2">
                    {reviewFixes.map((fix, index) => {
                      const tab = targetTab(fix.section)
                      return (
                        <div key={index} className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/40 p-3 text-sm">
                          <p className="font-medium text-amber-900 dark:text-amber-200">{fix.add}</p>
                          <p className="mt-1 text-amber-800 dark:text-amber-300">{fix.reason}</p>
                          {tab && (
                            <button
                              type="button"
                              onClick={() => onEditSection(tab)}
                              className="mt-2 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-amber-900 dark:text-amber-300 underline cursor-pointer"
                            >
                              Edit {fix.section}
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}

              {extraReviewBullets.length > 0 && (
                <section className="border-t border-slate-200 dark:border-slate-800 pt-4">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Stronger bullets</h3>
                  <div className="mt-2 grid gap-3">
                    {extraReviewBullets.map((improvement, index) => {
                      const key = `rev-${index}-${improvement.original.slice(0, 24)}`
                      const isApplied = appliedReviewKeys.has(key)
                      return (
                        <div key={key} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-sm">
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-through decoration-rose-400">
                            {improvement.original}
                          </p>
                          <p className="mt-1 font-medium text-slate-900 dark:text-white">{improvement.improved}</p>
                          {improvement.reason && (
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{improvement.reason}</p>
                          )}
                          {canApplyDirectly && (
                            <div className="mt-2 flex justify-end">
                              {isApplied ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Applied</span>
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleApplyReviewBullet(improvement, index)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-brand-600 px-3 py-1 text-xs font-semibold text-white hover:bg-brand-700 transition cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Apply rewrite</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 px-6 py-3.5 rounded-b-2xl shrink-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Nothing changes automatically. Remaining suggestions stay highlighted inline in the editor.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-1.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
