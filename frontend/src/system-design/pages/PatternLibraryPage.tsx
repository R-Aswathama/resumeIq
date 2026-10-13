import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Sparkles, Search, Copy, Check, Code, ShieldCheck, ArrowUpRight } from 'lucide-react'
import SystemDesignNav from '../components/SystemDesignNav'
import { PATTERNS } from '../data/patterns'

export default function PatternLibraryPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<string>('All')

  const categories = useMemo(() => {
    const cats = new Set(PATTERNS.map((p) => p.category))
    return ['All', ...Array.from(cats)]
  }, [])

  const filteredPatterns = useMemo(() => {
    return PATTERNS.filter((pattern) => {
      if (selectedCategory !== 'All' && pattern.category !== selectedCategory) {
        return false
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        return (
          pattern.title.toLowerCase().includes(q) ||
          pattern.problemSolved.toLowerCase().includes(q) ||
          pattern.mechanism.toLowerCase().includes(q) ||
          pattern.tradeoffs.toLowerCase().includes(q) ||
          pattern.category.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [searchQuery, selectedCategory])

  const copyCode = (id: string, code: string) => {
    navigator.clipboard.writeText(code)
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
      <SystemDesignNav breadcrumbs={[{ title: 'Pattern Library' }]} />

      <main className="mx-auto max-w-7xl px-4 sm:px-6">
        {/* Header Hero */}
        <div className="mb-10 text-center max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-teal-500/10 text-teal-600 dark:text-teal-400 border border-teal-500/20 mb-4">
            <Sparkles className="h-4 w-4" />
            <span>Production Architecture Catalog</span>
          </div>
          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight mb-4">
            Pattern <span className="text-teal-600 dark:text-teal-400">Library</span>
          </h1>
          <p className="text-slate-600 dark:text-slate-400 text-base sm:text-lg">
            Standard architectural building blocks used by high-scale production systems. Understand the problem, exact mechanism, implementation snippet, and engineering trade-offs.
          </p>
        </div>

        {/* Search & Filter Bar */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm mb-8">
          <div className="flex flex-col md:flex-row gap-4 items-center mb-3">
            <div className="relative flex-1 w-full">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search architectural patterns (e.g. 'single-flight', 'outbox', 'circuit breaker', 'jitter')..."
                className="w-full pl-11 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500/50"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold px-2 py-1 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800/80">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap transition-all ${
                  selectedCategory === cat
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Patterns List */}
        <div className="space-y-8">
          {filteredPatterns.map((pattern) => (
            <div
              key={pattern.id}
              id={pattern.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm transition-all hover:shadow-md"
            >
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-6">
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-teal-500/10 text-teal-700 dark:text-teal-400 border border-teal-500/20 uppercase tracking-wider">
                      {pattern.category}
                    </span>
                  </div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white">
                    {pattern.title}
                  </h2>
                </div>

                {/* Related failure modes */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-400">Solves:</span>
                  {pattern.relatedFailureModes.map((fm) => (
                    <Link
                      key={fm}
                      to={`/system-design/failure-modes`}
                      className="text-xs font-bold px-2 py-1 rounded-md bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20 hover:bg-rose-500/20 flex items-center gap-1"
                    >
                      <span>{fm}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </Link>
                  ))}
                </div>
              </div>

              {/* Core Content Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
                <div className="space-y-4">
                  {/* Problem Solved */}
                  <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-rose-500" /> Problem Solved
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {pattern.problemSolved}
                    </p>
                  </div>

                  {/* Mechanism */}
                  <div className="bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-teal-500" /> Architectural Mechanism
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {pattern.mechanism}
                    </p>
                  </div>

                  {/* Tradeoffs */}
                  <div className="bg-amber-500/5 dark:bg-amber-500/10 p-4 rounded-xl border border-amber-500/20">
                    <p className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider mb-1">
                      Engineering Trade-offs & Drawbacks
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {pattern.tradeoffs}
                    </p>
                  </div>
                </div>

                {/* Code Snippet Box */}
                {pattern.codeSnippet ? (
                  <div className="flex flex-col rounded-xl overflow-hidden border border-slate-800 bg-slate-950">
                    <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900 border-b border-slate-800 text-xs font-mono text-slate-400">
                      <span className="flex items-center gap-2">
                        <Code className="h-3.5 w-3.5 text-teal-400" /> Implementation Blueprint
                      </span>
                      <button
                        onClick={() => copyCode(pattern.id, pattern.codeSnippet!)}
                        className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-white transition-colors"
                      >
                        {copiedId === pattern.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            <span className="text-emerald-400">Copied!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="p-4 text-xs font-mono text-slate-200 overflow-x-auto leading-relaxed flex-1">
                      <code>{pattern.codeSnippet}</code>
                    </pre>
                  </div>
                ) : (
                  <div className="flex items-center justify-center p-8 rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-400">
                    System topology pattern (architectural coordination)
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
