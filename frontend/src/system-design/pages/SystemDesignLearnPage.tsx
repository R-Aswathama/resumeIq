import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, CheckCircle, Clock, Filter, Search, Sparkles } from 'lucide-react'
import { MODULES } from '../data/modules'
import SystemDesignNav from '../components/SystemDesignNav'

export default function SystemDesignLearnPage() {
  const [search, setSearch] = useState('')
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('all')

  const filteredModules = MODULES.map((m) => {
    const lessons = m.lessons.filter((l) => {
      const matchesSearch = l.title.toLowerCase().includes(search.toLowerCase()) || m.title.toLowerCase().includes(search.toLowerCase())
      const matchesDiff = selectedDifficulty === 'all' || l.difficulty === selectedDifficulty
      return matchesSearch && matchesDiff
    })
    return { ...m, lessons }
  }).filter((m) => m.lessons.length > 0)

  return (
    <div className="w-full flex flex-col flex-1 pb-16">
      <SystemDesignNav breadcrumbs={[{ title: 'Curriculum' }]} />

      <div className="mx-auto w-full max-w-6xl px-4 space-y-8">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20 mb-2">
            <BookOpen className="h-3.5 w-3.5" />
            <span>Structured Progression</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Complete System Design Curriculum
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-xl">
            14 progressive modules from networking fundamentals to high-scale viral media delivery.
          </p>
        </div>

        {/* Filters & Search */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/70 backdrop-blur-xl">
          <div className="relative w-full sm:w-80">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topics or failure modes..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto text-xs">
            {['all', 'beginner', 'intermediate', 'advanced'].map((diff) => (
              <button
                key={diff}
                type="button"
                onClick={() => setSelectedDifficulty(diff)}
                className={`px-3 py-1.5 rounded-lg font-bold capitalize transition-all ${
                  selectedDifficulty === diff
                    ? 'bg-teal-500 text-slate-950 shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {diff}
              </button>
            ))}
          </div>
        </div>

        {/* Modules List */}
        <div className="space-y-6">
          {filteredModules.map((mod) => (
            <div
              key={mod.slug}
              className="p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl shadow-sm"
            >
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4 mb-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {mod.title}
                  </h2>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {mod.lessons.length} lessons
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {mod.tagline}
                </p>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {mod.lessons.map((lesson) => (
                  <Link
                    key={lesson.slug}
                    to={`/system-design/${mod.slug}/${lesson.slug}`}
                    className="group p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 hover:border-teal-500/40 hover:bg-white dark:hover:bg-slate-800/80 transition-all flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                          lesson.difficulty === 'beginner'
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                            : lesson.difficulty === 'intermediate'
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                        }`}>
                          {lesson.difficulty}
                        </span>
                        {lesson.badge && (
                          <span className="text-[10px] text-slate-400 uppercase font-semibold">
                            • {lesson.badge}
                          </span>
                        )}
                        {lesson.isGoldStandard && (
                          <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 flex items-center gap-0.5">
                            <Sparkles className="h-3 w-3" /> Gold Standard
                          </span>
                        )}
                      </div>
                      <span className="font-bold text-slate-800 dark:text-slate-200 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                        {lesson.title}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-slate-400">
                      <span className="text-[11px] hidden sm:inline">{lesson.estimatedMinutes}m</span>
                      <ArrowRight className="h-4 w-4 group-hover:text-teal-500 transition-colors" />
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
