import { useParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  Gauge,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  HelpCircle,
  Layers,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react'
import SystemDesignNav from '../components/SystemDesignNav'
import { CASE_STUDIES } from '../data/caseStudies'

export default function CaseStudyDetailPage() {
  const { studyId } = useParams<{ studyId: string }>()
  const study = CASE_STUDIES.find((s) => s.id === studyId)

  if (!study) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
        <SystemDesignNav breadcrumbs={[{ title: 'Case Studies', path: '/system-design/case-studies' }, { title: 'Not Found' }]} />
        <div className="max-w-xl mx-auto text-center py-24 px-4">
          <Layers className="h-12 w-12 text-slate-400 mx-auto mb-4" />
          <h1 className="text-2xl font-black mb-2">Case Study Not Found</h1>
          <p className="text-slate-500 mb-6 text-sm">We couldn&apos;t find an architectural breakdown for &quot;{studyId}&quot;.</p>
          <Link
            to="/system-design/case-studies"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return to Case Studies</span>
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
      <SystemDesignNav
        breadcrumbs={[
          { title: 'Case Studies', path: '/system-design/case-studies' },
          { title: study.title },
        ]}
      />

      <main className="mx-auto max-w-5xl px-4 sm:px-6">
        {/* Back Link */}
        <Link
          to="/system-design/case-studies"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600 dark:hover:text-indigo-400 mb-6 transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to All Case Studies</span>
        </Link>

        {/* Hero Header */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-sm mb-10">
          <div className="flex flex-wrap items-center gap-2 mb-3">
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20">
              {study.category}
            </span>
            <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
              {study.companyRef}
            </span>
            <span className="text-xs font-bold px-3 py-1 rounded-full uppercase bg-purple-500/10 text-purple-700 dark:text-purple-300 border border-purple-500/20">
              {study.difficulty}
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-slate-900 dark:text-white mb-4">
            {study.title}
          </h1>

          <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed mb-6">
            {study.coreChallenge}
          </p>

          {/* Scale Context Callout */}
          <div className="bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/80 rounded-2xl p-5 flex items-start gap-4">
            <div className="p-2.5 rounded-xl bg-indigo-600 text-white shrink-0 mt-0.5">
              <Gauge className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 mb-1">
                Scale Context & Traffic Profile
              </p>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                {study.scaleContext}
              </p>
            </div>
          </div>
        </div>

        {/* Section 1: System Requirements */}
        <section className="mb-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-6 flex items-center gap-2">
            <CheckCircle2 className="h-6 w-6 text-teal-500" />
            <span>1. System Requirements</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Functional */}
            <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3">
                Functional Requirements
              </h3>
              <ul className="space-y-2">
                {study.functionalRequirements.map((req, i) => (
                  <li key={i} className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-start gap-2">
                    <span className="text-teal-500 font-bold mt-0.5">✓</span>
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Non-Functional */}
            <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-wider mb-3">
                Non-Functional (SLAs & Constraints)
              </h3>
              <ul className="space-y-2">
                {study.nonFunctionalRequirements.map((req, i) => (
                  <li key={i} className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 flex items-start gap-2">
                    <span className="text-indigo-500 font-bold mt-0.5">⚡</span>
                    <span>{req}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Section 2: Bottlenecks & Failure Modes */}
        <section className="mb-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-6 flex items-center gap-2">
            <AlertTriangle className="h-6 w-6 text-rose-500" />
            <span>2. Critical Bottlenecks & Failure Modes</span>
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="bg-rose-500/5 dark:bg-rose-500/10 border border-rose-500/20 p-5 rounded-2xl">
              <h3 className="text-xs font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider mb-3">
                Key Bottlenecks at Scale
              </h3>
              <ul className="space-y-2">
                {study.keyBottlenecks.map((b, i) => (
                  <li key={i} className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 flex items-start gap-2">
                    <span className="text-rose-500 font-bold">•</span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 p-5 rounded-2xl">
              <h3 className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider mb-3">
                Failure Modes Encountered
              </h3>
              <ul className="space-y-2">
                {study.failureModesEncountered.map((fm, i) => (
                  <li key={i} className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 flex items-start gap-2">
                    <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                    <span>{fm}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Section 3: Architecture & Step-by-Step Data Flow */}
        <section className="mb-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-4 flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-indigo-500" />
            <span>3. High-Level Architecture & Data Flow</span>
          </h2>

          <p className="text-sm text-slate-600 dark:text-slate-400 mb-8 leading-relaxed">
            {study.architectureSummary}
          </p>

          {/* Stepper Timeline */}
          <div className="relative border-l-2 border-indigo-500/30 dark:border-indigo-500/20 ml-4 pl-6 space-y-8">
            {study.architectureSteps.map((step) => (
              <div key={step.step} className="relative group">
                <span className="absolute -left-[35px] top-0 flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600 text-white text-xs font-bold shadow-md">
                  {step.step}
                </span>
                <div className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-100 dark:border-slate-800">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">
                    {step.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {step.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Section 4: Engineering Trade-offs */}
        <section className="mb-10 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-6">
            4. Architecture Trade-offs
          </h2>

          <div className="space-y-4">
            {study.tradeoffs.map((to, i) => (
              <div key={i} className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-100 dark:border-slate-800">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {to}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 5: Interview Playbook & Red Flags */}
        <section className="mb-10 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/60 rounded-3xl p-6 sm:p-8 shadow-sm">
          <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-6 flex items-center gap-2">
            <HelpCircle className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            <span>5. Senior Interview Playbook & Pro Tips</span>
          </h2>

          <div className="space-y-3 mb-6">
            {study.interviewTips.map((tip, i) => (
              <div key={i} className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-indigo-100 dark:border-indigo-900 flex items-start gap-3">
                <span className="text-indigo-600 dark:text-indigo-400 font-black text-sm">💡</span>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {tip}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-4 justify-between items-center pt-4 border-t border-indigo-200/60 dark:border-indigo-800/60">
            <Link
              to="/system-design/case-studies"
              className="text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-indigo-600"
            >
              ← Browse Other Case Studies
            </Link>
            <Link
              to="/system-design/learn"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
            >
              <span>Explore Curriculum Lessons</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  )
}
