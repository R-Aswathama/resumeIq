import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Compass,
  Flame,
  Layers,
  ShieldAlert,
  Sparkles,
  Terminal,
  Zap,
} from 'lucide-react'
import { MODULES, LEARNING_TRACKS } from '../data/modules'
import SystemDesignNav from '../components/SystemDesignNav'

const POPULAR_FAILURES = [
  { name: 'Cache Stampede', trigger: 'Hot key expires', solution: 'Request Coalescing (Single-Flight)', path: '/system-design/caching/cache-stampede' },
  { name: 'Celebrity Problem', trigger: '100M follower fan-out', solution: 'Hybrid Fan-out (Read + Write)', path: '/system-design/news-feeds/celebrity-problem' },
  { name: 'Dual Write Problem', trigger: 'DB write ok, event publish fails', solution: 'Transactional Outbox & CDC', path: '/system-design/transactions/dual-write-problem' },
  { name: 'Retry Storm', trigger: 'Downstream fails, clients retry', solution: 'Exponential Backoff + Jitter', path: '/system-design/reliability/retry-storm' },
  { name: 'Double Booking', trigger: 'Simultaneous seat purchases', solution: 'Atomic Conditional Write', path: '/system-design/concurrency/double-booking' },
  { name: 'Replica Lag', trigger: 'Read hits stale follower replica', solution: 'Read-After-Write (Sticky Read)', path: '/system-design/replication/replica-lag' },
]

export default function SystemDesignHubPage() {
  const totalLessons = MODULES.reduce((acc, m) => acc + m.lessons.length, 0)

  return (
    <div className="w-full flex flex-col flex-1 pb-16">
      <SystemDesignNav breadcrumbs={[{ title: 'Overview' }]} />

      <div className="mx-auto w-full max-w-6xl px-4 space-y-16">
        {/* Hero Section */}
        <div className="text-center max-w-3xl mx-auto pt-4 sm:pt-8">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20 mb-5 backdrop-blur">
            <Zap className="h-3.5 w-3.5" />
            <span>Interactive Distributed Systems Hub</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-5 leading-tight">
            Learn System Design Through{' '}
            <span className="bg-gradient-to-r from-teal-600 via-teal-500 to-cyan-500 bg-clip-text text-transparent">
              Failure Modes
            </span>
          </h1>

          <p className="text-base sm:text-lg leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl mx-auto">
            From first-principles beginner analogies to senior interview readiness. Understand why systems break under real traffic, how engineers fix them, and the second-order trade-offs of every decision.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/system-design/caching/cache-stampede"
              className="btn-primary px-6 py-3 font-bold text-sm shadow-lg shadow-teal-500/25 flex items-center gap-2"
            >
              <span>Explore Gold Standard Lesson: Cache Stampede</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/system-design/learn"
              className="btn-outline px-6 py-3 font-semibold text-sm"
            >
              Browse All 14 Modules ({totalLessons} Lessons)
            </Link>
          </div>

          {/* Quick Access Pillar Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-8 text-left">
            <Link
              to="/system-design/failure-modes"
              className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 hover:border-rose-500/50 hover:shadow-md transition-all group"
            >
              <div className="p-2 rounded-xl bg-rose-500/10 text-rose-500 w-fit mb-2.5">
                <ShieldAlert className="h-4 w-4" />
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-white group-hover:text-rose-500 transition-colors">
                Failure Modes
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Symptom discovery matrix</p>
            </Link>

            <Link
              to="/system-design/patterns"
              className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 hover:border-teal-500/50 hover:shadow-md transition-all group"
            >
              <div className="p-2 rounded-xl bg-teal-500/10 text-teal-500 w-fit mb-2.5">
                <Sparkles className="h-4 w-4" />
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-white group-hover:text-teal-500 transition-colors">
                Pattern Library
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Code blueprints & trade-offs</p>
            </Link>

            <Link
              to="/system-design/case-studies"
              className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 hover:border-indigo-500/50 hover:shadow-md transition-all group"
            >
              <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-500 w-fit mb-2.5">
                <Layers className="h-4 w-4" />
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-white group-hover:text-indigo-500 transition-colors">
                Case Studies
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Twitter, Uber, Stripe, etc.</p>
            </Link>

            <Link
              to="/system-design/labs"
              className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 hover:border-amber-500/50 hover:shadow-md transition-all group"
            >
              <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 w-fit mb-2.5">
                <Terminal className="h-4 w-4" />
              </div>
              <p className="text-xs font-black text-slate-900 dark:text-white group-hover:text-amber-500 transition-colors">
                Interactive Labs
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Live failure simulators</p>
            </Link>
          </div>
        </div>

        {/* The 3 Learning Tracks */}
        <section className="space-y-6">
          <div className="text-center max-w-xl mx-auto">
            <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Three Ways to Learn
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              All tracks share the same underlying lesson content and knowledge graph. Choose the path that matches your current goal.
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {LEARNING_TRACKS.map((track) => (
              <div
                key={track.id}
                className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl p-6 sm:p-7 shadow-sm hover:shadow-xl transition-all flex flex-col justify-between"
              >
                <div>
                  <div className={`inline-flex px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider border mb-4 bg-gradient-to-r ${track.accentColor}`}>
                    {track.title}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{track.headline}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                    {track.description}
                  </p>

                  <ul className="space-y-1.5 text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/80 pt-3 mb-6">
                    {track.highlights.map((h) => (
                      <li key={h} className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-teal-500 shrink-0" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to={track.firstLessonPath}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-teal-500 hover:border-teal-500 hover:text-slate-950 font-bold text-xs text-center transition-all flex items-center justify-center gap-1.5"
                >
                  <span>Start Track</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>

        {/* Named Failure Modes Quick Matrix */}
        <section className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br from-slate-900 via-slate-950 to-slate-900 text-white p-6 sm:p-10 shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 border-b border-slate-800 pb-5">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-rose-400 mb-1">
                <Flame className="h-3.5 w-3.5" />
                <span>High-Frequency Interview Problems</span>
              </div>
              <h2 className="text-2xl font-black text-white">Must-Know System Design Failures</h2>
            </div>
            <Link
              to="/system-design/failure-modes"
              className="text-xs font-bold text-teal-400 hover:text-teal-300 flex items-center gap-1"
            >
              <span>View Interactive Catalog</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {POPULAR_FAILURES.map((f) => (
              <Link
                key={f.name}
                to={f.path}
                className="group p-4 rounded-2xl border border-slate-800 bg-slate-900/50 hover:bg-slate-800/80 hover:border-teal-500/50 transition-all flex flex-col justify-between"
              >
                <div>
                  <h3 className="text-sm font-bold text-slate-100 group-hover:text-teal-300 transition-colors">
                    {f.name}
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    <span className="text-slate-500">Trigger:</span> {f.trigger}
                  </p>
                </div>
                <div className="mt-3 pt-2 border-t border-slate-800/80 text-[11px] font-semibold text-teal-400">
                  Fix: {f.solution}
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Modules Overview */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                Curriculum Modules
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                14 comprehensive modules with progressive difficulty.
              </p>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {MODULES.map((mod) => (
              <div
                key={mod.slug}
                className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl shadow-sm hover:border-teal-500/40 transition-all"
              >
                <div className="flex items-start justify-between gap-3 mb-2">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    {mod.title}
                  </h3>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 shrink-0">
                    {mod.lessons.length} lessons
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                  {mod.tagline}
                </p>

                <div className="space-y-1.5 border-t border-slate-100 dark:border-slate-800 pt-3">
                  {mod.lessons.map((lesson) => (
                    <Link
                      key={lesson.slug}
                      to={`/system-design/${mod.slug}/${lesson.slug}`}
                      className="group flex items-center justify-between text-xs py-1 text-slate-700 dark:text-slate-300 hover:text-teal-600 dark:hover:text-teal-400"
                    >
                      <span className="truncate pr-2 font-medium">{lesson.title}</span>
                      <ArrowRight className="h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
