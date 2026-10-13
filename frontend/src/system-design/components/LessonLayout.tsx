import { useState, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BookOpen, Check, ChevronDown, ChevronRight, Menu, X, Sparkles } from 'lucide-react'
import { MODULES } from '../data/modules'
import SystemDesignNav from './SystemDesignNav'

interface LessonLayoutProps {
  currentModuleSlug: string
  currentLessonSlug: string
  breadcrumbs: { title: string; path?: string }[]
  toc: { id: string; label: string }[]
  children: React.ReactNode
}

export default function LessonLayout({
  currentModuleSlug,
  currentLessonSlug,
  breadcrumbs,
  toc,
  children,
}: LessonLayoutProps) {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [expandedModules, setExpandedModules] = useState<Record<string, boolean>>({
    [currentModuleSlug]: true,
  })
  const [completedLessons, setCompletedLessons] = useState<string[]>([])
  const location = useLocation()

  useEffect(() => {
    try {
      const stored = localStorage.getItem('system-design-progress')
      if (stored) {
        const parsed = JSON.parse(stored)
        setCompletedLessons(parsed.completedLessons || [])
      }
    } catch {
      // Ignore storage errors
    }
  }, [location.pathname])

  const toggleModule = (slug: string) => {
    setExpandedModules((prev) => ({ ...prev, [slug]: !prev[slug] }))
  }

  const toggleCompleted = (slug: string) => {
    try {
      const stored = localStorage.getItem('system-design-progress')
      const parsed = stored ? JSON.parse(stored) : { completedLessons: [], bookmarkedLessons: [], quizScores: {} }
      const exists = parsed.completedLessons.includes(slug)
      const next = exists
        ? parsed.completedLessons.filter((s: string) => s !== slug)
        : [...parsed.completedLessons, slug]
      parsed.completedLessons = next
      localStorage.setItem('system-design-progress', JSON.stringify(parsed))
      setCompletedLessons(next)
    } catch {
      // Ignore storage errors
    }
  }

  return (
    <div className="w-full flex flex-col flex-1 pb-16">
      <SystemDesignNav breadcrumbs={breadcrumbs} />

      {/* Mobile Sidebar Toggle Bar */}
      <div className="lg:hidden mx-auto w-full max-w-7xl px-4 mb-4 flex items-center justify-between">
        <button
          type="button"
          onClick={() => setMobileDrawerOpen(true)}
          className="flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 text-xs font-bold text-slate-700 dark:text-slate-300 shadow-sm"
        >
          <Menu className="h-4 w-4" />
          <span>Course Outline</span>
        </button>

        <span className="text-xs font-semibold text-teal-600 dark:text-teal-400">
          {completedLessons.length} of 42 Done
        </span>
      </div>

      <div className="mx-auto w-full max-w-7xl px-4 grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)_220px] gap-8 items-start">
        {/* Left Sidebar: Course Outline Navigation */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-slate-950 p-5 shadow-2xl lg:shadow-none lg:p-0 lg:static lg:block lg:w-full border-r lg:border-r-0 border-slate-200 dark:border-slate-800 transition-transform duration-300 overflow-y-auto max-h-screen lg:max-h-[calc(100vh-8rem)] lg:sticky lg:top-20 ${
            mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
        >
          {/* Mobile Drawer Header */}
          <div className="lg:hidden flex items-center justify-between pb-4 mb-4 border-b border-slate-200 dark:border-slate-800">
            <span className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-teal-500" />
              <span>Course Outline</span>
            </span>
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2 px-2">
              Modules & Lessons
            </div>

            {MODULES.map((mod) => {
              const isExpanded = Boolean(expandedModules[mod.slug])
              const isCurrentModule = mod.slug === currentModuleSlug

              return (
                <div key={mod.slug} className="rounded-xl border border-slate-200/70 dark:border-slate-800/80 overflow-hidden bg-slate-50/50 dark:bg-slate-900/40">
                  <button
                    type="button"
                    onClick={() => toggleModule(mod.slug)}
                    className={`w-full flex items-center justify-between p-3 text-left transition-colors ${
                      isCurrentModule
                        ? 'bg-teal-500/10 text-teal-800 dark:text-teal-200 font-bold'
                        : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/60 font-semibold'
                    }`}
                  >
                    <span className="text-xs truncate">{mod.title}</span>
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
                    )}
                  </button>

                  {isExpanded && (
                    <div className="p-1.5 space-y-0.5 border-t border-slate-200/60 dark:border-slate-800/60 bg-white/60 dark:bg-slate-950/40">
                      {mod.lessons.map((lesson) => {
                        const isCurrentLesson = lesson.slug === currentLessonSlug
                        const isDone = completedLessons.includes(lesson.slug)

                        return (
                          <div
                            key={lesson.slug}
                            className={`group flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                              isCurrentLesson
                                ? 'bg-teal-500/15 text-teal-700 dark:text-teal-300 font-bold'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-900'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation()
                                toggleCompleted(lesson.slug)
                              }}
                              className={`h-4 w-4 shrink-0 rounded border flex items-center justify-center transition-colors ${
                                isDone
                                  ? 'bg-teal-500 border-teal-500 text-white'
                                  : 'border-slate-300 dark:border-slate-700 hover:border-teal-500'
                              }`}
                              title={isDone ? 'Mark as incomplete' : 'Mark as complete'}
                            >
                              {isDone && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                            </button>

                            <Link
                              to={`/system-design/${mod.slug}/${lesson.slug}`}
                              onClick={() => setMobileDrawerOpen(false)}
                              className="flex-1 truncate"
                            >
                              {lesson.title}
                            </Link>

                            {lesson.isGoldStandard && (
                              <span className="h-1.5 w-1.5 rounded-full bg-teal-500" title="Gold Standard Lesson" />
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </aside>

        {/* Center Main Pane */}
        <main className="min-w-0 flex-1">{children}</main>

        {/* Right Sticky Table of Contents */}
        <aside className="hidden lg:block sticky top-20 max-h-[calc(100vh-8rem)] overflow-y-auto pl-2 border-l border-slate-200/60 dark:border-slate-800/60 text-xs">
          <div className="font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-3 flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-teal-500" />
            <span>On This Page</span>
          </div>

          <nav className="space-y-1">
            {toc.map((item) => (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="block py-1 text-slate-500 hover:text-teal-600 dark:text-slate-400 dark:hover:text-teal-400 transition-colors truncate"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </aside>
      </div>
    </div>
  )
}
