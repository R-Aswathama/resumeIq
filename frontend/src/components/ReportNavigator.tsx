import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { BookOpen, Info, X } from 'lucide-react'

export interface ReportNavItem {
  id: string
  label: string
}

interface SectionGuideMeta {
  summary: string
  whatItShows: string[]
  howToRead: string[]
}

const SECTION_GUIDE: Record<string, SectionGuideMeta> = {
  'showcase-overview': {
    summary: 'The candidate’s scores, summary and demonstrated skills for this role.',
    whatItShows: ['Overall match, ATS alignment and level fit.'],
    howToRead: ['Use the strengths tab to inspect supporting excerpts when available.'],
  },
  'showcase-strengths': {
    summary: 'Skills and supporting evidence for this role.',
    whatItShows: ['Matched skills and available citations from the resume and job description.'],
    howToRead: ['Open a matched requirement to compare the cited passages.'],
  },
  overview: {
    summary:
      'A snapshot of your overall role match, ATS alignment, level fit, and top 3 source-backed improvements.',
    whatItShows: [
      'Critical blockers (when detected): Alerts you if a required skill, clearance, or experience threshold is missing.',
      'Your next improvements: Up to 3 top-priority, source-backed fixes ranked 1, 2, and 3.',
      'Overall match & ATS alignment: Your 0-100 role match score, ATS alignment range, level-fit note, and summary.',
      'Career Vault matches & skills coverage: Missing skills found in your Career Vault (when available) and a matched vs. missing skills breakdown.',
    ],
    howToRead: [
      'Start on the left with priorities 1, 2, and 3. Read "Why it matters" and "Where to look", then click the action button to jump straight to that section.',
      'On the right, check your Overall match ring, level-fit note, and ATS alignment card (75+ is strong, 60-74 is average, below 60 needs work).',
      'Click "How score works" inside the ATS alignment card to see what extracted-text signals are measured and what cannot be inspected.',
    ],
  },
  changes: {
    summary: 'Review the suggested changes for this role before editing your draft.',
    whatItShows: ['Changes tied to required qualifications and supported by source evidence appear first.', 'Open a change for its rationale, source excerpts, and available draft actions.'],
    howToRead: ['Check each suggestion against your experience. You can dismiss it or review it in your draft.'],
  },
  readiness: {
    summary: 'Readiness, level fit and evidence coverage for the target role.',
    whatItShows: ['Overall match & ATS alignment', 'Required qualifications, blockers and available evidence coverage'],
    howToRead: ['Review the underlying job requirements before deciding which gaps to address.'],
  },
  'fit-and-gaps': {
    summary:
      'A clear breakdown of the job requirements matched in your resume and the gaps to review.',
    whatItShows: [
      'Job requirements and your evidence: Key skills from the job post paired with matching lines from your resume (when requirement passages are found).',
      'Strengths (✓): Skills and qualifications from the job description that appear in your resume.',
      'Skills to review / Missing skills (✕): Job requirements not clearly evidenced in your resume, tagged if already present in your Career Vault.',
    ],
    howToRead: [
      'Use the filter buttons (All, No match found, Supported, Needs clarification) to sort job requirements by evidence status.',
      'Click "Details" on any requirement row to compare the exact quote from the job post with the matching line from your resume.',
      'For items under Skills to review (✕), add a concrete example to your resume only if you already have that experience.',
    ],
  },
  quality: {
    summary:
      'Source proof for every AI recommendation so you can verify where each tip came from before changing your resume.',
    whatItShows: [
      'Verification summary bar: Shows how many recommendations are backed by direct quotes and how many unsafe or duplicate items were removed.',
      'Recommendation cards: Every suggested improvement paired with a status badge (Evidence checked or Review before using).',
      'Why this suggestion?: Expandable proof showing exact quotes and line numbers from your resume and the job description.',
    ],
    howToRead: [
      'Cards marked "Evidence checked" are directly supported by text in your resume and the job description.',
      'Cards marked "Review before using" involve a skill or claim that you should double-check against your real experience before adding.',
      'Click "Why this suggestion?" on any card to read the exact source passages from Your resume and the Job description.',
    ],
  },
  'improve-resume': {
    summary:
      'Your action plan with ready-to-use bullet rewrites and exact keywords to add to your resume.',
    whatItShows: [
      'What to add to your resume: Specific keywords, metrics, or links to add to your Summary, Skills, or Experience sections.',
      'Bullet rewrites: Weak or unquantified resume bullets rewritten into stronger, impact-driven statements.',
    ],
    howToRead: [
      'In What to add to your resume, look at the section tag (such as Skills or Experience) and add the "+" item only if it is true for your background.',
      'In Bullet rewrites, compare the Original box (crossed out) with the Suggested rewrite box (→). Click "Apply to Resume" to insert that rewrite directly into your resume editor.',
    ],
  },
}

export default function ReportNavigator({
  items,
  activeId,
  onSelect,
  ownerOverview = false,
}: {
  ownerOverview?: boolean
  items: ReportNavItem[]
  activeId: string
  onSelect: (id: string) => void
}) {
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([])
  const pendingFocusId = useRef<string | null>(null)
  const [hoveredGuideId, setHoveredGuideId] = useState<string | null>(null)
  const [pinnedGuideId, setPinnedGuideId] = useState<string | null>(null)
  const itemIds = items.map((item) => item.id).join('|')

  const displayedGuideId = hoveredGuideId ?? pinnedGuideId
  const displayedItem = displayedGuideId ? items.find((item) => item.id === displayedGuideId) : null
  const displayedGuide = displayedGuideId ? SECTION_GUIDE[ownerOverview && displayedGuideId === 'overview' ? 'changes' : displayedGuideId] : null

  useEffect(() => {
    if (pendingFocusId.current !== activeId) return
    const index = items.findIndex((item) => item.id === activeId)
    buttonRefs.current[index]?.focus()
    pendingFocusId.current = null
  }, [activeId, itemIds])

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % items.length
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + items.length) % items.length
    if (event.key === 'Home') nextIndex = 0
    if (event.key === 'End') nextIndex = items.length - 1
    if (nextIndex === null) return
    event.preventDefault()
    pendingFocusId.current = items[nextIndex].id
    onSelect(items[nextIndex].id)
  }

  return (
    <div className="sticky top-16 z-20 w-full min-w-0">
      <div
        className="w-full min-w-0 overflow-x-auto rounded-2xl border border-slate-200/90 bg-white/95 p-1.5 shadow-xs backdrop-blur-md dark:border-zinc-800 dark:bg-zinc-900/95"
        role="tablist"
        aria-label="Report sections"
      >
        <div className="flex min-w-max items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1">
            <span className="mr-2 hidden shrink-0 pl-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 sm:inline">
              Sections
            </span>
            {items.map((item, index) => {
              const isSelected = activeId === item.id
              return (
                <button
                  key={item.id}
                  ref={(element) => { buttonRefs.current[index] = element }}
                  id={`report-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`report-panel-${item.id}`}
                  tabIndex={isSelected ? 0 : -1}
                  className={`inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-xl px-3.5 py-1.5 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-[0.98] ${
                    isSelected
                      ? 'bg-slate-900 font-semibold text-white shadow-xs dark:bg-white dark:text-zinc-950'
                      : 'font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white'
                  }`}
                  onClick={() => {
                    onSelect(item.id)
                    if (pinnedGuideId) setPinnedGuideId(item.id)
                  }}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                >
                  <span>{item.label}</span>
                </button>
              )
            })}
          </div>

          <button
            type="button"
            aria-expanded={Boolean(displayedGuide)}
            aria-label="How to read this section"
            onMouseEnter={() => setHoveredGuideId(activeId)}
            onMouseLeave={() => setHoveredGuideId(null)}
            onClick={() => setPinnedGuideId((current) => (current ? null : activeId))}
            className={`mr-1 inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
              displayedGuide
                ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                : 'border-slate-200/90 bg-slate-50/80 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-zinc-800 dark:bg-zinc-800/70 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:text-white'
            }`}
          >
            <Info className={`h-3.5 w-3.5 ${displayedGuide ? '' : 'text-slate-500 dark:text-zinc-400'}`} aria-hidden="true" />
            <span>How to read</span>
          </button>
        </div>
      </div>

      {displayedGuide && displayedItem && (
        <div
          role="region"
          aria-label={`About ${displayedItem.label}`}
          onMouseEnter={() => {
            if (hoveredGuideId) setHoveredGuideId(displayedItem.id)
          }}
          onMouseLeave={() => setHoveredGuideId(null)}
          className="mt-2 animate-in fade-in duration-150 rounded-2xl border border-slate-200/90 bg-white/95 p-4 shadow-lg backdrop-blur-md dark:border-zinc-700 dark:bg-zinc-900/95"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{displayedItem.label}: What this shows</span>
                </div>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-800 dark:text-zinc-100">
                  {displayedGuide.summary}
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                  {displayedGuide.whatItShows.map((point, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500 dark:bg-brand-400" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-slate-200/70 pt-3 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0 dark:border-zinc-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>How to read the format</span>
                </div>
                <ol className="mt-2 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                  {displayedGuide.howToRead.map((step, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[10px] font-bold text-emerald-800 dark:bg-emerald-950/80 dark:text-emerald-300">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
            {pinnedGuideId && (
              <button
                type="button"
                onClick={() => {
                  setPinnedGuideId(null)
                  setHoveredGuideId(null)
                }}
                aria-label="Close section guide"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}