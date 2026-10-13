import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { ShieldAlert, Search, ArrowRight, Zap, AlertTriangle, Layers, Filter } from 'lucide-react'
import SystemDesignNav from '../components/SystemDesignNav'
import { FAILURE_MODES } from '../data/failureModes'

const QUICK_SYMPTOMS = [
  'Database CPU spikes to 100%',
  'Payment happened twice',
  'Follower timeline delay',
  'Downstream service cannot recover',
  'User sees old data after save',
  'Kafka partition stuck',
]

const CATEGORIES = ['All', 'Scaling', 'Consistency', 'Concurrency', 'Reliability', 'Transactions', 'Messaging'] as const

export default function FailureModeExplorerPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [selectedSeverity, setSelectedSeverity] = useState<string>('All')

  const filteredModes = useMemo(() => {
    return FAILURE_MODES.filter((mode) => {
      // Category filter
      if (selectedCategory !== 'All' && mode.category !== selectedCategory) {
        return false
      }
      // Severity filter
      if (selectedSeverity !== 'All' && mode.severity !== selectedSeverity) {
        return false
      }
      // Text query search across symptoms, title, root cause, trigger
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchesTitle = mode.title.toLowerCase().includes(q)
        const matchesRoot = mode.rootCause.toLowerCase().includes(q)
        const matchesTrigger = mode.triggerExample.toLowerCase().includes(q)
        const matchesPattern = mode.standardPattern.toLowerCase().includes(q)
        const matchesSymptoms = mode.symptoms.some((s) => s.toLowerCase().includes(q))
        return matchesTitle || matchesRoot || matchesTrigger || matchesPattern || matchesSymptoms
      }
      return true
    })
  }, [searchQuery, selectedCategory, selectedSeverity])

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
      <SystemDesignNav breadcrumbs={[{ title: 'Failure Mode Explorer' }]} />

      <main className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header Hero */}
        <div className="mb-10 text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 mb-4">
            <ShieldAlert className="h-4 w-4" />
            <span>Symptom-First Incident Discovery</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight mb-4">
            Failure Mode <span className="text-rose-600 dark:text-rose-400">Explorer</span>
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-base sm:text-lg">
            Systems don&apos;t fail randomly—they fail in predictable patterns. Enter the symptom you observed in production or during an interview, and discover the underlying distributed systems breakdown.
          </p>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm mb-8">
          <div className="flex flex-col md:flex-row gap-4 items-center mb-4">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search symptoms (e.g. 'CPU 100%', 'duplicate payment', 'out of sync', 'slow write')..."
                className="w-full pl-11 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/50"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Severity Filter */}
            <div className="flex items-center gap-2 w-full md:w-auto">
              <Filter className="h-4 w-4 text-slate-400" />
              <span className="text-xs font-semibold text-slate-500">Severity:</span>
              <select
                value={selectedSeverity}
                onChange={(e) => setSelectedSeverity(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-rose-500/50"
              >
                <option value="All">All Severities</option>
                <option value="critical">Critical (Outage)</option>
                <option value="high">High (Data Loss/Skew)</option>
                <option value="medium">Medium (Lag/Stale)</option>
              </select>
            </div>
          </div>

          {/* Quick Symptom Chips */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <span className="text-xs font-bold text-slate-400 flex items-center gap-1">
              <Zap className="h-3 w-3 text-amber-500" /> Quick Symptoms:
            </span>
            {QUICK_SYMPTOMS.map((sym) => (
              <button
                key={sym}
                onClick={() => setSearchQuery(sym)}
                className="text-xs px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition-colors"
              >
                {sym}
              </button>
            ))}
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pt-4 mt-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  selectedCategory === cat
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Results Count */}
        <div className="flex items-center justify-between mb-6 px-1">
          <p className="text-xs font-semibold text-slate-500">
            Found <span className="font-bold text-slate-900 dark:text-white">{filteredModes.length}</span> failure mode{filteredModes.length === 1 ? '' : 's'}
          </p>
          {(searchQuery || selectedCategory !== 'All' || selectedSeverity !== 'All') && (
            <button
              onClick={() => {
                setSearchQuery('')
                setSelectedCategory('All')
                setSelectedSeverity('All')
              }}
              className="text-xs text-rose-600 dark:text-rose-400 hover:underline font-bold"
            >
              Reset all filters
            </button>
          )}
        </div>

        {/* Failure Modes Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredModes.map((mode) => {
            const isCritical = mode.severity === 'critical'
            const isHigh = mode.severity === 'high'

            return (
              <div
                key={mode.id}
                className="group relative flex flex-col justify-between bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-400/50 dark:hover:border-rose-500/50 rounded-2xl p-6 transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5"
              >
                <div>
                  {/* Category and Severity Badges */}
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                      {mode.category}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1 ${
                        isCritical
                          ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                          : isHigh
                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20'
                          : 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20'
                      }`}
                    >
                      <AlertTriangle className="h-3 w-3" />
                      {mode.severity}
                    </span>
                  </div>

                  {/* Title */}
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white group-hover:text-rose-600 dark:group-hover:text-rose-400 transition-colors mb-2">
                    {mode.title}
                  </h2>

                  {/* Symptoms List */}
                  <div className="mb-4">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                      Symptoms in Production:
                    </p>
                    <ul className="space-y-1">
                      {mode.symptoms.map((sym, idx) => (
                        <li key={idx} className="text-xs text-slate-600 dark:text-slate-300 flex items-start gap-1.5">
                          <span className="text-rose-500 font-bold mt-0.5">•</span>
                          <span>{sym}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Root Cause Preview */}
                  <div className="mb-4 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-100 dark:border-slate-800">
                    <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Root Cause:
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3">
                      {mode.rootCause}
                    </p>
                  </div>

                  {/* Standard Pattern Mitigation */}
                  <div className="mb-6">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Architectural Mitigation:
                    </p>
                    <p className="text-xs font-semibold text-teal-600 dark:text-teal-400">
                      {mode.standardPattern}
                    </p>
                  </div>
                </div>

                {/* Footer Action */}
                <Link
                  to={mode.lessonPath}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold transition-colors"
                >
                  <span>Study Breakdown & Fix</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </Link>
              </div>
            )
          })}
        </div>

        {/* Empty State */}
        {filteredModes.length === 0 && (
          <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8">
            <Layers className="h-10 w-10 text-slate-400 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">No failure modes matched your query</h3>
            <p className="text-xs text-slate-500 mb-4">Try searching for broader keywords like &quot;cache&quot;, &quot;DB&quot;, &quot;retry&quot;, or &quot;write&quot;.</p>
            <button
              onClick={() => {
                setSearchQuery('')
                setSelectedCategory('All')
                setSelectedSeverity('All')
              }}
              className="px-4 py-2 rounded-xl bg-rose-500 text-white text-xs font-bold"
            >
              Clear All Filters
            </button>
          </div>
        )}
      </main>
    </div>
  )
}
