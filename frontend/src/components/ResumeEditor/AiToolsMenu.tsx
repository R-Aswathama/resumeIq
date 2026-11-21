import { useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  ChevronDown,
  FileSearch,
  FileText,
  Lock,
  Sparkles,
  Target,
  Wand2,
} from 'lucide-react'

export interface AiToolsMenuProps {
  onOpenTailoring: () => void
  onOpenReview: () => void
  onOpenVaultUpgrade: () => void
  onOpenCoverLetter: () => void
  guidanceActive?: boolean
  reviewActive?: boolean
  vaultUpgradeActive?: boolean
  hasSavedCoverLetter?: boolean
  isAuthenticated?: boolean
  disabled?: boolean
}

export default function AiToolsMenu({
  onOpenTailoring,
  onOpenReview,
  onOpenVaultUpgrade,
  onOpenCoverLetter,
  guidanceActive = false,
  reviewActive = false,
  vaultUpgradeActive = false,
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
      title: guidanceActive ? 'View ATS guidance' : 'Tailor to a job',
      description: guidanceActive
        ? 'Review active keyword matches and placement advice'
        : 'Tailor resume bullets and keywords to a specific job description',
      badge: guidanceActive ? 'Active' : undefined,
      onClick: () => handleAction(onOpenTailoring),
    },
    {
      id: 'review',
      icon: FileSearch,
      title: 'Review my resume',
      description: 'Comprehensive audit for impact, active voice, and formatting',
      badge: reviewActive ? 'Active' : undefined,
      onClick: () => handleAction(onOpenReview),
    },
    {
      id: 'upgrade-vault',
      icon: Wand2,
      title: 'Upgrade with Vault',
      description: 'Automatically weave metrics, scale, and math from your career notes',
      badge: vaultUpgradeActive ? 'Active' : undefined,
      highlight: true,
      onClick: () => handleAction(onOpenVaultUpgrade),
    },
    {
      id: 'cover-letter',
      icon: FileText,
      title: hasSavedCoverLetter ? 'Saved cover letter' : 'Cover letter generator',
      description: 'Draft or edit a tailored application letter matching this resume',
      badge: hasSavedCoverLetter ? 'Saved' : undefined,
      onClick: () => handleAction(onOpenCoverLetter),
    },
  ]

  return (
    <div ref={menuRef} className="relative inline-block text-left">
      <button
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="journey-btn-quiet no-underline inline-flex items-center gap-1.5 !font-semibold text-slate-700 dark:text-slate-200 hover:text-brand-600 dark:hover:text-brand-400 transition-[transform,color] duration-150 ease-out active:scale-[0.96]"
      >
        <Sparkles className="h-3.5 w-3.5 text-brand-500" aria-hidden="true" />
        <span>AI Tools</span>
        {(guidanceActive || reviewActive || vaultUpgradeActive || hasSavedCoverLetter) && (
          <span
            className="h-2 w-2 rounded-full bg-brand-500 ring-2 ring-white dark:ring-slate-900"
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
          className="absolute left-0 top-full z-50 mt-1.5 w-80 sm:w-96 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 shadow-2xl backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800/80 mb-1">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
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
                      ? 'bg-brand-50/60 dark:bg-brand-950/30 hover:bg-brand-100/70 dark:hover:bg-brand-900/40'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <div
                    className={`rounded-lg p-2 shrink-0 transition-colors ${
                      item.highlight
                        ? 'bg-brand-100 text-brand-600 dark:bg-brand-900/50 dark:text-brand-400'
                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 group-hover:bg-white dark:group-hover:bg-slate-700'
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
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 dark:bg-emerald-950/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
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
  )
}
