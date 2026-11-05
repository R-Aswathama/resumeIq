import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { BookOpen, Info, X } from 'lucide-react'

export interface ReportNavItem {
  id: string
  label: string
}

interface SectionGuideMeta {
  summary: string
  howToRead: string
}

const SECTION_GUIDE: Record<string, SectionGuideMeta> = {
  overview: {
    summary: 'Your overall match score, 4 key readiness scores, and the top 3 fixes to do first.',
    howToRead:
      'Start on the left with numbered priorities (1, 2, 3) ordered by impact. On the right, check your Overall Match ring, the 4 score bars, and the radar chart to see where your profile is strong or thin.',
  },
  'fit-and-gaps': {
    summary: 'Skills you already match and the missing job requirements holding your score back.',
    howToRead:
      'Use the filter pills (No match, Supported, Needs clarification) and click any requirement row to compare the job quote with your resume text. Below that, green pills show matched skills and red pills show gaps.',
  },
  quality: {
    summary: 'Proof from your resume and the job post for every AI tip, so nothing is made up.',
    howToRead:
      'Check the badge on each card (Evidence checked vs. Review before using). Click "Why this suggestion?" to read the exact lines from your resume, then use Accept, I changed it, or Reject to record your decision.',
  },
  'improve-resume': {
    summary: 'Ready-to-use bullet rewrites, missing keywords to add, and a learning plan to raise your score.',
    howToRead:
      'In Bullet Rewrites, compare the red Original box with the green Suggested Rewrite box and click "Apply to Resume" if it reflects your real work. In the Roadmap, check the +points badge and ~hours estimate for each skill.',
  },
  'interview-prep': {
    summary: 'Company and role research, high-priority study topics, and tailored interview questions.',
    howToRead:
      'Read the company and role overview first, then focus on topics marked High priority. Follow the numbered practice plan, and click the question categories at the bottom to expand questions based on your resume.',
  },
}

export default function ReportNavigator({
  items,
  activeId,
  onSelect,
}: {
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
  const displayedGuide = displayedGuideId ? SECTION_GUIDE[displayedGuideId] : null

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
        className="w-full min-w-0 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white/90 p-1.5 shadow-sm backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90"
        role="tablist"
        aria-label="Report sections"
      >
        <div className="flex min-w-max items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-1">
            <span className="mr-2 hidden shrink-0 pl-2 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 sm:inline">
              Sections
            </span>
            {items.map((item, index) => {
              const isSelected = activeId === item.id
              const isGuideActive = displayedGuideId === item.id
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
                  className="journey-tab group/tab"
                  onClick={() => {
                    onSelect(item.id)
                    if (pinnedGuideId) setPinnedGuideId(item.id)
                  }}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                >
                  <span>{item.label}</span>
                  {SECTION_GUIDE[item.id] && (
                    <span
                      aria-hidden="true"
                      onMouseEnter={() => setHoveredGuideId(item.id)}
                      onMouseLeave={() => setHoveredGuideId((current) => (current === item.id ? null : current))}
                      onClick={(event) => {
                        event.stopPropagation()
                        setPinnedGuideId((current) => (current === item.id ? null : item.id))
                      }}
                      className={`ml-1 inline-flex h-4 w-4 items-center justify-center rounded-full transition-colors ${
                        isSelected
                          ? 'text-white/80 hover:bg-white/20 hover:text-white dark:text-slate-950/75 dark:hover:bg-slate-950/15 dark:hover:text-slate-950'
                          : isGuideActive
                            ? 'bg-brand-100 text-brand-700 dark:bg-brand-900/60 dark:text-brand-300'
                            : 'text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-700/80 dark:hover:text-slate-200'
                      }`}
                    >
                      <Info className="h-3.5 w-3.5" />
                    </span>
                  )}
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
            className={`mr-1 hidden shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors md:inline-flex ${
              displayedGuide
                ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-700 dark:bg-brand-950/60 dark:text-brand-300'
                : 'border-slate-200/80 bg-slate-50/80 text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200'
            }`}
          >
            <Info className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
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
          className="mt-2 animate-in fade-in duration-150 rounded-2xl border border-brand-200/80 bg-white/95 p-4 shadow-lg backdrop-blur-md dark:border-brand-800/70 dark:bg-slate-900/95"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="grid gap-2 sm:grid-cols-2 sm:gap-6">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-brand-400">
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{displayedItem.label}: What this shows</span>
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                  {displayedGuide.summary}
                </p>
              </div>
              <div className="border-t border-slate-200/70 pt-2 sm:border-t-0 sm:border-l sm:pl-6 sm:pt-0 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>How to read the format</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {displayedGuide.howToRead}
                </p>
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
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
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