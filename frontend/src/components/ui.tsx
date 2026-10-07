import { useId, useState } from 'react'
import type { ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'

type Tone = 'emerald' | 'amber' | 'rose' | 'brand' | 'slate'

const TONE_TEXT: Record<Tone, string> = {
  emerald: 'text-emerald-600',
  amber: 'text-amber-600',
  rose: 'text-rose-600',
  brand: 'text-brand-600',
  slate: 'text-slate-600',
}

const RING_STROKE: Record<Tone, string> = {
  emerald: 'stroke-emerald-500',
  amber: 'stroke-amber-500',
  rose: 'stroke-rose-500',
  brand: 'stroke-brand-500',
  slate: 'stroke-slate-400',
}

const PILL: Record<Tone, string> = {
  emerald: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  amber: 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  rose: 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
  brand: 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 border-brand-200 dark:border-brand-800',
  slate: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700',
}

export function scoreTone(value: number): Tone {
  if (value >= 80) return 'emerald'
  if (value >= 60) return 'amber'
  return 'rose'
}

export function dimensionTone(score: string): Tone {
  switch (score.toLowerCase()) {
    case 'excellent':
      return 'emerald'
    case 'strong':
      return 'brand'
    case 'medium':
      return 'amber'
    default:
      return 'rose'
  }
}

export function ScoreRing({ value, size = 132, label = 'Score' }: { value: number; size?: number; label?: string }) {
  const tone = scoreTone(value)
  const stroke = 10
  const r = (size - stroke) / 2
  const circumference = 2 * Math.PI * r
  const pct = Math.min(100, Math.max(0, value))
  const offset = circumference - (pct / 100) * circumference
  return (
    <div
      className="relative inline-grid place-items-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${Math.round(pct)} out of 100`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-slate-200 dark:text-slate-700" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          className={RING_STROKE[tone]}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute flex flex-col items-center" aria-hidden="true">
        <span className={`text-3xl font-bold ${TONE_TEXT[tone]}`}>{Math.round(pct)}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span>
      </div>
    </div>
  )
}

export function Stat({ label, value, tone: requestedTone }: { label: string; value: number; tone?: Tone }) {
  const tone = requestedTone ?? scoreTone(value)
  return (
    <div className="card p-4">
      <div className="journey-metric-label">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${TONE_TEXT[tone]}`}>{Math.round(value)}%</div>
      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div className={`h-full rounded-full ${tone === 'emerald' ? 'bg-emerald-500' : tone === 'amber' ? 'bg-amber-500' : 'bg-rose-500'}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
      </div>
    </div>
  )
}

export function Pill({ children, tone = 'slate' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center rounded-full border px-3 py-1 text-sm ${PILL[tone]}`}>{children}</span>
}

export function Section({
  title,
  subtitle,
  children,
  right,
  collapsible = false,
  defaultOpen = true,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  right?: ReactNode
  collapsible?: boolean
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  const contentId = useId()
  const heading = (
    <div className="min-w-0">
      <h2 className="journey-heading">
        {collapsible ? (
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            aria-expanded={open}
            aria-controls={contentId}
            aria-describedby={subtitle ? `${contentId}-description` : undefined}
            className="journey-disclosure -ml-2"
          >
            <ChevronRight className={`h-4 w-4 shrink-0 text-slate-600 dark:text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-90' : ''}`} aria-hidden="true" />
            <span>{title}</span>
          </button>
        ) : title}
      </h2>
      {subtitle && <p id={`${contentId}-description`} className="journey-copy mt-1">{subtitle}</p>}
    </div>
  )
  return (
    <section className="card journey-panel">
      <div className="mb-4 flex items-start justify-between gap-4">
        {heading}
        {right}
      </div>
      <div id={contentId}>{(!collapsible || open) && children}</div>
    </section>
  )
}
