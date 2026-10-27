import { useEffect, useRef, useState } from 'react'
import { Info, X } from 'lucide-react'
import { Link } from 'react-router-dom'

export interface AtsScoreBand {
  min: number
  max: number
  label: string
  /** Short headline for the student's current range */
  meaning: string
  /** What usually drives a score in this band */
  description: string
  /** Practical next move, not generic advice */
  nextStep: string
  activeClass: string
}

/** TryResumeIQ interpretation bands for its own extracted-text alignment estimate. */
const ATS_SCORE_BANDS: AtsScoreBand[] = [
  {
    min: 0,
    max: 39,
    label: 'Needs major work',
    meaning: 'Several extracted-text or role-alignment issues need attention.',
    description:
      'Common causes include missing contact details, non-standard section names, too little role evidence, or weak overlap with the job description.',
    nextStep:
      'Fix missing basics first — standard headings, contact details, and clear role evidence — before chasing keywords.',
    activeClass: 'border-rose-300 bg-rose-50 text-rose-800',
  },
  {
    min: 40,
    max: 59,
    label: 'Below average',
    meaning: 'Readable, but weakly aligned with this role.',
    description:
      'Often missing tools or skills named in the job description, plus bullets that stay generic instead of specific.',
    nextStep:
      'Add the job’s real skill names only if you can honestly claim them, then rewrite a few bullets with numbers or outcomes.',
    activeClass: 'border-orange-300 bg-orange-50 text-orange-800',
  },
  {
    min: 60,
    max: 74,
    label: 'Average',
    meaning: 'A reasonable foundation with clear room to improve.',
    description:
      'The remaining gaps often involve job-specific terms or bullets that still lack concrete evidence.',
    nextStep:
      'Prioritize the missing skills and thin bullets called out in this report — those usually move the score fastest.',
    activeClass: 'border-amber-300 bg-amber-50 text-amber-800',
  },
  {
    min: 75,
    max: 89,
    label: 'Good',
    meaning: 'Strong alignment across the signals TryResumeIQ can measure.',
    description:
      'Solid alignment with the job: readable structure, relevant skills, and content that is mostly specific.',
    nextStep:
      'Do a light pass: tighten weak bullets, mirror a few exact JD terms you truly have, and re-check after edits.',
    activeClass: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  },
  {
    min: 90,
    max: 100,
    label: 'Excellent',
    meaning: 'Excellent alignment across the measured text signals.',
    description:
      'High keyword relevance to this job, clear sections, and consistently specific (often quantified) content.',
    nextStep:
      'Stop chasing a perfect 100. Focus on interview stories and fit — a high score only clears the first gate.',
    activeClass: 'border-teal-300 bg-teal-50 text-teal-800',
  },
]

function clampedScore(score: number): number {
  return Math.round(Math.max(0, Math.min(100, score)))
}

export function atsScoreBand(score: number): AtsScoreBand {
  const normalized = clampedScore(score)
  return ATS_SCORE_BANDS.find((band) => normalized >= band.min && normalized <= band.max)
    ?? ATS_SCORE_BANDS[0]
}

export function AtsScoreBadge({ score }: { score: number }) {
  const band = atsScoreBand(score)
  return (
    <span className={`inline-flex rounded-md border px-2 py-1 text-xs font-semibold ${band.activeClass}`}>
      {band.label}
    </span>
  )
}

export default function AtsScoreGuide({
  score,
  potentialScore,
  vaultScoreDelta,
  onOpenVaultRemediations,
}: {
  score: number
  potentialScore?: number | null
  vaultScoreDelta?: number | null
  onOpenVaultRemediations?: () => void
}) {
  const normalized = clampedScore(score)
  const normalizedPotential = typeof potentialScore === 'number' ? clampedScore(potentialScore) : null
  const hasVaultPotential = normalizedPotential !== null && normalizedPotential > normalized
  const delta = vaultScoreDelta ?? (hasVaultPotential ? normalizedPotential - normalized : 0)
  const current = atsScoreBand(normalized)
  const [open, setOpen] = useState(false)
  const rangeListRef = useRef<HTMLDivElement>(null)
  const activeBandRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const list = rangeListRef.current
    const active = activeBandRef.current
    if (!list || !active || list.scrollWidth <= list.clientWidth) return
    list.scrollLeft = Math.max(0, active.offsetLeft - (list.clientWidth - active.offsetWidth) / 2)
  }, [current.label, open])

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeGuide()
        return
      }
      if (event.key !== 'Tab' || !dialogRef.current) return
      const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
      ))
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    closeButtonRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  function closeGuide() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <>
      <div className="card relative flex min-w-0 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="journey-metric-label pr-8 sm:pr-0">ATS alignment</div>
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setOpen(true)}
            className="journey-btn-quiet absolute right-1 top-1 h-11 w-11 shrink-0 whitespace-nowrap px-2 text-xs no-underline sm:static sm:h-auto sm:w-auto sm:gap-1"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-label="How this score works"
            title="How this score works"
          >
            <Info className="h-3.5 w-3.5" aria-hidden="true" /> <span className="hidden sm:inline">How score works</span>
          </button>
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <span className="text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{normalized}%</span>
          <AtsScoreBadge score={normalized} />
          {hasVaultPotential && (
            onOpenVaultRemediations ? (
              <button
                type="button"
                onClick={onOpenVaultRemediations}
                className="inline-flex items-center gap-1 rounded-md border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 px-2 py-0.5 text-xs font-semibold text-brand-700 dark:text-brand-300 hover:bg-brand-100 dark:hover:bg-brand-900/60 transition-all cursor-pointer"
                title="Projected score when matching accomplishments from Career Vault are added. Click to review matches."
              >
                <span aria-hidden="true">⚡</span> Potential: {normalizedPotential}% (+{delta} with Vault)
              </button>
            ) : (
              <span
                className="inline-flex items-center gap-1 rounded-md border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 px-2 py-0.5 text-xs font-semibold text-brand-700 dark:text-brand-300"
                title="Projected score when matching accomplishments from Career Vault are added"
              >
                <span aria-hidden="true">⚡</span> Potential: {normalizedPotential}% (+{delta} with Vault)
              </span>
            )
          )}
        </div>
        <div className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
          <div
            className={`h-full ${normalized >= 75 ? 'bg-emerald-500' : normalized >= 60 ? 'bg-amber-500' : 'bg-rose-500'}`}
            style={{ width: `${normalized}%` }}
          />
          {hasVaultPotential && (
            <div
              className="h-full bg-brand-500 dark:bg-brand-400 opacity-80"
              style={{ width: `${normalizedPotential - normalized}%` }}
              title={`+${delta} potential points with Career Vault`}
            />
          )}
        </div>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end bg-slate-950/40 sm:items-center sm:justify-center sm:p-4"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeGuide()
          }}
        >
          <section
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="ats-guide-title"
            className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl sm:max-w-2xl sm:rounded-2xl"
          >
            <header className="flex items-start justify-between gap-4 border-b border-slate-200 dark:border-slate-800 px-5 py-4 sm:px-6">
              <div>
                <h2 id="ats-guide-title" className="journey-heading">How ATS alignment works</h2>
                <p className="journey-copy mt-1">Understand your range, what TryResumeIQ measures, and what to do next.</p>
              </div>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={closeGuide}
                aria-label="Close ATS score guide"
                className="journey-btn-quiet h-11 w-11 shrink-0 px-2 no-underline"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </header>

            <div className="min-h-0 overflow-y-auto px-5 py-5 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <p className="max-w-xl text-sm leading-6 text-slate-600 dark:text-slate-400">
                  <span className="font-medium text-slate-800 dark:text-slate-200">{current.meaning}</span>{' '}
                  {current.description}
                </p>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">{normalized}/100</span>
                  <AtsScoreBadge score={normalized} />
                </div>
              </div>

              <div
                ref={rangeListRef}
                className="mt-5 flex w-full min-w-0 max-w-full gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0"
                role="list"
                aria-label="ATS alignment score ranges"
              >
                {ATS_SCORE_BANDS.map((band) => {
                  const active = band.label === current.label
                  return (
                    <div
                      key={band.label}
                      ref={active ? activeBandRef : undefined}
                      role="listitem"
                      aria-current={active ? 'true' : undefined}
                      className={`min-w-32 shrink-0 border px-3 py-2 sm:min-w-0 ${active ? band.activeClass : 'border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'}`}
                    >
                      <div className="text-xs font-semibold">{band.min}–{band.max}</div>
                      <div className="mt-0.5 text-xs">{band.label}</div>
                    </div>
                  )
                })}
              </div>

              <div className="mt-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-4 py-3 text-sm leading-6 text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-white">What to do next: </span>
                {current.nextStep}
              </div>

              <div className="mt-5 grid gap-5 text-sm leading-6 text-slate-600 dark:text-slate-400 md:grid-cols-2">
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white">What this number measures</h3>
                  <p className="mt-1">
                    How well your resume text lines up for automated screening against this job: clear sections and contact
                    info, skills and keywords from the job description, scannable bullets, and specific evidence. The separate
                    <span className="font-medium text-slate-800 dark:text-slate-200"> resume score</span> is broader writing quality — not the same thing.
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 dark:text-white">What it cannot inspect</h3>
                  <p className="mt-1">
                    We only see extracted text, so we cannot fully audit columns, graphics, headers/footers, or scanned PDFs —
                    or how one employer&apos;s ATS ranks you.
                  </p>
                </div>
                <p>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Early-career evidence: </span>
                  Internships, projects, coursework, research, and extracurricular outcomes all count when they are relevant and specific.
                </p>
                <p>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">Fix order that works: </span>
                  Standard headings and contact details → job-specific keywords you can honestly claim → quantified, outcome-focused bullets.
                </p>
              </div>

              <div className="mt-5 border-l-2 border-brand-300 dark:border-brand-700 bg-brand-50/60 dark:bg-brand-950/40 px-4 py-3">
                <h3 className="font-semibold text-slate-900 dark:text-white">Reduce layout risk with Resume Builder</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">
                  TryResumeIQ&apos;s fixed template uses a conventional single-column structure, standard section headings,
                  consistent contact placement, and an exact one- or two-page PDF preview. This reduces common formatting
                  risks, but no template can guarantee how every employer&apos;s ATS will parse a resume.
                </p>
                <Link to="/resume-editor" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 hover:text-brand-800 dark:text-brand-400 dark:hover:text-brand-300">
                  Use the controlled template <span className="ml-1" aria-hidden="true">→</span>
                </Link>
              </div>

              <p className="mt-5 border-l-2 border-slate-300 dark:border-slate-700 pl-3 text-xs leading-5 text-slate-500 dark:text-slate-400" role="note">
                These ranges are TryResumeIQ guidance, not employer cutoffs. Different checkers weigh factors differently —
                treat repeated feedback as the signal, not a perfect score. No ATS number guarantees an interview.
              </p>
            </div>

            <footer className="flex justify-end border-t border-slate-200 dark:border-slate-800 px-5 py-3 sm:px-6">
              <button type="button" onClick={closeGuide} className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
                Close
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  )
}
