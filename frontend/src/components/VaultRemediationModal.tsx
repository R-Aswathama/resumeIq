import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Archive, ArrowRight, ArrowUpRight, Sparkles, X } from 'lucide-react'
import type { VaultRemediation } from '../types'

interface VaultRemediationModalProps {
  open: boolean
  onClose: () => void
  remediations: VaultRemediation[]
  currentScore: number
  potentialScore?: number | null
  vaultScoreDelta?: number | null
  editorUrl?: string
  onOpenEditor?: () => void
}

export default function VaultRemediationModal({
  open,
  onClose,
  remediations,
  currentScore,
  potentialScore,
  vaultScoreDelta,
  editorUrl,
  onOpenEditor,
}: VaultRemediationModalProps) {
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    closeButtonRef.current?.focus()

    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  if (!open || !remediations || remediations.length === 0) {
    return null
  }

  const delta = vaultScoreDelta ?? (potentialScore ? potentialScore - currentScore : 0)

  const handleOpenEditor = () => {
    if (onOpenEditor) onOpenEditor()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="vault-remediation-modal-title"
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl"
      >
        {/* Header */}
        <header className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300">
              <Archive className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="vault-remediation-modal-title"
                className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2"
              >
                Found in Your Career Vault
                <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 dark:bg-brand-900/70 px-2 py-0.5 text-xs font-semibold text-brand-800 dark:text-brand-200">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {remediations.length} {remediations.length === 1 ? 'match' : 'matches'}
                </span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                These missing requirements match accomplishments logged in your Vault.
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close Career Vault modal"
            className="journey-btn-quiet h-10 w-10 shrink-0 p-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white grid place-items-center"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {/* Potential Score Comparison Strip */}
        <div className="border-b border-slate-200/80 dark:border-slate-800 bg-brand-50/50 dark:bg-brand-950/30 px-5 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
            <span className="font-medium">Current ATS Score:</span>
            <span className="font-bold text-slate-900 dark:text-white">{currentScore}%</span>
            <span aria-hidden="true" className="text-slate-400">→</span>
            <span className="font-medium">Potential:</span>
            <span className="font-bold text-brand-700 dark:text-brand-300 text-sm">{potentialScore}%</span>
            <span className="font-bold text-emerald-600 dark:text-emerald-400">
              (+{delta} pts with Vault)
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400">
            Base score remains grounded on your active resume.
          </p>
        </div>

        {/* Scrollable Remediation Cards */}
        <div className="min-h-0 overflow-y-auto px-5 py-5 sm:px-6 space-y-4">
          {remediations.map((rem) => (
            <article
              key={rem.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/90 p-4 hover:border-brand-300 dark:hover:border-brand-700 transition-all"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center rounded-md bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
                    ✕ Missing in Resume: {rem.requirement}
                  </span>
                  <span className="inline-flex items-center rounded-md bg-emerald-100 dark:bg-emerald-950/60 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                    +{rem.score_delta} pts match
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
                    Target: {rem.target_section}
                    {rem.target_entry ? ` (${rem.target_entry})` : ''}
                  </span>
                </div>

                {editorUrl && (
                  <Link
                    to={editorUrl}
                    onClick={handleOpenEditor}
                    className="inline-flex items-center gap-1 rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/50 px-2.5 py-1 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:bg-brand-100 dark:hover:bg-brand-900/60 transition-all"
                  >
                    Open Editor to Apply
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                )}
              </div>

              {/* Proof from Vault */}
              <div className="mt-3 rounded-lg bg-white dark:bg-slate-800/60 p-2.5 text-xs text-slate-700 dark:text-slate-300 border border-slate-200/80 dark:border-slate-800">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Proof from your Career Vault:{' '}
                </span>
                <span className="italic">&ldquo;{rem.vault_evidence}&rdquo;</span>
              </div>

              {/* Recommended Bullet */}
              <div className="mt-2">
                <span className="font-semibold text-xs text-brand-700 dark:text-brand-400 block mb-1">
                  Recommended Bullet to Add:
                </span>
                <p className="rounded-md bg-white dark:bg-slate-950 p-2.5 border border-slate-200/80 dark:border-slate-800 font-mono text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                  • {rem.recommended_bullet}
                </p>
              </div>
            </article>
          ))}
        </div>

        {/* Footer */}
        <footer className="flex items-center justify-between border-t border-slate-200 dark:border-slate-800 px-5 py-3 sm:px-6 bg-slate-50 dark:bg-slate-800/40">
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {remediations.length} {remediations.length === 1 ? 'accomplishment' : 'accomplishments'} ready to apply
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              Close
            </button>
            {editorUrl && (
              <Link
                to={editorUrl}
                onClick={handleOpenEditor}
                className="journey-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold"
              >
                Open in Resume Editor
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
          </div>
        </footer>
      </section>
    </div>
  )
}
