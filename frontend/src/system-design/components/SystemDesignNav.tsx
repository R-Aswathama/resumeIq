import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { BookOpen, Compass, Layers, ShieldAlert, Sparkles, Terminal, CheckCircle } from 'lucide-react'

interface SystemDesignNavProps {
  breadcrumbs?: { title: string; path?: string }[]
}

const TABS = [
  { label: 'Overview', path: '/system-design', icon: Compass },
  { label: 'Curriculum', path: '/system-design/learn', icon: BookOpen },
  { label: 'Failure Modes', path: '/system-design/failure-modes', icon: ShieldAlert },
  { label: 'Patterns', path: '/system-design/patterns', icon: Sparkles },
  { label: 'Case Studies', path: '/system-design/case-studies', icon: Layers },
  { label: 'Labs', path: '/system-design/labs', icon: Terminal },
]

export default function SystemDesignNav({ breadcrumbs }: SystemDesignNavProps) {
  const location = useLocation()
  const [completedCount, setCompletedCount] = useState(0)

  useEffect(() => {
    try {
      const stored = localStorage.getItem('system-design-progress')
      if (stored) {
        const parsed = JSON.parse(stored)
        setCompletedCount(Array.isArray(parsed.completedLessons) ? parsed.completedLessons.length : 0)
      }
    } catch {
      // Ignore storage errors
    }
  }, [location.pathname])

  return (
    <div className="w-full border-b border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-950/70 backdrop-blur-xl mb-6">
      <div className="mx-auto max-w-7xl px-4 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Breadcrumb Navigation */}
        <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 overflow-x-auto whitespace-nowrap py-1">
          <Link to="/system-design" className="font-bold text-teal-600 dark:text-teal-400 hover:underline">
            System Design
          </Link>
          {breadcrumbs?.map((crumb, idx) => (
            <span key={crumb.title} className="flex items-center gap-1.5">
              <span className="text-slate-300 dark:text-slate-600">/</span>
              {crumb.path && idx < breadcrumbs.length - 1 ? (
                <Link to={crumb.path} className="hover:text-slate-900 dark:hover:text-white transition-colors">
                  {crumb.title}
                </Link>
              ) : (
                <span className="font-semibold text-slate-900 dark:text-slate-100">{crumb.title}</span>
              )}
            </span>
          ))}
        </nav>

        {/* Learning Sub-Tabs & Progress */}
        <div className="flex items-center gap-3 overflow-x-auto py-1">
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-xl text-xs font-semibold">
            {TABS.map((tab) => {
              const Icon = tab.icon
              const isActive = location.pathname === tab.path || (tab.path !== '/system-design' && location.pathname.startsWith(tab.path))

              return (
                <Link
                  key={tab.path}
                  to={tab.path}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
                    isActive
                      ? 'bg-white dark:bg-slate-800 text-teal-600 dark:text-teal-400 shadow-sm font-bold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </Link>
              )
            })}
          </div>

          {/* Progress Indicator */}
          <div className="hidden lg:flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300 px-3 py-1.5 rounded-xl bg-teal-500/10 dark:bg-teal-950/40 border border-teal-500/20">
            <CheckCircle className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            <span>{completedCount} Completed</span>
          </div>
        </div>
      </div>
    </div>
  )
}
