import { useEffect, useId, useRef, useState } from 'react'
import { Check, LoaderCircle, RefreshCw, Scissors, Sparkles, Target, Wand2, X } from 'lucide-react'
import type { InlineBulletRewriteAction, InlineBulletRewriteResponse } from '../../types'

export interface BulletAiRewriteParams {
  bulletText: string
  action: InlineBulletRewriteAction
  section: string
  entryTitle?: string | null
  entrySubtitle?: string | null
}

interface BulletAiActionOption {
  id: InlineBulletRewriteAction
  label: string
  hint: string
  icon: typeof Sparkles
}

const BULLET_AI_OPTIONS: BulletAiActionOption[] = [
  {
    id: 'vault_metric',
    label: 'Add Vault metric',
    hint: 'Pull matching numbers and scale from your Career Vault',
    icon: Wand2,
  },
  {
    id: 'sharpen',
    label: 'Sharpen impact',
    hint: 'Stronger action verb and clearer XYZ phrasing',
    icon: Sparkles,
  },
  {
    id: 'shorten',
    label: 'Shorten to 1 line',
    hint: 'Trim filler words while keeping core metrics',
    icon: Scissors,
  },
  {
    id: 'tailor',
    label: 'Tailor to JD',
    hint: 'Align wording with your active target role',
    icon: Target,
  },
]

function hasNativePopover(): boolean {
  return (
    typeof HTMLElement !== 'undefined' &&
    Object.prototype.hasOwnProperty.call(HTMLElement.prototype, 'popover')
  )
}

export interface BulletAiTriggerProps {
  bulletLabel: string
  bulletText: string
  disabled?: boolean
  loading?: boolean
  hasActiveJd?: boolean
  onSelectAction: (action: InlineBulletRewriteAction) => void
}

/**
 * Compact sparkle button + viewport-aware popover action panel (button-revealing-a-button-group).
 * Intentionally omits role="menu" / aria-haspopup per modern-web-guidance viewport-aware-dropdowns.
 */
export function BulletAiTrigger({
  bulletLabel,
  bulletText,
  disabled = false,
  loading = false,
  hasActiveJd = false,
  onSelectAction,
}: BulletAiTriggerProps) {
  const panelId = useId()
  const [fallbackOpen, setFallbackOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const useNative = hasNativePopover()

  useEffect(() => {
    if (useNative || !fallbackOpen) return
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setFallbackOpen(false)
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFallbackOpen(false)
    }
    window.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleEscape)
    return () => {
      window.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [useNative, fallbackOpen])

  const handleChoose = (action: InlineBulletRewriteAction) => {
    if (useNative && popoverRef.current) {
      try {
        ;(popoverRef.current as HTMLElement & { hidePopover?: () => void }).hidePopover?.()
      } catch {
        // Ignore if already closed
      }
    } else {
      setFallbackOpen(false)
    }
    onSelectAction(action)
  }

  const isDisabled = disabled || loading || !bulletText.trim()

  const panelContent = (
    <div className="grid gap-1">
      <div className="px-2 py-1 text-[11px] font-semibold text-content-muted">
        Rewrite bullet with AI
      </div>
      {BULLET_AI_OPTIONS.map((option) => {
        const Icon = option.icon
        const hint =
          option.id === 'tailor' && !hasActiveJd
            ? 'Refine phrasing for your target role'
            : option.hint
        return (
          <button
            key={option.id}
            type="button"
            onClick={() => handleChoose(option.id)}
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 cursor-pointer"
          >
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-brand-50 text-brand-700 dark:bg-sky-950/60 dark:text-sky-300">
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold text-content-primary">{option.label}</span>
              <span className="block text-[11px] leading-snug text-content-muted">{hint}</span>
            </span>
          </button>
        )
      })}
    </div>
  )

  return (
    <div ref={containerRef} className="relative inline-flex">
      <button
        type="button"
        disabled={isDisabled}
        aria-label={`AI rewrite ${bulletLabel}`}
        title={
          !bulletText.trim()
            ? 'Type a bullet first to rewrite with AI'
            : `AI rewrite ${bulletLabel}`
        }
        {...(useNative
          ? ({ popovertarget: panelId } as Record<string, string>)
          : {
              'aria-expanded': fallbackOpen,
              'aria-controls': panelId,
              onClick: () => setFallbackOpen((current) => !current),
            })}
        className="journey-btn-quiet !min-h-8 h-8 w-8 px-1.5 no-underline text-brand-700 hover:text-brand-800 dark:text-sky-400 dark:hover:text-sky-300 disabled:opacity-40"
      >
        {loading ? (
          <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        )}
      </button>

      {useNative ? (
        <div
          id={panelId}
          ref={popoverRef}
          {...({ popover: 'auto' } as Record<string, string>)}
          className="ai-action-popover w-64 rounded-xl border border-border-theme bg-surface p-1.5 text-content-primary shadow-xl"
        >
          {panelContent}
        </div>
      ) : (
        fallbackOpen && (
          <div
            id={panelId}
            className="absolute right-0 top-full z-40 mt-1.5 w-64 rounded-xl border border-border-theme bg-surface p-1.5 text-content-primary shadow-xl"
          >
            {panelContent}
          </div>
        )
      )}
    </div>
  )
}

export interface InlineBulletRewriteCardProps {
  result: InlineBulletRewriteResponse
  action: InlineBulletRewriteAction
  loading?: boolean
  onApply: () => void
  onRetry: () => void
  onDismiss: () => void
}

const ACTION_BADGE_LABEL: Record<InlineBulletRewriteAction, string> = {
  vault_metric: 'Career Vault metric',
  sharpen: 'Sharpened impact',
  shorten: 'Shortened for 1 line',
  tailor: 'Tailored to role',
}

export function InlineBulletRewriteCard({
  result,
  action,
  loading = false,
  onApply,
  onRetry,
  onDismiss,
}: InlineBulletRewriteCardProps) {
  return (
    <div
      role="region"
      aria-label="Inline AI bullet rewrite"
      className="mt-2 ml-4.5 rounded-xl border border-brand-200 dark:border-sky-800/70 bg-brand-50/50 dark:bg-sky-950/30 p-3 text-xs space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 dark:bg-sky-900/60 px-2 py-0.5 text-[11px] font-semibold text-brand-800 dark:text-sky-200">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>{ACTION_BADGE_LABEL[action]}</span>
          </span>
          {result.used_vault && (
            <span className="rounded-full border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
              Grounded in Vault
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss AI rewrite"
          className="inline-flex h-6 w-6 items-center justify-center rounded-md text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>

      <p className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-surface px-2.5 py-2 text-sm font-medium leading-relaxed text-content-primary">
        {result.improved}
      </p>

      {result.vault_excerpt && (
        <p className="rounded-lg bg-surface-subtle px-2.5 py-1.5 text-[11px] leading-relaxed text-content-secondary">
          <span className="font-semibold text-content-primary">Vault note used:</span> {result.vault_excerpt}
        </p>
      )}

      {result.metrics_added.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {result.metrics_added.map((metric) => (
            <span
              key={metric}
              className="rounded border border-emerald-300/70 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300"
            >
              {metric}
            </span>
          ))}
        </div>
      )}

      {result.reason && <p className="text-[11px] leading-relaxed text-content-muted">{result.reason}</p>}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="button"
          onClick={onApply}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
        >
          <Check className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Apply rewrite</span>
        </button>
        <button
          type="button"
          onClick={onRetry}
          disabled={loading}
          className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface px-2.5 py-1 text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
          <span>Try again</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg px-2 py-1 text-xs font-medium text-content-muted hover:text-content-primary cursor-pointer"
        >
          Dismiss
        </button>
      </div>
    </div>
  )
}
