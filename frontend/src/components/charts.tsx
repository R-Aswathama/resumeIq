import {
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts'
import type { AnalysisResult, RequirementEvidence, RoadmapItem } from '../types'

function rounded(value: number): number {
  return Math.round(Math.max(0, Math.min(100, value)))
}

/** Radar showing the five headline scores as one "shape" — quick to read at a glance. */
export function ScoreRadar({ result }: { result: AnalysisResult }) {
  const data = [
    { axis: 'Match', value: result.overall_match },
    { axis: 'Resume', value: result.resume_score },
    { axis: 'ATS align.', value: result.ats_score },
    { axis: 'Experience', value: result.experience_match },
    { axis: 'Readiness', value: result.interview_probability },
  ]
  const summary = `Readiness profile: overall match ${rounded(result.overall_match)} out of 100; resume score ${rounded(result.resume_score)}; ATS alignment ${rounded(result.ats_score)}; experience match ${rounded(result.experience_match)}; interview readiness ${rounded(result.interview_probability)}.`
  return (
    <div className="h-56 w-full" role="img" aria-label={summary}>
      <div className="h-full w-full" aria-hidden="true">
        <ResponsiveContainer>
          <RadarChart data={data} outerRadius="70%">
            <PolarGrid stroke="#94a3b8" strokeOpacity={0.25} />
            <PolarAngleAxis dataKey="axis" tick={{ fill: '#94a3b8', fontSize: 12 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar dataKey="value" stroke="#007ba7" fill="#007ba7" fillOpacity={0.35} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}

export function RequirementCoverage({ requirements }: { requirements: RequirementEvidence[] }) {
  const total = requirements.length
  if (!total) return null
  const supported = requirements.filter((item) => item.match_status === 'potential_support').length
  const unclear = requirements.filter((item) => item.match_status === 'needs_clarification').length
  const notFound = requirements.filter((item) => item.match_status === 'not_found').length
  const data = [
    { name: 'Possible support', value: supported, color: '#007ba7' },
    { name: 'Needs clarification', value: unclear, color: '#b45309' },
    { name: 'No evidence found', value: notFound, color: '#64748b' },
  ]
  return (
    <div className="w-full" role="img" aria-label={`Possible resume support for ${supported} of ${total} reviewed requirements. Needs clarification (${unclear}). No evidence found (${notFound}).`}>
      <div aria-hidden="true">
        <div className="relative h-48 w-full">
          <ResponsiveContainer>
            <PieChart>
              <Pie
                data={data}
                dataKey="value"
                innerRadius="64%"
                outerRadius="86%"
                startAngle={90}
                endAngle={-270}
                paddingAngle={2}
                stroke="none"
              >
                {data.map((d) => (
                  <Cell key={d.name} fill={d.color} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-3xl font-bold text-slate-900 dark:text-white">
              {supported}/{total}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">with possible support</span>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
          {data.map((item) => (
            <span key={item.name} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full" style={{ background: item.color }} /> {item.name} {item.value}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

/** Visual "climb": current match, then each roadmap skill's contribution up to the potential. */
export function MatchClimb({
  current,
  roadmap,
  projected,
}: {
  current: number
  roadmap: RoadmapItem[]
  projected: number
}) {
  const contributions = roadmap.length > 0
    ? roadmap.map((item) => `${item.skill} adds ${item.match_gain} points`).join('; ')
    : 'no roadmap contributions'
  return (
    <div
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4"
      role="img"
      aria-label={`Projected match: ${rounded(current)} now, ${rounded(projected)} after the roadmap; ${contributions}.`}
    >
      <div aria-hidden="true">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="text-slate-500 dark:text-slate-400">
            Now <span className="font-semibold text-slate-800 dark:text-slate-200">{current}%</span>
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Potential <span className="font-semibold text-emerald-600 dark:text-emerald-400">{projected}%</span>
          </span>
        </div>
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
          <div
            className="h-full bg-brand-500 transition-[width] duration-500 ease-out motion-reduce:transition-none"
            style={{ width: `${current}%` }}
            title={`Current ${current}%`}
          />
          {roadmap.map((r) => (
            <div
              key={r.skill}
              className="h-full border-l border-white dark:border-slate-800 bg-emerald-500 transition-[width] duration-500 ease-out motion-reduce:transition-none"
              style={{ width: `${r.match_gain}%` }}
              title={`${r.skill} +${r.match_gain}%`}
            />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          {roadmap.map((r) => (
            <span key={r.skill} className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {r.skill} <span className="text-emerald-600 dark:text-emerald-400">+{r.match_gain}%</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}

const DIMENSION_VALUE: Record<string, number> = { excellent: 100, strong: 75, medium: 50, weak: 25 }

/** Radar of company-fit dimensions (Excellent/Strong/Medium/Weak mapped to 100/75/50/25). */
export function CompanyRadar({ dimensions }: { dimensions: { name: string; score: string }[] }) {
  const data = dimensions.map((d) => ({ axis: d.name, value: DIMENSION_VALUE[d.score.toLowerCase()] ?? 50 }))
  if (data.length < 3) return null
  const summary = `Company fit dimensions: ${dimensions.map((dimension) => `${dimension.name} ${dimension.score}`).join('; ')}.`
  return (
    <div className="mx-auto mb-4 h-56 w-full max-w-md" role="img" aria-label={summary}>
      <div className="h-full w-full" aria-hidden="true">
        <ResponsiveContainer>
          <RadarChart data={data} outerRadius="70%">
            <PolarGrid stroke="#94a3b8" strokeOpacity={0.25} />
            <PolarAngleAxis dataKey="axis" tick={{ fill: '#94a3b8', fontSize: 11 }} />
            <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
            <Radar dataKey="value" stroke="#059669" fill="#10b981" fillOpacity={0.35} />
          </RadarChart>
        </ResponsiveContainer>
      </div>
    </div>
  )
}
