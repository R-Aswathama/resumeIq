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
    <div className="rounded-xl border border-brand-200 bg-brand-50/70 p-3.5 dark:border-brand-800/60 dark:bg-brand-950/40">
      <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-brand-950 dark:text-brand-200">
        <span>{suggestion.source_section}</span>
        <span aria-hidden="true">→</span>
        <span className="sr-only">to</span>
        <span>{suggestion.target_section}</span>
        <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium capitalize text-brand-700 shadow-sm dark:border dark:border-brand-800/60 dark:bg-slate-900 dark:text-brand-300">{suggestion.action}</span>
      </div>
      <p className="mt-2 text-sm italic text-slate-700 dark:text-slate-300">“{suggestion.source_text}”</p>
      <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{suggestion.recommendation}</p>
      {suggestion.reason && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{suggestion.reason}</p>}
      {tab && (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => onReview(tab)}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-brand-300 bg-white px-3.5 py-2 text-sm font-semibold text-brand-700 shadow-xs transition-[transform,background-color,border-color] duration-150 ease-out hover:bg-brand-100 active:scale-[0.97] dark:border-brand-700/60 dark:bg-slate-900 dark:text-brand-300 dark:hover:bg-brand-950/50"
          >
            Review in {suggestion.target_section}
            <span aria-hidden="true">→</span>
          </button>
        </div>
      )}
    </div>
  )
}
