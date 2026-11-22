export const STARTER_WORKSPACE_TAGS = ['applied', 'priority', 'interview', 'backend', 'referral'] as const
export const MAX_WORKSPACE_TAGS = 12
export const MAX_WORKSPACE_TAG_LENGTH = 24

const TAG_TONES = [
  'bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
  'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
  'bg-blue-500/10 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300',
  'bg-amber-500/10 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
  'bg-slate-500/10 text-slate-700 dark:bg-zinc-400/15 dark:text-zinc-300',
]

export function normalizeTagInput(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .slice(0, MAX_WORKSPACE_TAG_LENGTH)
    .replace(/^-+|-+$/g, '')
}

export function getTagTone(tag: string): string {
  let hash = 0
  const key = tag.trim().toLowerCase()
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0
  }
  return TAG_TONES[hash % TAG_TONES.length]
}

export function getScoreStyles(score: number | null | undefined) {
  if (score === null || score === undefined) {
    return {
      label: 'Ready',
      textClass: 'text-slate-600 dark:text-zinc-300',
      barClass: 'bg-slate-400 dark:bg-zinc-500',
      badgeClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
    }
  }
  if (score >= 75) {
    return {
      label: 'Strong fit',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      barClass: 'bg-emerald-600 dark:bg-emerald-400',
      badgeClass:
        'bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30',
    }
  }
  if (score >= 60) {
    return {
      label: 'Fair fit',
      textClass: 'text-amber-700 dark:text-amber-400',
      barClass: 'bg-amber-500 dark:bg-amber-400',
      badgeClass:
        'bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/30',
    }
  }
  return {
    label: 'Low fit',
    textClass: 'text-rose-700 dark:text-rose-400',
    barClass: 'bg-rose-600 dark:bg-rose-400',
    badgeClass:
      'bg-rose-500/10 text-rose-700 border-rose-500/25 dark:bg-rose-400/15 dark:text-rose-300 dark:border-rose-400/30',
  }
}

export function HighlightText({ text, query }: { text: string; query: string }) {
  const clean = query.replace(/^#+/, '').trim()
  if (!clean) return <>{text}</>
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'))
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === clean.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded bg-brand-500/15 px-0.5 font-semibold text-brand-700 dark:bg-brand-400/20 dark:text-brand-300"
          >
            {part}
          </mark>
        ) : (
          <span key={idx}>{part}</span>
        ),
      )}
    </>
  )
}
