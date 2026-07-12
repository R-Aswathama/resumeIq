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
import type { AnalysisResult, RoadmapItem } from '../types'

/** Radar showing the five headline scores as one "shape" — quick to read at a glance. */
export function ScoreRadar({ result }: { result: AnalysisResult }) {
  const data = [
    { axis: 'Match', value: result.overall_match },
    { axis: 'Resume', value: result.resume_score },
    { axis: 'ATS', value: result.ats_score },
    { axis: 'Experience', value: result.experience_match },
    { axis: 'Interview', value: result.interview_probability },
  ]
  return (
    <div className="h-56 w-full">
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="70%">
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis dataKey="axis" tick={{ fill: '#64748b', fontSize: 12 }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar dataKey="value" stroke="#6366f1" fill="#6366f1" fillOpacity={0.35} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}

/** Donut of matched vs missing skills with a big count in the middle. */
export function SkillsCoverage({ matched, missing }: { matched: number; missing: number }) {
  const total = matched + missing
  if (total === 0) {
    return (
      <div className="grid h-56 place-items-center text-sm text-slate-500">
        No skills detected in the job description.
      </div>
    )
  }
  const data = [
    { name: 'Matched', value: matched, color: '#10b981' },
    { name: 'Missing', value: missing, color: '#f43f5e' },
  ]
  return (
    <div className="w-full">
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
          <span className="text-3xl font-bold text-slate-900">
            {matched}/{total}
          </span>
          <span className="text-xs text-slate-500">skills matched</span>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-4 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: '#10b981' }} /> Matched {matched}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full" style={{ background: '#f43f5e' }} /> Missing {missing}
        </span>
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
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="mb-2 flex items-center justify-between text-sm">
        <span className="text-slate-500">
          Now <span className="font-semibold text-slate-800">{current}%</span>
        </span>
        <span className="text-slate-500">
          Potential <span className="font-semibold text-emerald-600">{projected}%</span>
        </span>
      </div>
      <div className="flex h-5 w-full overflow-hidden rounded-full bg-slate-200">
        <div className="h-full bg-brand-500" style={{ width: `${current}%` }} title={`Current ${current}%`} />
        {roadmap.map((r) => (
          <div
            key={r.skill}
            className="h-full border-l border-white bg-emerald-500"
            style={{ width: `${r.match_gain}%` }}
            title={`${r.skill} +${r.match_gain}%`}
          />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        {roadmap.map((r) => (
          <span key={r.skill} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {r.skill} <span className="text-emerald-600">+{r.match_gain}%</span>
          </span>
        ))}
      </div>
    </div>
  )
}

function gaugePoint(cx: number, cy: number, r: number, angleDeg: number) {
  const a = (angleDeg * Math.PI) / 180
  return { x: cx + r * Math.cos(a), y: cy - r * Math.sin(a) }
}

/** Half-circle gauge for a single 0-100 readiness value. */
export function ReadinessGauge({ value, label }: { value: number; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)))
  const tone = v >= 80 ? '#059669' : v >= 60 ? '#d97706' : '#e11d48'
  const w = 220
  const h = 124
  const stroke = 16
  const r = (w - stroke) / 2
  const cx = w / 2
  const cy = h - 6
  const start = gaugePoint(cx, cy, r, 180)
  const end = gaugePoint(cx, cy, r, 0)
  const arc = `M ${start.x} ${start.y} A ${r} ${r} 0 0 1 ${end.x} ${end.y}`
  const len = Math.PI * r
  const offset = len * (1 - v / 100)
  return (
    <div className="w-full">
      <svg viewBox={`0 0 ${w} ${h}`} className="mx-auto w-full max-w-[240px]">
        <path d={arc} fill="none" stroke="#e2e8f0" strokeWidth={stroke} strokeLinecap="round" />
        <path
          d={arc}
          fill="none"
          stroke={tone}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="-mt-10 flex flex-col items-center pb-2">
        <span className="text-3xl font-bold" style={{ color: tone }}>
          {v}%
        </span>
        {label && <span className="text-xs capitalize text-slate-500">{label}</span>}
      </div>
    </div>
  )
}

const DIMENSION_VALUE: Record<string, number> = { excellent: 100, strong: 75, medium: 50, weak: 25 }

/** Radar of company-fit dimensions (Excellent/Strong/Medium/Weak mapped to 100/75/50/25). */
export function CompanyRadar({ dimensions }: { dimensions: { name: string; score: string }[] }) {
  const data = dimensions.map((d) => ({ axis: d.name, value: DIMENSION_VALUE[d.score.toLowerCase()] ?? 50 }))
  if (data.length < 3) return null
  return (
    <div className="mx-auto mb-4 h-56 w-full max-w-md">
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="70%">
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis dataKey="axis" tick={{ fill: '#64748b', fontSize: 11 }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar dataKey="value" stroke="#059669" fill="#10b981" fillOpacity={0.35} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}
