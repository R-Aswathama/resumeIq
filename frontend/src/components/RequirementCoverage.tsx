import type { RequirementEvidence } from '../types'

const statuses = [
  ['potential_support', 'Possible support'],
  ['needs_clarification', 'Needs clarification'],
  ['not_found', 'No evidence found'],
] as const

export default function RequirementCoverage({ requirements }: { requirements: RequirementEvidence[] }) {
  return (
    <dl aria-label="Resume evidence by requirement status" className="max-w-md divide-y divide-slate-200 dark:divide-slate-800">
      {statuses.map(([status, label]) => (
        <div key={status} className="flex items-baseline justify-between gap-4 py-2 text-sm">
          <dt className="text-slate-700 dark:text-slate-300">{label}</dt>
          <dd className="font-semibold tabular-nums text-slate-900 dark:text-white">
            {requirements.filter(item => item.match_status === status).length}
          </dd>
        </div>
      ))}
    </dl>
  )
}
