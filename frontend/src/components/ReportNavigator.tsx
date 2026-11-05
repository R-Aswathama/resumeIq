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
  overview: {
    summary:
      'A quick snapshot of how well your resume matches this job, your 4 core readiness scores, and the top 3 improvements to tackle first.',
    whatItShows: [
      'Your next improvements: Your top 3 highest-impact fixes, ranked 1, 2, and 3 by priority.',
      'Overall match & referral status: Your 0-100 fit score, whether your resume is ready for a referral, and your interview risk level.',
      '4 core metrics: Resume score (writing clarity & structure), ATS alignment (keyword & section readability), Experience match (seniority fit), and Interview readiness.',
      'Visual charts: A 5-signal radar chart and a matched vs. missing skills breakdown.',
    ],
    howToRead: [
      'Start on the left with priorities 1, 2, and 3. Read "Why it matters" and "Where to look" to see which resume section needs work, then click the button on the right to jump straight to that fix.',
      'On the right, check your Overall match ring and the 4 score cards (75+ is strong, 60-74 is average, below 60 needs work before applying).',
      'Click "What this measures" inside the ATS alignment card to see how resume readability and keywords are scored.',
    ],
  },
  'fit-and-gaps': {
    summary:
      'A clear breakdown of the job requirements you already match, the gaps holding your score back, and how you fit this company.',
    whatItShows: [
      'Job requirements and your evidence: Key skills from the job post paired with matching lines from your resume (hidden when no specific skill passages are needed).',
      'Strengths (✓): Skills and qualifications from the job description that your resume already proves.',
      'Skills to review / Missing skills (✕): Important job requirements that are missing or unclear in your resume.',
      'Company fit (when available): How your profile scores across this employer’s core hiring areas.',
    ],
    howToRead: [
      'Use the filter buttons (All, No match found, Supported, Needs clarification) to sort job requirements by status.',
      'Click "Details" on any requirement row to compare the exact quote from the job post with the matching line from your resume.',
      'For items under Skills to review (✕), add a concrete example to your resume if you already have that experience, or use the learning roadmap if you need to build the skill.',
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
      'Your step-by-step action plan with ready-to-use bullet rewrites, exact keywords to add, project ideas, and a free learning roadmap.',
    whatItShows: [
      'Learning roadmap: Free, credible courses to close your skill gaps, plus your Projected match score after completing them.',
      'What to add to your resume: Specific keywords, metrics, or links to add to your Summary, Skills, Experience, or Projects sections.',
      'Bullet rewrites: Weak or unquantified resume bullets rewritten into stronger, impact-driven statements.',
      'Projects that would strengthen your profile: Practical project ideas to prove missing skills.',
    ],
    howToRead: [
      'In Learning roadmap, check the +X% badge to see how much each skill raises your match score, and ~Xh for estimated study time.',
      'In What to add to your resume, look at the section tag (such as Skills or Experience) and add the "+" item only if it is true for your background.',
      'In Bullet rewrites, compare the Original box (crossed out) with the Suggested rewrite box (→). Click "Apply to Resume" to insert that rewrite directly into your resume editor.',
    ],
  },
  'interview-prep': {
    summary:
      'Tailored preparation for this specific role and company, including what the team cares about, priority study topics, and practice questions.',
    whatItShows: [
      'About the company & role: Plain-English summary of what the company builds, its engineering culture, and what this role focuses on day to day.',
      'What to focus on most: The 5 to 8 most important study topics for this job, ranked by priority (High, Medium, Low).',
      'Your practice plan & Company talking points: Ordered prep steps and key facts to mention in recruiter and hiring manager calls.',
      'Interview questions from your resume: Custom Coding, System Design, Behavioral, and Project Deep-Dive questions.',
    ],
    howToRead: [
      'Read "About the company" and "About the role" first to tailor your "Tell me about yourself" intro.',
      'In "What to focus on most", start with cards marked High priority and complete the "▸ Practice" drill on each card.',
      'Click "Interview questions from your resume" at the bottom to expand questions by category. Use the "Based on" note and lightbulb hint under each question to structure your answer.',
    ],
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
                          ? 'text-white/85 hover:bg-white/20 hover:text-white'
                          : isGuideActive
                            ? 'bg-brand-100 text-brand-700 dark:bg-sky-500/20 dark:text-sky-200'
                            : 'text-slate-400 hover:bg-slate-200/80 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-700/80 dark:hover:text-slate-100'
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
            <div className="grid gap-4 lg:grid-cols-2 lg:gap-6">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-700 dark:text-sky-300">
                  <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{displayedItem.label}: What this shows</span>
                </div>
                <p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-800 dark:text-slate-100">
                  {displayedGuide.summary}
                </p>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {displayedGuide.whatItShows.map((point, index) => (
                    <li key={index} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500 dark:bg-sky-400" aria-hidden="true" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="border-t border-slate-200/70 pt-3 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>How to read the format</span>
                </div>
                <ol className="mt-2 space-y-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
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