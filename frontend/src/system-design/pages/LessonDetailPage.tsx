import { useParams, Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Compass,
  FileCode,
  Flame,
  HelpCircle,
  Layers,
  Lightbulb,
  ShieldAlert,
  Sparkles,
  Terminal,
} from 'lucide-react'
import { getLessonBySlug } from '../data/lessons'
import { MODULES } from '../data/modules'
import LessonLayout from '../components/LessonLayout'
import FailureVisualization from '../components/FailureVisualization'
import QuizWidget from '../components/QuizWidget'
import RelatedTopicsPanel from '../components/RelatedTopicsPanel'

const TOC_SECTIONS = [
  { id: 'intuition', label: '1. The Intuition' },
  { id: 'before-architecture', label: '2. Normal Architecture' },
  { id: 'what-goes-wrong', label: '3. What Goes Wrong' },
  { id: 'failure-visualization', label: '4. Failure Visualization' },
  { id: 'root-cause', label: '5. Root Cause Analysis' },
  { id: 'naive-solution', label: '6. Naive Solution' },
  { id: 'correct-approaches', label: '7. Production Solutions' },
  { id: 'implementation', label: '8. Implementation Code' },
  { id: 'trade-offs', label: '9. Trade-offs' },
  { id: 'debugging', label: '10. Production Debugging' },
  { id: 'pitfalls', label: '11. Common Pitfalls' },
  { id: 'quiz', label: '12. Reasoning Quiz' },
  { id: 'lab', label: '13. Practice Lab' },
  { id: 'related', label: '14. Related Topics' },
]

export default function LessonDetailPage() {
  const { moduleSlug = 'caching', lessonSlug = 'cache-stampede' } = useParams()
  const lesson = getLessonBySlug(lessonSlug, moduleSlug)

  // Fallback for lessons currently being authored in curriculum
  if (!lesson) {
    const parentModule = MODULES.find((m) => m.slug === moduleSlug) || MODULES[1]
    const matchedLessonMeta = parentModule.lessons.find((l) => l.slug === lessonSlug)

    return (
      <LessonLayout
        currentModuleSlug={parentModule.slug}
        currentLessonSlug={lessonSlug}
        breadcrumbs={[
          { title: parentModule.title, path: `/system-design/learn` },
          { title: matchedLessonMeta?.title || lessonSlug },
        ]}
        toc={[{ id: 'overview', label: 'Overview' }]}
      >
        <div className="max-w-3xl mx-auto py-12 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20 mb-4">
            Curriculum In Progress
          </div>
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight mb-3">
            {matchedLessonMeta?.title || 'Lesson Overview'}
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 mb-8 max-w-lg mx-auto">
            This module lesson is part of the system design roadmap. Explore our complete gold-standard reference lesson with interactive diagrams and code.
          </p>

          <Link
            to="/system-design/caching/cache-stampede"
            className="btn-primary inline-flex items-center gap-2 px-6 py-3 font-bold text-sm shadow-lg shadow-teal-500/20"
          >
            <span>Read Gold Standard: Cache Stampede</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </LessonLayout>
    )
  }

  return (
    <LessonLayout
      currentModuleSlug={lesson.moduleSlug}
      currentLessonSlug={lesson.slug}
      breadcrumbs={[
        { title: lesson.moduleTitle, path: `/system-design/learn` },
        { title: lesson.title },
      ]}
      toc={TOC_SECTIONS}
    >
      <article className="max-w-3xl mx-auto space-y-12">
        {/* Header & Badges */}
        <header className="border-b border-slate-200/80 dark:border-slate-800 pb-8">
          <div className="flex flex-wrap items-center gap-2.5 mb-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rose-500/10 text-rose-700 dark:text-rose-300 border border-rose-500/20">
              <Flame className="h-3.5 w-3.5" />
              <span>Failure Mode</span>
            </span>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              Difficulty: {lesson.difficulty.toUpperCase()}
            </span>

            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
              <Clock className="h-3 w-3" />
              <span>{lesson.estimatedMinutes} min read</span>
            </span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight">
            {lesson.title}
          </h1>

          <p className="mt-3 text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300 font-normal">
            {lesson.summary}
          </p>

          {/* Prerequisites */}
          {lesson.prerequisites.length > 0 && (
            <div className="mt-5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-800 text-xs flex flex-wrap items-center gap-2">
              <span className="font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">Prerequisites:</span>
              {lesson.prerequisites.map((p) => (
                <span key={p.title} className="text-teal-600 dark:text-teal-400 font-semibold">
                  {p.title}
                </span>
              ))}
            </div>
          )}
        </header>

        {/* 1. Intuition & Real-World Analogy */}
        <section id="intuition" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Lightbulb className="h-4 w-4" />
            <span>1. The Intuition</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Why This Problem Exists</h2>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-base">
            {lesson.intuition.overview}
          </p>

          <div className="p-5 sm:p-6 rounded-2xl bg-gradient-to-br from-amber-500/10 via-slate-50 dark:via-slate-900 to-amber-500/5 border border-amber-500/20 my-4">
            <h3 className="text-sm font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider mb-2">
              Real-World Analogy: {lesson.intuition.analogy.title}
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {lesson.intuition.analogy.story}
            </p>
            <div className="mt-4 pt-3 border-t border-amber-500/20 text-xs font-semibold text-amber-800 dark:text-amber-200">
              💡 {lesson.intuition.analogy.takeaway}
            </div>
          </div>
        </section>

        {/* 2. Architecture Before Problem */}
        <section id="before-architecture" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Layers className="h-4 w-4" />
            <span>2. Baseline Architecture</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Normal Operation (Cache-Aside)</h2>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {lesson.beforeArchitecture.description}
          </p>
          <div className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-sm">
            {lesson.beforeArchitecture.flow.map((step, idx) => (
              <div key={step} className="flex items-start gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-teal-500/10 text-xs font-bold text-teal-600 dark:text-teal-400 mt-0.5">
                  {idx + 1}
                </span>
                <span className="text-slate-700 dark:text-slate-300">{step}</span>
              </div>
            ))}
          </div>
        </section>

        {/* 3. What Goes Wrong */}
        <section id="what-goes-wrong" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4" />
            <span>3. What Goes Wrong</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">The Trigger & Failure Scenario</h2>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed font-semibold">
            {lesson.whatGoesWrong.trigger}
          </p>
          <div className="p-4 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-500/20 text-sm text-slate-700 dark:text-slate-300">
            <span className="font-bold text-rose-700 dark:text-rose-300 block mb-1">Production Scenario:</span>
            {lesson.whatGoesWrong.realWorldScenario}
          </div>

          <h3 className="text-base font-bold text-slate-900 dark:text-white pt-2">Observable Production Symptoms:</h3>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
            {lesson.whatGoesWrong.symptoms.map((sym) => (
              <li key={sym} className="flex items-start gap-2">
                <span className="text-rose-500 font-bold shrink-0">⚠️</span>
                <span>{sym}</span>
              </li>
            ))}
          </ul>
        </section>

        {/* 4. Failure Visualization (Interactive) */}
        <section id="failure-visualization">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400 mb-2">
            <Compass className="h-4 w-4" />
            <span>4. Failure Visualization</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
            Step-by-Step Breakdown
          </h2>
          <FailureVisualization
            title={lesson.failureFlow.title}
            description={lesson.failureFlow.description}
            steps={lesson.failureFlow.steps}
          />
        </section>

        {/* 5. Root Cause */}
        <section id="root-cause" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <BookOpen className="h-4 w-4" />
            <span>5. Root Cause Analysis</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">The Concurrency Gap</h2>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-base">
            {lesson.rootCause}
          </p>
        </section>

        {/* 6. Naive Solution */}
        <section id="naive-solution" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            <ShieldAlert className="h-4 w-4" />
            <span>6. Naive Solution</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{lesson.naiveSolution.title}</h2>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
            {lesson.naiveSolution.explanation}
          </p>
          <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
            <span className="font-bold text-amber-800 dark:text-amber-300 block mb-1">Why This Fails in Production:</span>
            {lesson.naiveSolution.whyItFails}
          </div>
        </section>

        {/* 7. Production-Grade Solutions */}
        <section id="correct-approaches" className="space-y-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Sparkles className="h-4 w-4" />
            <span>7. Production-Grade Approaches</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Established Architectural Patterns</h2>

          <div className="grid gap-4">
            {lesson.correctApproaches.map((app) => (
              <div key={app.name} className="p-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 shadow-sm">
                <h3 className="text-base font-extrabold text-slate-900 dark:text-white mb-1">{app.name}</h3>
                <p className="text-xs font-medium text-teal-700 dark:text-teal-300 mb-2">{app.summary}</p>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-3">{app.howItWorks}</p>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 pt-2">
                  <span className="text-slate-700 dark:text-slate-200 font-bold">Best For: </span>
                  {app.bestFor}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* 8. Implementation Code */}
        <section id="implementation" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <FileCode className="h-4 w-4" />
            <span>8. Implementation</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{lesson.implementation.title}</h2>
          <p className="text-slate-700 dark:text-slate-300 leading-relaxed text-sm">
            {lesson.implementation.explanation}
          </p>

          <div className="rounded-2xl border border-slate-800 bg-slate-950 text-slate-100 overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-4 py-2 bg-slate-900 border-b border-slate-800 text-xs">
              <span className="font-mono text-slate-300">{lesson.implementation.filename}</span>
              <span className="uppercase text-[10px] font-bold text-teal-400 tracking-wider">
                {lesson.implementation.language}
              </span>
            </div>
            <pre className="p-4 sm:p-6 overflow-x-auto text-xs sm:text-sm font-mono leading-relaxed text-slate-200">
              <code>{lesson.implementation.code}</code>
            </pre>
          </div>
        </section>

        {/* 9. Trade-offs */}
        <section id="trade-offs" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Layers className="h-4 w-4" />
            <span>9. Trade-offs</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Benefits & Second-Order Effects</h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="p-5 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-500/20">
              <h3 className="text-sm font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider mb-2">
                ✓ What We Gain
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                {lesson.tradeoffs.benefits.map((b) => (
                  <li key={b} className="flex items-start gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="p-5 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-500/20">
              <h3 className="text-sm font-bold text-rose-800 dark:text-rose-300 uppercase tracking-wider mb-2">
                ⚠️ What Complexity It Adds
              </h3>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                {lesson.tradeoffs.drawbacks.map((d) => (
                  <li key={d} className="flex items-start gap-1.5">
                    <AlertTriangle className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                    <span>{d}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 10. Production Debugging */}
        <section id="debugging" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Terminal className="h-4 w-4" />
            <span>10. Production Debugging & Alerts</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">How to Detect It in Production</h2>

          <div className="space-y-4 text-xs sm:text-sm">
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <span className="font-bold text-slate-900 dark:text-white block mb-2">Key Metrics to Chart:</span>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                {lesson.debugging.metrics.map((m) => (
                  <li key={m} className="font-mono text-xs">📊 {m}</li>
                ))}
              </ul>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <span className="font-bold text-slate-900 dark:text-white block mb-2">Alert Rules to Set:</span>
              <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                {lesson.debugging.alerts.map((a) => (
                  <li key={a} className="text-xs">🚨 {a}</li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* 11. Common Pitfalls */}
        <section id="pitfalls" className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            <AlertTriangle className="h-4 w-4" />
            <span>11. Common Pitfalls</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Mistakes Engineers Make</h2>
          <div className="space-y-2">
            {lesson.commonPitfalls.map((pit) => (
              <div key={pit} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200/60 dark:border-slate-800 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                ❌ {pit}
              </div>
            ))}
          </div>
        </section>

        {/* 12. Interactive Quiz */}
        <section id="quiz">
          <QuizWidget lessonSlug={lesson.slug} questions={lesson.quiz} />
        </section>

        {/* 13. Practice Lab */}
        <section id="lab" className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-teal-600 dark:text-teal-400">
            <Terminal className="h-4 w-4" />
            <span>13. Practice Scenario</span>
          </div>
          <div className="p-6 rounded-2xl bg-gradient-to-br from-indigo-500/10 via-slate-50 dark:via-slate-900 to-indigo-500/5 border border-indigo-500/30">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
              {lesson.practiceLab.title}
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed mb-3">
              {lesson.practiceLab.scenario}
            </p>
            <div className="p-3 rounded-xl bg-white/80 dark:bg-slate-950/60 border border-indigo-500/20 text-xs font-semibold text-indigo-900 dark:text-indigo-200">
              🎯 Challenge: {lesson.practiceLab.challenge}
            </div>
          </div>
        </section>

        {/* 14. Related Topics */}
        <section id="related">
          <RelatedTopicsPanel navigation={lesson.navigation} />
        </section>
      </article>
    </LessonLayout>
  )
}
