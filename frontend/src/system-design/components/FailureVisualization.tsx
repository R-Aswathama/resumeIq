import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronRight, Play, RotateCcw } from 'lucide-react'
import type { FailureStep } from '../types'

interface FailureVisualizationProps {
  title: string
  description: string
  steps: FailureStep[]
}

const ACTOR_STYLES: Record<string, { bg: string; border: string; text: string }> = {
  Client: { bg: 'bg-blue-500/10 dark:bg-blue-950/40', border: 'border-blue-500/30', text: 'text-blue-600 dark:text-blue-400' },
  'App Server': { bg: 'bg-purple-500/10 dark:bg-purple-950/40', border: 'border-purple-500/30', text: 'text-purple-600 dark:text-purple-400' },
  Cache: { bg: 'bg-amber-500/10 dark:bg-amber-950/40', border: 'border-amber-500/30', text: 'text-amber-600 dark:text-amber-400' },
  Database: { bg: 'bg-rose-500/10 dark:bg-rose-950/40', border: 'border-rose-500/30', text: 'text-rose-600 dark:text-rose-400' },
  Queue: { bg: 'bg-emerald-500/10 dark:bg-emerald-950/40', border: 'border-emerald-500/30', text: 'text-emerald-600 dark:text-emerald-400' },
  Worker: { bg: 'bg-teal-500/10 dark:bg-teal-950/40', border: 'border-teal-500/30', text: 'text-teal-600 dark:text-teal-400' },
  'Load Balancer': { bg: 'bg-indigo-500/10 dark:bg-indigo-950/40', border: 'border-indigo-500/30', text: 'text-indigo-600 dark:text-indigo-400' },
}

export default function FailureVisualization({ title, description, steps }: FailureVisualizationProps) {
  const [activeStep, setActiveStep] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)

  const current = steps[activeStep]

  const nextStep = () => {
    setActiveStep((prev) => (prev < steps.length - 1 ? prev + 1 : 0))
  }

  const prevStep = () => {
    setActiveStep((prev) => (prev > 0 ? prev - 1 : 0))
  }

  const reset = () => {
    setActiveStep(0)
    setIsPlaying(false)
  }

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-900/95 text-slate-100 p-5 sm:p-7 shadow-xl overflow-hidden my-6">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4 mb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30 mb-1.5">
            Interactive Failure Timeline
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight">{title}</h3>
          <p className="text-xs text-slate-400 mt-0.5">{description}</p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          <button
            type="button"
            onClick={reset}
            className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Reset to Step 1"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={nextStep}
            className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 transition-colors shadow-sm shadow-teal-500/20"
          >
            <span>{activeStep === steps.length - 1 ? 'Start Over' : 'Next Step'}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Timeline Steps Indicator */}
      <div className="grid grid-cols-5 gap-1.5 sm:gap-2 mb-6">
        {steps.map((s, idx) => {
          const isCurrent = idx === activeStep
          const isPassed = idx < activeStep
          return (
            <button
              key={s.step}
              type="button"
              onClick={() => setActiveStep(idx)}
              className={`group flex flex-col items-center text-center p-2 rounded-xl transition-all border ${
                isCurrent
                  ? 'bg-slate-800/90 border-teal-500 shadow-lg shadow-teal-500/10'
                  : isPassed
                    ? 'bg-slate-800/40 border-slate-700/60 opacity-80 hover:opacity-100'
                    : 'bg-slate-950/40 border-slate-800/40 opacity-50 hover:opacity-80'
              }`}
            >
              <span className={`text-[10px] font-bold uppercase tracking-wider ${
                isCurrent ? 'text-teal-400' : isPassed ? 'text-slate-400' : 'text-slate-600'
              }`}>
                Step {s.step}
              </span>
              <span className="text-[11px] font-medium text-slate-300 truncate w-full mt-0.5">
                {s.actor}
              </span>
            </button>
          )
        })}
      </div>

      {/* Active Step Visual Canvas */}
      <AnimatePresence>
        <motion.div
          key={current.step}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          transition={{ duration: 0.15 }}
          className="rounded-xl border border-slate-800 bg-slate-950/60 p-5 sm:p-6"
        >
          <div className="flex items-start gap-4">
            <div className={`shrink-0 flex items-center justify-center h-12 w-12 rounded-xl border font-bold text-sm ${
              ACTOR_STYLES[current.actor]?.bg || 'bg-slate-800'
            } ${ACTOR_STYLES[current.actor]?.border || 'border-slate-700'} ${
              ACTOR_STYLES[current.actor]?.text || 'text-white'
            }`}>
              {current.actor}
            </div>

            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-bold uppercase tracking-wider text-teal-400">
                  Step {current.step} of {steps.length}
                </span>
                {current.status === 'warning' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    <AlertTriangle className="h-3 w-3" /> Warning
                  </span>
                )}
                {current.status === 'critical' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse">
                    <AlertCircle className="h-3 w-3" /> Failure Point
                  </span>
                )}
              </div>

              <p className="text-sm sm:text-base font-semibold text-slate-100 leading-relaxed">
                {current.action}
              </p>

              {current.note && (
                <div className="mt-3 p-3 rounded-lg bg-slate-900 border border-slate-800/80 text-xs text-slate-400 leading-relaxed flex items-start gap-2">
                  <span className="text-teal-400 font-bold shrink-0">Insight:</span>
                  <span>{current.note}</span>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  )
}
