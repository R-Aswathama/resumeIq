import { useEffect, useState } from 'react'
import { getCareerVault, updateCareerVault } from '../../api/client'

interface CareerVaultModalProps {
  open: boolean
  onClose: () => void
  onUpgradeWithVault?: () => void
  onVaultUpdated?: (hasContent: boolean) => void
}

export default function CareerVaultModal({
  open,
  onClose,
  onUpgradeWithVault,
  onVaultUpdated,
}: CareerVaultModalProps) {
  const [content, setContent] = useState('')
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [showTips, setShowTips] = useState(true)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setErrorMessage(null)
    setSavedSuccess(false)

    getCareerVault()
      .then((vault) => {
        if (cancelled) return
        setContent(vault.raw_content || '')
        setLastUpdated(vault.updated_at)
        onVaultUpdated?.(Boolean(vault.raw_content && vault.raw_content.trim().length > 0))
      })
      .catch((err) => {
        if (cancelled) return
        setErrorMessage(err instanceof Error ? err.message : 'Could not load career vault.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, onVaultUpdated])

  if (!open) return null

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0
  const charCount = content.length

  async function handleSave(): Promise<boolean> {
    setSaving(true)
    setErrorMessage(null)
    setSavedSuccess(false)

    try {
      const updated = await updateCareerVault(content)
      setLastUpdated(updated.updated_at)
      setSavedSuccess(true)
      onVaultUpdated?.(Boolean(updated.raw_content && updated.raw_content.trim().length > 0))
      setTimeout(() => setSavedSuccess(false), 3000)
      return true
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save career vault.')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveAndUpgrade() {
    const success = await handleSave()
    if (success) {
      onUpgradeWithVault?.()
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="career-vault-title"
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-3xl flex-col rounded-2xl border border-border-theme bg-surface shadow-2xl"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-border-theme p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-500/10 text-2xl text-brand-500">
              🗄️
            </div>
            <div>
              <h2 id="career-vault-title" className="text-xl font-bold text-content-primary">
                Career Vault: Master History & Brag Sheet
              </h2>
              <p className="mt-0.5 text-xs text-content-muted">
                Persistent across all resume variants. Drop rough notes, metrics, and achievements.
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

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {/* Helpful Guidance Banner */}
          <div className="rounded-xl border border-brand-500/20 bg-brand-500/5 p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-content-primary flex items-center gap-1.5">
                <span>💡</span> What to dump in your Career Vault:
              </span>
              <button
                type="button"
                onClick={() => setShowTips(!showTips)}
                className="text-xs text-brand-600 dark:text-brand-400 hover:underline"
              >
                {showTips ? 'Hide tips' : 'Show tips'}
              </button>
            </div>
            {showTips && (
              <ul className="mt-2.5 grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-content-secondary">
                <li className="flex items-start gap-1.5">
                  <span className="text-brand-500">✓</span>
                  <span><strong>Quantifiable Math:</strong> QPS, DAU/MAU, latency drops (ms), $ revenue or cloud savings, % improvements.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-brand-500">✓</span>
                  <span><strong>Project Deep Dives:</strong> Architecture decisions, trade-offs, technologies used (Kafka, Postgres, Go, React).</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-brand-500">✓</span>
                  <span><strong>Performance Reviews:</strong> Feedback from managers, promotions, peer commendations, leadership moments.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <span className="text-brand-500">✓</span>
                  <span><strong>Zero Friction:</strong> No formatting needed! Raw bullets, rough paragraphs, or copied brag sheets work best.</span>
                </li>
              </ul>
            )}
          </div>

          {/* Feedback & Error states */}
          {errorMessage && (
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
              {errorMessage}
            </div>
          )}

          {/* Text Area */}
          <div className="relative">
            <textarea
              id="career-vault-input"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              disabled={loading}
              rows={14}
              placeholder={`Paste your complete career history, performance reviews, and brag sheets here...

Example notes:
• Microsoft (2022-2025):
  - Rewrote indexing pipeline in Go, dropping search p99 latency from 850ms to 90ms (-45%) across 2.4M daily queries.
  - Migrated 14 microservices to Kubernetes, saving $120k annually in cloud infrastructure.
  - Promoted to Senior Engineer in 2024 for architecting real-time streaming pipeline.

• Side Projects & College:
  - Built full-stack AI image generator with 35k active signups in first month.
  - 1st Place Winner at HackMIT 2021 (500+ participants).`}
              className="w-full rounded-xl border border-border-theme bg-surface-subtle p-4 font-mono text-sm leading-relaxed text-content-primary placeholder:text-content-muted/60 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          {/* Status bar */}
          <div className="flex flex-wrap items-center justify-between text-xs text-content-muted gap-2">
            <div className="flex items-center gap-3">
              <span className="font-medium text-content-secondary">
                {wordCount} {wordCount === 1 ? 'word' : 'words'}
              </span>
              <span>•</span>
              <span>{charCount.toLocaleString()} characters</span>
              {lastUpdated && (
                <>
                  <span>•</span>
                  <span>Last saved {new Date(lastUpdated).toLocaleDateString()} at {new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </>
              )}
            </div>
            {savedSuccess && (
              <span className="flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 animate-fade-in">
                <span>✓</span> Vault saved securely!
              </span>
            )}
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-theme p-5 bg-surface-subtle/50 rounded-b-2xl">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-border-theme bg-surface px-4 py-2 text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary"
          >
            Close
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading}
              className="rounded-xl border border-brand-500/30 bg-surface px-4 py-2 text-sm font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-500/10 transition disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Vault'}
            </button>

            {onUpgradeWithVault && (
              <button
                type="button"
                onClick={handleSaveAndUpgrade}
                disabled={saving || loading || !content.trim()}
                className="flex items-center gap-1.5 rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition disabled:opacity-50"
              >
                <span>✨</span>
                <span>Upgrade Resume with Vault</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
