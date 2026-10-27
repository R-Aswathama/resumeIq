import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Archive, ArrowUpRight, CheckCircle2, Plus, Sparkles } from 'lucide-react'
import type { VaultRemediation } from '../types'

interface VaultRemediationCardsProps {
  remediations: VaultRemediation[]
  potentialScore?: number | null
  vaultScoreDelta?: number | null
  onApplyRemediation?: (remediation: VaultRemediation) => void
  onOpenEditor?: (remediation: VaultRemediation) => void
  appliedIds?: Set<string>
  editorUrl?: string
}

export default function VaultRemediationCards({
  remediations,
  potentialScore,
  vaultScoreDelta,
  onApplyRemediation,
  onOpenEditor,
  appliedIds = new Set(),
  editorUrl,
}: VaultRemediationCardsProps) {
  const [internalApplied, setInternalApplied] = useState<Set<string>>(new Set())

  if (!remediations || remediations.length === 0) {
    return null
  }

  const isApplied = (id: string) => appliedIds.has(id) || internalApplied.has(id)

  const handleApply = (remediation: VaultRemediation) => {
    if (onApplyRemediation) {
      onApplyRemediation(remediation)
    }
    setInternalApplied((prev) => new Set(prev).add(remediation.id))
  }

  return (
    <section
      aria-labelledby="vault-remediations-heading"
      className="rounded-2xl border border-brand-200 dark:border-brand-800/80 bg-gradient-to-b from-brand-50/50 to-white dark:from-brand-950/20 dark:to-slate-900 p-5 sm:p-6 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 dark:bg-brand-900/60 text-brand-700 dark:text-brand-300">
            <Archive className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3
              id="vault-remediations-heading"
              className="text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2"
            >
              Found in Your Career Vault
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 dark:bg-brand-900/70 px-2 py-0.5 text-xs font-semibold text-brand-800 dark:text-brand-200">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {remediations.length} {remediations.length === 1 ? 'match' : 'matches'}
              </span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
              These missing requirements match accomplishments logged in your Vault. Add them to close the gap.
            </p>
          </div>
        </div>

        {typeof potentialScore === 'number' && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 dark:border-brand-800 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 shadow-xs">
            <span>Potential ATS Score:</span>
            <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums">{potentialScore}%</span>
            {vaultScoreDelta ? (
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                (+{vaultScoreDelta} pts)
              </span>
            ) : null}
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-4 sm:grid-cols-1">
        {remediations.map((rem) => {
          const applied = isApplied(rem.id)
          return (
            <article
              key={rem.id}
              className={`rounded-xl border transition-all p-4 ${
                applied
                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-brand-300 dark:hover:border-brand-700'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:text-rose-300">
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

                {onApplyRemediation ? (
                  <button
                    type="button"
                    onClick={() => handleApply(rem)}
                    disabled={applied}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      applied
                        ? 'border border-emerald-300 dark:border-emerald-700 bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200 cursor-default'
                        : 'bg-brand-600 text-white hover:bg-brand-700 dark:bg-brand-500 dark:hover:bg-brand-600 shadow-xs'
                    }`}
                    aria-label={applied ? `Remediation for ${rem.requirement} applied` : `Apply remediation for ${rem.requirement}`}
                  >
                    {applied ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        Applied
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        Apply to Resume
                      </>
                    )}
                  </button>
                ) : editorUrl ? (
                  <Link
                    to={editorUrl}
                    onClick={() => {
                      if (onOpenEditor) onOpenEditor(rem)
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/50 px-3 py-1 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:bg-brand-100 dark:hover:bg-brand-900/60 transition-all"
                  >
                    Open Editor to Apply
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>

              {/* Evidence from Career Vault */}
              <div className="mt-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5 text-xs text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-800">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  Proof from your Career Vault:{' '}
                </span>
                <span className="italic">&ldquo;{rem.vault_evidence}&rdquo;</span>
              </div>

              {/* Recommended Actionable Bullet */}
              <div className="mt-2 text-sm text-slate-800 dark:text-slate-200">
                <span className="font-semibold text-xs text-brand-700 dark:text-brand-400 block mb-1">
                  Recommended Bullet to Add:
                </span>
                <p className="rounded-md bg-white dark:bg-slate-950 p-2.5 border border-slate-200/80 dark:border-slate-800 font-mono text-xs leading-relaxed">
                  • {rem.recommended_bullet}
                </p>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
