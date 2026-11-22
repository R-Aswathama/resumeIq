import { useMemo, useState } from 'react'
import type { ManualResumeSummary, ReportSummary } from '../../types'

export interface CompanyTone {
  dot: string
  badge: string
  avatar: string
}

const COMPANY_PALETTE: CompanyTone[] = [
  {
    dot: 'bg-sky-600 dark:bg-sky-400',
    badge: 'bg-sky-500/10 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300',
    avatar: 'bg-sky-500/10 text-sky-700 border-sky-500/20 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/25',
  },
  {
    dot: 'bg-blue-600 dark:bg-blue-400',
    badge: 'bg-blue-500/10 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300',
    avatar: 'bg-blue-500/10 text-blue-700 border-blue-500/20 dark:bg-blue-400/15 dark:text-blue-300 dark:border-blue-400/25',
  },
  {
    dot: 'bg-amber-600 dark:bg-amber-400',
    badge: 'bg-amber-500/10 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300',
    avatar: 'bg-amber-500/10 text-amber-700 border-amber-500/20 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/25',
  },
  {
    dot: 'bg-emerald-600 dark:bg-emerald-400',
    badge: 'bg-emerald-500/10 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
    avatar: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/20 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/25',
  },
  {
    dot: 'bg-teal-600 dark:bg-teal-400',
    badge: 'bg-teal-500/10 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300',
    avatar: 'bg-teal-500/10 text-teal-700 border-teal-500/20 dark:bg-teal-400/15 dark:text-teal-300 dark:border-teal-400/25',
  },
  {
    dot: 'bg-indigo-600 dark:bg-indigo-400',
    badge: 'bg-indigo-500/10 text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-300',
    avatar: 'bg-indigo-500/10 text-indigo-700 border-indigo-500/20 dark:bg-indigo-400/15 dark:text-indigo-300 dark:border-indigo-400/25',
  },
]

export function getCompanyTone(company: string): CompanyTone {
  let hash = 0
  const normalized = company.trim().toLowerCase()
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0
  }
  return COMPANY_PALETTE[hash % COMPANY_PALETTE.length]
}

export function detectResumeCompany(
  resume: ManualResumeSummary,
  knownCompanies: string[],
): string | null {
  const title = (resume.display_name || '').toLowerCase()
  if (!title || knownCompanies.length === 0) return null
  const ordered = [...knownCompanies].sort((a, b) => b.length - a.length)
  for (const company of ordered) {
    if (title.includes(company.toLowerCase())) {
      return company
    }
  }
  return null
}

export function getScoreStyles(score: number | null | undefined) {
  if (score === null || score === undefined) {
    return {
      label: 'Scored',
      strokeClass: 'stroke-slate-400 dark:stroke-zinc-500',
      textClass: 'text-slate-600 dark:text-zinc-300',
      barClass: 'bg-slate-400 dark:bg-zinc-500',
      pillClass: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
    }
  }
  if (score >= 75) {
    return {
      label: 'Strong fit',
      strokeClass: 'stroke-emerald-600 dark:stroke-emerald-400',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      barClass: 'bg-emerald-600 dark:bg-emerald-400',
      pillClass: 'bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30',
    }
  }
  if (score >= 60) {
    return {
      label: 'Fair fit',
      strokeClass: 'stroke-amber-600 dark:stroke-amber-400',
      textClass: 'text-amber-700 dark:text-amber-400',
      barClass: 'bg-amber-500 dark:bg-amber-400',
      pillClass: 'bg-amber-500/10 text-amber-700 border-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/30',
    }
  }
  return {
    label: 'Low fit',
    strokeClass: 'stroke-rose-600 dark:stroke-rose-400',
    textClass: 'text-rose-700 dark:text-rose-400',
    barClass: 'bg-rose-600 dark:bg-rose-400',
    pillClass: 'bg-rose-500/10 text-rose-700 border-rose-500/25 dark:bg-rose-400/15 dark:text-rose-300 dark:border-rose-400/30',
  }
}

export function HighlightText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim()
  if (!trimmed) return <>{text}</>
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'))
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === trimmed.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded px-0.5 font-semibold bg-brand-500/15 text-brand-700 dark:bg-brand-400/20 dark:text-brand-300"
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

export function CompanyBadge({ company }: { company: string | null }) {
  if (!company) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-zinc-800 dark:text-zinc-400">
        General
      </span>
    )
  }
  const tone = getCompanyTone(company)
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium ${tone.badge}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`} />
      <span className="truncate max-w-[140px]">{company}</span>
    </span>
  )
}

export function ScoreRing({ score }: { score: number | null | undefined }) {
  const numeric = typeof score === 'number' ? Math.max(0, Math.min(100, Math.round(score))) : null
  const styles = getScoreStyles(numeric)
  const circumference = 75.4
  const offset = numeric !== null ? (circumference * (1 - numeric / 100)).toFixed(1) : circumference.toFixed(1)

  return (
    <div className="relative grid h-8 w-8 shrink-0 place-items-center" aria-label={numeric !== null ? `${numeric}% match` : 'Not scored'}>
      <svg className="h-8 w-8 -rotate-90" viewBox="0 0 30 30" aria-hidden="true">
        <circle
          cx="15"
          cy="15"
          r="12"
          fill="none"
          className="stroke-slate-200 dark:stroke-zinc-700"
          strokeWidth="2.5"
        />
        {numeric !== null && (
          <circle
            cx="15"
            cy="15"
            r="12"
            fill="none"
            className={styles.strokeClass}
            strokeWidth="2.5"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
          />
        )}
      </svg>
      <span className={`absolute font-mono text-[10px] font-bold tabular-nums ${styles.textClass}`}>
        {numeric !== null ? numeric : '--'}
      </span>
    </div>
  )
}

interface SparkPoint {
  id: string
  role: string
  company: string
  match: number
  x: number
  y: number
}

export function MatchTrendSparkline({
  reports,
  activeCompany,
}: {
  reports: ReportSummary[]
  activeCompany: string | null
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null)

  const scoredReports = useMemo(() => {
    const filtered = activeCompany
      ? reports.filter((r) => r.target_company?.trim().toLowerCase() === activeCompany.toLowerCase())
      : reports
    return filtered
      .filter((r): r is ReportSummary & { overall_match: number } => typeof r.overall_match === 'number')
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime())
      .slice(-16)
  }, [reports, activeCompany])

  const stats = useMemo(() => {
    if (scoredReports.length === 0) {
      return { peak: null as number | null, avg: null as number | null, strongCount: 0 }
    }
    const scores = scoredReports.map((r) => r.overall_match)
    return {
      peak: Math.max(...scores),
      avg: Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length),
      strongCount: scores.filter((s) => s >= 75).length,
    }
  }, [scoredReports])

  const geometry = useMemo(() => {
    const W = 340
    const H = 54
    const padX = 8
    const padY = 6
    const plotW = W - padX * 2
    const plotH = H - padY * 2

    const pts: SparkPoint[] = scoredReports.map((r, i) => ({
      id: r.id,
      role: r.target_role || r.target_company || 'Readiness report',
      company: r.target_company || 'Role',
      match: Math.max(0, Math.min(100, Math.round(r.overall_match))),
      x: scoredReports.length === 1 ? W / 2 : padX + (i / (scoredReports.length - 1)) * plotW,
      y: padY + (1 - Math.max(0, Math.min(100, r.overall_match)) / 100) * plotH,
    }))

    let line = ''
    if (pts.length === 1) {
      line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
    } else if (pts.length > 1) {
      line = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`
      for (let i = 0; i < pts.length - 1; i += 1) {
        const p0 = pts[Math.max(0, i - 1)]
        const p1 = pts[i]
        const p2 = pts[i + 1]
        const p3 = pts[Math.min(pts.length - 1, i + 2)]
        const c1x = p1.x + (p2.x - p0.x) / 6
        const c1y = Math.max(padY, Math.min(padY + plotH, p1.y + (p2.y - p0.y) / 6))
        const c2x = p2.x - (p3.x - p1.x) / 6
        const c2y = Math.max(padY, Math.min(padY + plotH, p2.y - (p3.y - p1.y) / 6))
        line += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
      }
    }

    const area =
      pts.length > 1
        ? `${line} L ${pts[pts.length - 1].x.toFixed(1)} ${H} L ${pts[0].x.toFixed(1)} ${H} Z`
        : ''
    const targetY = (padY + 0.25 * plotH).toFixed(1)

    return { W, H, padX, pts, line, area, targetY }
  }, [scoredReports])

  const activePoint = hoveredIdx !== null ? geometry.pts[hoveredIdx] : null

  return (
    <div className="relative flex flex-col justify-between gap-2 rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/90">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 truncate">
            {activeCompany ? `${activeCompany} match trend` : 'Job match trend'}
          </div>
          {stats.peak !== null ? (
            <div className="mt-1 flex items-baseline gap-2 flex-wrap">
              <span className="text-[22px] font-semibold tracking-tight tabular-nums leading-none text-slate-900 dark:text-white">
                {stats.peak}%
              </span>
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">peak</span>
              <span className="text-slate-300 dark:text-zinc-700" aria-hidden="true">·</span>
              <span className="font-mono text-xs text-slate-500 dark:text-zinc-400">
                {stats.avg}% avg ({scoredReports.length})
              </span>
            </div>
          ) : (
            <div className="mt-1.5 text-sm font-semibold text-slate-700 dark:text-zinc-300">
              No reports yet
            </div>
          )}
        </div>

        {stats.peak !== null && (
          <span className="shrink-0 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300">
            {stats.strongCount} strong
          </span>
        )}
      </div>

      {activePoint && (
        <div className="pointer-events-none absolute right-3 top-2 z-20 max-w-[230px] truncate rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white shadow-md dark:bg-zinc-100 dark:text-zinc-950">
          {activePoint.company} · {activePoint.role} · {activePoint.match}%
        </div>
      )}

      {geometry.pts.length > 0 ? (
        <svg
          viewBox={`0 0 ${geometry.W} ${geometry.H}`}
          className="h-[54px] w-full overflow-visible select-none"
          aria-label="Job match score trend"
        >
          <defs>
            <linearGradient id="dashboardSparkGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.22" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          <line
            x1={geometry.padX}
            y1={geometry.targetY}
            x2={geometry.W - geometry.padX}
            y2={geometry.targetY}
            className="stroke-emerald-500/30"
            strokeDasharray="3 3"
            strokeWidth="1"
          />
          {geometry.area && (
            <path d={geometry.area} fill="url(#dashboardSparkGrad)" className="text-sky-500 dark:text-sky-400" />
          )}
          {geometry.line && (
            <path
              d={geometry.line}
              fill="none"
              className="stroke-sky-600 dark:stroke-sky-400"
              strokeWidth="2"
              strokeLinecap="round"
            />
          )}
          {geometry.pts.map((pt, idx) => {
            const dotStyle = getScoreStyles(pt.match)
            return (
              <g
                key={pt.id}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <circle cx={pt.x} cy={pt.y} r="10" fill="transparent" />
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoveredIdx === idx ? '4.5' : '3.4'}
                  className={`fill-white dark:fill-zinc-900 ${dotStyle.strokeClass}`}
                  strokeWidth="2"
                />
              </g>
            )
          })}
        </svg>
      ) : (
        <p className="text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
          Analyze a job description to track match scores across target companies.
        </p>
      )}
    </div>
  )
}
