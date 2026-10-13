import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Layers, ArrowRight, Gauge, CheckCircle2, AlertOctagon } from 'lucide-react'
import SystemDesignNav from '../components/SystemDesignNav'
import { CASE_STUDIES } from '../data/caseStudies'
import type { Difficulty } from '../types'

export default function CaseStudiesPage() {
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('All')

  const filteredStudies = useMemo(() => {
    if (selectedDifficulty === 'All') return CASE_STUDIES
    return CASE_STUDIES.filter((s) => s.difficulty === (selectedDifficulty.toLowerCase() as Difficulty))
  }, [selectedDifficulty])

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
      <SystemDesignNav breadcrumbs={[{ title: 'Case Studies' }]} />

      <main className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header Hero */}
        <div className="mb-10 text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 mb-4">
            <Layers className="h-4 w-4" />
            <span>Real-World Production Architectures</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight mb-4">
            System Design <span className="text-indigo-600 dark:text-indigo-400">Case Studies</span>
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-base sm:text-lg">
            Deconstruct production systems from Twitter, Stripe, Uber, WhatsApp, Ticketmaster, and YouTube. Step through their exact traffic numbers, critical bottlenecks, data flows, and interview answers.
          </p>
        </div>

        {/* Filter Bar */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {['All', 'Beginner', 'Intermediate', 'Advanced'].map((diff) => (
            <button
              key={diff}
              onClick={() => setSelectedDifficulty(diff)}
              className={`text-xs font-bold px-4 py-2 rounded-xl transition-all ${
                selectedDifficulty === diff
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {diff}
            </button>
          ))}
        </div>

        {/* Case Studies Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredStudies.map((study) => {
            const isBeginner = study.difficulty === 'beginner'
            const isIntermediate = study.difficulty === 'intermediate'

            return (
              <div
                key={study.id}
                className="group flex flex-col justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400/50 dark:hover:border-indigo-500/50 rounded-2xl p-6 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5"
              >
                <div>
                  {/* Top Meta */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                      {study.category}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                        isBeginner
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                          : isIntermediate
                          ? 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                          : 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
                      }`}
                    >
                      {study.difficulty}
                    </span>
                  </div>

                  {/* Title & Company */}
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors mb-1">
                    {study.title}
                  </h2>
                  <p className="text-xs font-semibold text-slate-400 mb-4">
                    Based on architecture at {study.companyRef}
                  </p>

                  {/* Scale Context Callout */}
                  <div className="bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800 mb-4">
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <Gauge className="h-3 w-3 text-indigo-500" /> Scale Context
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                      {study.scaleContext}
                    </p>
                  </div>

                  {/* Core Challenge */}
                  <div className="mb-4">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                      The Core Problem:
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3">
                      {study.coreChallenge}
                    </p>
                  </div>

                  {/* Key Bottlenecks */}
                  <div className="mb-4">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                      <AlertOctagon className="h-3 w-3 text-rose-500" /> Key Bottlenecks:
                    </p>
                    <ul className="space-y-1">
                      {study.keyBottlenecks.slice(0, 2).map((b, i) => (
                        <li key={i} className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1">
                          • {b}
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Patterns Used Chips */}
                  <div className="mb-6">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 text-teal-500" /> Patterns Applied:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {study.architecturalPatternsUsed.slice(0, 3).map((pat) => (
                        <span
                          key={pat}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20"
                        >
                          {pat}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Footer Action Link */}
                <Link
                  to={`/system-design/case-studies/${study.id}`}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
                >
                  <span>Deconstruct Architecture</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            )
          })}
        </div>
      </main>
    </div>
  )
}
