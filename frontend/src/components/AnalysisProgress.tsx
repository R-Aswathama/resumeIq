import { useEffect, useState } from 'react'
import { CheckCircle2, Circle, Lightbulb, LoaderCircle, Sparkles } from 'lucide-react'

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
    detail: 'Benchmarking seniority depth, keyword density, and role fit',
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
      className="overflow-hidden rounded-2xl border border-brand-200 dark:border-brand-800/80 bg-white/95 dark:bg-slate-900/95 shadow-xl shadow-brand-500/5 backdrop-blur-md transition-all duration-300"
    >
      {/* Top progress track */}
      <div className="h-1.5 w-full bg-slate-100 dark:bg-slate-800">
        <div
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progress: ${progressPercent}%`}
          className="h-full bg-gradient-to-r from-brand-600 via-indigo-600 to-emerald-500 transition-all duration-500 ease-out"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      <div className="p-5 sm:p-6">
        {/* Main status header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 dark:bg-brand-950/70 border border-brand-200/80 dark:border-brand-800/80 shadow-sm">
              <LoaderCircle className="h-5 w-5 animate-spin text-brand-600 dark:text-brand-400 motion-reduce:animate-none" aria-hidden="true" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 dark:text-white text-base sm:text-lg flex items-center gap-2">
                {longWait ? 'Still waiting for your report' : 'Preparing your readiness review'}
                <span className="inline-flex items-center rounded-full bg-brand-50 dark:bg-brand-950/60 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:text-brand-300 border border-brand-200 dark:border-brand-800">
                  Step {activeStep + 1} of 4
                </span>
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                {longWait
                  ? 'The request is still in progress. Keep this page open; you do not need to submit again.'
                  : 'Keep this page open. We will open your report when it is ready.'}
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-1.5 text-xs font-semibold text-slate-400 dark:text-slate-500">
            <Sparkles className="h-3.5 w-3.5 text-brand-500" aria-hidden="true" />
            AI Audit in progress
          </div>
        </div>

        {/* 4-Step Checklist */}
        <div className="mt-5 space-y-3">
          {ANALYSIS_MILESTONES.map((milestone, idx) => {
            const isFinished = idx < activeStep
            const isCurrent = idx === activeStep

            return (
              <div
                key={milestone.id}
                data-testid={`milestone-${milestone.id}`}
                className={`flex items-start gap-3 rounded-xl p-3 transition-all duration-300 ${
                  isCurrent
                    ? 'border border-brand-200 dark:border-brand-800/80 bg-brand-50/60 dark:bg-brand-950/40 shadow-sm'
                    : isFinished
                    ? 'bg-slate-50/60 dark:bg-slate-800/30 text-slate-700 dark:text-slate-300'
                    : 'opacity-50 text-slate-400 dark:text-slate-500'
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {isFinished ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 transition-transform duration-300 scale-105" aria-hidden="true" />
                  ) : isCurrent ? (
                    <LoaderCircle className="h-5 w-5 animate-spin text-brand-600 dark:text-brand-400 motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-300 dark:text-slate-600" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p
                      className={`text-xs sm:text-sm font-semibold ${
                        isCurrent
                          ? 'text-brand-900 dark:text-brand-200'
                          : isFinished
                          ? 'text-slate-800 dark:text-slate-200'
                          : 'text-slate-500 dark:text-slate-500'
                      }`}
                    >
                      {milestone.title}
                    </p>
                    {isCurrent && (
                      <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 animate-pulse">
                        Active
                      </span>
                    )}
                    {isFinished && (
                      <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                        Done
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-normal">
                    {milestone.detail}
                  </p>
                </div>
              </div>
            )
          })}
        </div>

        {/* Rotating micro-tips box */}
        <div className="mt-5 rounded-xl border border-amber-200/80 dark:border-amber-900/40 bg-amber-50/70 dark:bg-amber-950/20 p-3.5 sm:p-4">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-200/70 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
              <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                  {currentTip.label}
                </span>
                <span className="text-[10px] text-amber-600/70 dark:text-amber-500/70">
                  · Helpful Tip
                </span>
              </div>
              <p
                key={currentTip.id}
                className="mt-1 text-xs text-amber-900 dark:text-amber-200/90 leading-relaxed font-normal transition-all duration-300"
              >
                {currentTip.text}
              </p>
            </div>
          </div>
        </div>

        {/* Extended wait reassurance message */}
        {longWait && (
          <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-3 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Refining suggestions:</span> Complex roles with extensive requirement lists require deeper synthesis. We are actively finalizing your match breakdown and bullet suggestions.
          </div>
        )}
      </div>
    </div>
  )
}
