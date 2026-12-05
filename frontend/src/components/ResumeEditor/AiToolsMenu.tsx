import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  FileText,
  Lock,
  Sparkles,
  Target,
} from 'lucide-react'

export interface AiToolsMenuProps {
  onOpenTailoring: () => void
  onOpenReview: () => void
  onOpenCoverLetter: () => void
  reviewInHeader?: boolean
  guidanceActive?: boolean
  reviewActive?: boolean
  hasSavedCoverLetter?: boolean
  isAuthenticated?: boolean
  disabled?: boolean
}

export default function AiToolsMenu({
  onOpenTailoring,
  onOpenReview,
  onOpenCoverLetter,
  reviewInHeader = false,
  guidanceActive = false,
  reviewActive = false,
  hasSavedCoverLetter = false,
  isAuthenticated = true,
  disabled = false,
}: AiToolsMenuProps) {
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }
    window.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const handleAction = (callback: () => void) => {
    setOpen(false)
    callback()
  }

  const items = [
    {
      id: 'tailor',
      icon: Target,
      shortLabel: guidanceActive ? 'ATS guidance' : 'Tailor to job',
      title: guidanceActive ? 'View ATS guidance' : 'Tailor to a job',
      description: guidanceActive
        ? 'Review active keyword matches and placement advice'
        : 'Tailor resume bullets and keywords to a specific job description using your Career Vault',
      active: guidanceActive,
      badge: guidanceActive ? 'Active' : undefined,
      onClick: () => handleAction(onOpenTailoring),
    },
    {
      id: 'review',
      icon: Sparkles,
      shortLabel: 'Review & upgrade',
      title: 'Review & upgrade',
      description: 'Audit impact, structure, and weave verified metrics from your Career Vault',
      active: reviewActive,
      badge: reviewActive ? 'Active' : undefined,
      highlight: true,
      onClick: () => handleAction(onOpenReview),
    },
    {
      id: 'cover-letter',
      icon: hasSavedCoverLetter ? CheckCircle2 : FileText,
      shortLabel: hasSavedCoverLetter ? 'Saved cover letter' : 'Cover letter',
      title: hasSavedCoverLetter ? 'Saved cover letter' : 'Cover letter generator',
      description: 'Draft or edit a tailored application letter matching this resume',
      active: hasSavedCoverLetter,
      saved: hasSavedCoverLetter,
      badge: hasSavedCoverLetter ? 'Saved' : undefined,
      onClick: () => handleAction(onOpenCoverLetter),
    },
  ].filter(item => !reviewInHeader || item.id !== 'review')

  const hasAnyActive = guidanceActive || reviewActive || hasSavedCoverLetter

  return (
    <div ref={menuRef} className="relative inline-flex items-center text-left">
      {/* Wide screens (xl+): direct segmented AI toolbar */}
      <div
        role="group"
        aria-label="AI resume tools"
        className={`${reviewInHeader ? 'hidden' : 'hidden xl:inline-flex'} items-center gap-0.5 rounded-xl border border-slate-200/90 dark:border-zinc-700/80 bg-slate-50/90 dark:bg-zinc-800/60 p-0.5`}
      >
        {items.map((item) => {
          const Icon = item.icon
          const buttonStyle = item.saved
            ? 'bg-white dark:bg-zinc-900 text-emerald-700 dark:text-zinc-300 shadow-xs font-semibold'
            : item.active
              ? 'bg-white dark:bg-zinc-900 text-brand-700 dark:text-zinc-300 shadow-xs font-semibold'
              : item.highlight
                ? 'text-brand-700 dark:text-zinc-300 hover:bg-white dark:hover:bg-zinc-900 hover:shadow-xs font-semibold'
                : 'text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-zinc-900 hover:text-slate-950 dark:hover:text-white font-medium'

          return (
            <button
              key={item.id}
              type="button"
              disabled={disabled}
              title={item.description}
              onClick={item.onClick}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs whitespace-nowrap transition-[background-color,color,transform,box-shadow] duration-150 ease-out active:scale-[0.97] cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 ${buttonStyle}`}
            >
              {!isAuthenticated && <Lock className="h-3 w-3 text-slate-400 shrink-0" aria-hidden="true" />}
              <Icon
                className={`h-3.5 w-3.5 shrink-0 ${
                  item.saved
                    ? 'text-emerald-600 dark:text-zinc-300'
                    : item.highlight || item.active
                      ? 'text-brand-600 dark:text-zinc-300'
                      : 'text-slate-500 dark:text-zinc-400'
                }`}
                aria-hidden="true"
              />
              <span>{item.shortLabel}</span>
              {item.active && !item.saved && (
                <span
                  className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0"
                  aria-hidden="true"
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Compact screens (< xl): single AI Tools dropdown */}
      <div className={reviewInHeader ? 'relative' : 'relative xl:hidden'}>
        <button
          type="button"
          disabled={disabled}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
          className="journey-btn-quiet !min-h-8 !py-1 !px-2.5 text-xs no-underline inline-flex items-center gap-1.5 !font-semibold text-slate-700 dark:text-zinc-200 hover:text-brand-600 dark:hover:text-zinc-300 transition-[transform,color] duration-150 ease-out active:scale-[0.96]"
        >
          <Sparkles className="h-3.5 w-3.5 text-brand-500 dark:text-zinc-300" aria-hidden="true" />
          <span>AI Tools</span>
          {hasAnyActive && (
            <span
              className="h-2 w-2 rounded-full bg-brand-500 dark:bg-zinc-400 ring-2 ring-white dark:ring-zinc-900"
              title="Active AI enhancements available"
            />
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
              open ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {open && (
          <div
            role="menu"
            aria-label="AI resume tools"
            className="absolute right-0 top-full z-50 mt-1.5 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-2 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="px-3 py-2 border-b border-slate-100 dark:border-zinc-800/80 mb-1">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                AI Assistants
              </p>
            </div>

            <div className="space-y-1">
              {items.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={item.onClick}
                    className={`w-full flex items-start gap-3 rounded-xl p-2.5 text-left transition-[background-color,transform] duration-150 ease-out active:scale-[0.98] cursor-pointer group ${
                      item.highlight
                        ? 'bg-brand-50/60 dark:bg-zinc-900 hover:bg-brand-100/70 dark:hover:bg-zinc-700'
                        : 'hover:bg-slate-100 dark:hover:bg-zinc-800/60'
                    }`}
                  >
                    <div
                      className={`rounded-lg p-2 shrink-0 transition-colors ${
                        item.highlight
                          ? 'bg-brand-100 text-brand-600 dark:bg-zinc-800 dark:text-zinc-300'
                          : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300 group-hover:bg-white dark:group-hover:bg-zinc-700'
                      }`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          {!isAuthenticated && <Lock className="h-3 w-3 text-slate-400" aria-hidden="true" />}
                          {item.title}
                        </span>
                        {item.badge && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-zinc-300">
                            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400 line-clamp-2 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
