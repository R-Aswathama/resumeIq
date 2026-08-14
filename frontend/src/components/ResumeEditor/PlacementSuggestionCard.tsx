import type { PlacementSuggestion } from '../../types'
import type { BuiltInEditorTab } from './types'

const SECTION_TO_TAB: Record<string, BuiltInEditorTab> = {
  contact: 'contact',
  summary: 'summary',
  experience: 'experience',
  projects: 'projects',
  education: 'education',
  skills: 'skills',
  achievements: 'achievements',
}

export function targetTab(section: string): BuiltInEditorTab | null {
  return SECTION_TO_TAB[section.trim().toLowerCase()] ?? null
}

export function PlacementSuggestionCard({
  suggestion,
  onReview,
}: {
  suggestion: PlacementSuggestion
  onReview: (section: BuiltInEditorTab) => void
}) {
  const tab = targetTab(suggestion.target_section)
  return (
    <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-indigo-900">
        <span>{suggestion.source_section}</span>
        <span aria-hidden="true">→</span>
        <span className="sr-only">to</span>
        <span>{suggestion.target_section}</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium capitalize text-indigo-700">{suggestion.action}</span>
      </div>
      <p className="mt-2 text-sm italic text-slate-700">“{suggestion.source_text}”</p>
      <p className="mt-2 text-sm text-slate-700">{suggestion.recommendation}</p>
      {suggestion.reason && <p className="mt-1 text-xs text-slate-500">{suggestion.reason}</p>}
      {tab && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => onReview(tab)}
            className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-indigo-300 bg-white px-3 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100"
          >
            Review in {suggestion.target_section}
            <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </div>
  )
}
