import { useEffect, useState } from 'react'
import { Check, Lightbulb, LoaderCircle } from 'lucide-react'

export interface Milestone {
  id: string
  title: string
  detail: string
}

export const ANALYSIS_MILESTONES: Milestone[] = [
  {
    id: 'extract',
    title: 'Extracting resume text & validating credentials',
    detail: 'Parsing layout structure and scanning document safety',
  },
  {
    id: 'skills',
    title: 'Extracting JD requirements & matching core skills',
    detail: 'Comparing required competencies against candidate evidence',
  },
  {
    id: 'scoring',
    title: 'Evaluating experience alignment & computing ATS readiness',
    detail: 'Benchmarking seniority depth, keyword density, and Career Vault fit',
  },
  {
    id: 'verification',
    title: 'Running claim safety & evidence verification on bullet rewrites',
    detail: 'Grounding suggested improvements to prevent unbacked claims',
  },
]

export const ANALYSIS_TIPS = [
  {
    id: 'recruiter-scan',
    label: 'Recruiter Insight',
    text: 'Recruiters spend an average of 7.4 seconds on their initial scan. Clear section hierarchy and crisp bullet points make all the difference.',
  },
  {
    id: 'metrics-impact',
    label: 'Quantified Impact',
    text: 'Highlighting metrics (e.g. "Reduced API latency by 35%") next to your achievements boosts interview callback rates by over 20%.',
  },
  {
    id: 'ats-phrasing',
    label: 'ATS Optimization',
    text: 'Using standard naming for core technologies (e.g., "Kubernetes" rather than generic "container tools") ensures flawless parser indexing.',
  },
  {
    id: 'action-verbs',
    label: 'Action Verbs',
    text: 'Leading bullet points with decisive action verbs like "Architected", "Spearheaded", or "Accelerated" signals leadership and proactive ownership.',
  },
  {
    id: 'formatting',
    label: 'Layout Clarity',
    text: 'Single-column and clean modern two-column formats score highest in applicant tracking system compatibility tests.',
  },
]

export interface AnalysisProgressProps {
  loading: boolean
  longWait?: boolean
}

export default function AnalysisProgress({
  loading,
  longWait = false,
}: AnalysisProgressProps) {
  const [activeStep, setActiveStep] = useState(0)
  const [tipIndex, setTipIndex] = useState(0)

  useEffect(() => {
    if (!loading) {
      setActiveStep(0)
      setTipIndex(0)
      return
    }

    const t1 = window.setTimeout(() => setActiveStep(1), 3000)
    const t2 = window.setTimeout(() => setActiveStep(2), 8000)
    const t3 = window.setTimeout(() => setActiveStep(3), 16000)
    const tipTimer = window.setInterval(() => {
      setTipIndex((prev) => (prev + 1) % ANALYSIS_TIPS.length)
    }, 4500)

    return () => {
      window.clearTimeout(t1)
      window.clearTimeout(t2)
      window.clearTimeout(t3)
      window.clearInterval(tipTimer)
    }
  }, [loading])

  if (!loading) return <div id="analysis-status" className="sr-only" aria-hidden="true" />

  const progressPercent = activeStep === 0 ? 25 : activeStep === 1 ? 50 : activeStep === 2 ? 75 : 90
  const currentTip = ANALYSIS_TIPS[tipIndex]

  return (
    <div
      id="analysis-status"
      role="status"
      aria-label="Analysis progress"
      aria-live="polite"
      aria-atomic="true"
      className="overflow-hidden rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-xs"
    >
      {/* Slim progress bar */}
      <div className="h-1 w-full bg-slate-100 dark:bg-zinc-800">
        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progress: ${progressPercent}%`}
          className="h-full bg-brand-500 transition-[width] duration-500 ease-out motion-reduce:transition-none"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <LoaderCircle className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-brand-600 dark:text-brand-400 motion-reduce:animate-none" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                {longWait ? 'Still waiting for your report' : 'Preparing your readiness review'}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                {longWait
                  ? 'The request is still in progress. Keep this page open; you do not need to submit again.'
                  : 'Keep this page open. We will open your report when it is ready.'}
              </p>
            </div>
          </div>
          <span className="rounded-full border border-brand-200 dark:border-brand-800/70 bg-brand-50 dark:bg-brand-950/40 px-2.5 py-0.5 text-xs font-medium text-brand-800 dark:text-brand-300">
            Step {activeStep + 1} of 4
          </span>
        </div>

        {/* Compact Horizontal 4-Step Stepper */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {ANALYSIS_MILESTONES.map((milestone, idx) => {
            const isFinished = idx < activeStep
            const isCurrent = idx === activeStep

            return (
              <div
                key={milestone.id}
                data-testid={`milestone-${milestone.id}`}
                className={`rounded-lg border p-3 transition-colors ${
                  isCurrent
                    ? 'border-brand-300 dark:border-brand-700 bg-brand-50/50 dark:bg-brand-950/30'
                    : isFinished
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                      : 'border-slate-200 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-950/40 opacity-65'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                      isFinished
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : isCurrent
                          ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-brand-700 dark:bg-brand-950 dark:text-brand-300'
                          : 'border-slate-200 bg-white text-slate-400 dark:border-zinc-700 dark:bg-zinc-900'
                    }`}
                  >
                    {isFinished ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : idx + 1}
                  </span>
                  {isCurrent && (
                    <span className="text-[11px] font-semibold text-brand-700 dark:text-brand-400">
                      Active
                    </span>
                  )}
                  {isFinished && (
                    <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      Done
                    </span>
                  )}
                </div>
                <p
                  className={`text-xs font-semibold leading-snug ${
                    isCurrent
                      ? 'text-slate-900 dark:text-white'
                      : isFinished
                        ? 'text-emerald-900 dark:text-emerald-200'
                        : 'text-slate-500 dark:text-zinc-500'
                  }`}
                >
                  {milestone.title}
                </p>
              </div>
            )
          })}
        </div>

        {/* Compact Tip Bar */}
        <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950/50 px-3.5 py-2.5 text-xs">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />
          <div className="min-w-0">
            <span className="font-semibold text-slate-900 dark:text-white">{currentTip.label}</span>
            <span aria-hidden="true" className="mx-1.5 text-slate-400">·</span>
            <span className="text-slate-600 dark:text-zinc-300">{currentTip.text}</span>
          </div>
        </div>

        {longWait && (
          <div className="rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-800/40 p-3 text-xs text-slate-600 dark:text-zinc-300">
            <span className="font-semibold text-slate-800 dark:text-zinc-100">Refining suggestions:</span>{' '}
            Complex roles with extensive requirement lists require deeper synthesis. We are actively finalizing your match breakdown and bullet suggestions.
          </div>
        )}
      </div>
    </div>
  )
}
