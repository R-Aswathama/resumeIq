import { ArrowRight, ChevronRight, Compass, ShieldAlert, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { Lesson } from '../types'

interface RelatedTopicsPanelProps {
  navigation: Lesson['navigation']
}

export default function RelatedTopicsPanel({ navigation }: RelatedTopicsPanelProps) {
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl p-6 sm:p-8 my-8 shadow-sm">
      {/* Primary Linear Progression */}
      <div className="mb-8 p-5 rounded-2xl bg-gradient-to-br from-teal-500/10 via-slate-50 dark:via-slate-900 to-teal-500/5 border border-teal-500/30">
        <div className="text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300 mb-1 flex items-center gap-1.5">
          <Compass className="h-3.5 w-3.5" />
          <span>Curriculum Linear Sequence</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-2">
          <div>
            <h4 className="text-base font-extrabold text-slate-900 dark:text-white">
              Next in Course: {navigation.next.title}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Continue following the structured learning progression.
            </p>
          </div>
          <Link
            to={navigation.next.path}
            className="btn-primary px-5 py-2.5 text-xs font-bold shadow-md shadow-teal-500/20 shrink-0 self-start sm:self-auto flex items-center gap-2"
          >
            <span>Continue Lesson</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Distinction: Related Problems vs Related Patterns */}
      <div className="grid md:grid-cols-2 gap-6 pt-2">
        {/* Related Failure Modes */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400 mb-3 flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5" />
            <span>Related Failure Modes</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Other failure patterns triggered by similar concurrency or resource starvation mechanisms:
          </p>
          <div className="space-y-2">
            {navigation.relatedProblems.map((p) => (
              <Link
                key={p.title}
                to={p.path}
                className="group flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-rose-500/40 hover:bg-white dark:hover:bg-slate-800/80 transition-all text-xs"
              >
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors block">
                    {p.title}
                  </span>
                  <span className="text-[10px] text-slate-400">{p.tag}</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-rose-500 transition-colors shrink-0" />
              </Link>
            ))}
          </div>
        </div>

        {/* Related Architectural Patterns */}
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-3 flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Mitigation Patterns</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            Design patterns in the catalog used to protect against this failure:
          </p>
          <div className="space-y-2">
            {navigation.relatedPatterns.map((p) => (
              <Link
                key={p.title}
                to={p.path}
                className="group flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-teal-500/40 hover:bg-white dark:hover:bg-slate-800/80 transition-all text-xs"
              >
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors block">
                    {p.title}
                  </span>
                  <span className="text-[10px] text-slate-400">{p.tag}</span>
                </div>
                <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-teal-500 transition-colors shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
