import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Archive,

  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  FileText,
  Lightbulb,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Save,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { getCareerVault, updateCareerVault } from '../../api/client'

interface CareerVaultModalProps {
  open: boolean
  onClose: () => void
  onUpgradeWithVault?: () => void
  onVaultUpdated?: (hasContent: boolean) => void
}

const TEMPLATES = [
  {
    label: '+ Project Impact',
    template: `\n\n• [Project Name] ([Role/Team], [Year]):
  - Problem: [What bottleneck, scalability limit, or customer pain point existed?]
  - Ownership: Personally owned system architecture, implementation, and cross-team rollout.
  - Engineering Complexity: [Distributed consensus / streaming pipeline / schema redesign / async queues].
  - Quantifiable Impact: Improved throughput from X to Y QPS (+Z%), reduced p99 latency from A to B ms (-C%), and saved $D in annual cloud spend.`,
  },
  {
    label: '+ Incident & MTTR',
    template: `\n\n• [Incident Response & Resilience] ([Date/Severity]):
  - Incident: Diagnosed and mitigated [Sev1/Sev2] outage affecting [service / customer workflows].
  - Root Cause & Action: Authored RCA, isolated [race condition / connection pool starvation / memory leak].
  - Mitigations: Built automated circuit-breakers and retry policies, reducing MTTR from 45 min to under 4 min (-91%).`,
  },
  {
    label: '+ Metrics & Scale',
    template: `\n\n• [Key Metric Highlights]:
  - Scale: Serves [X] million daily active users / processes [Y] billion events/day.
  - Latency: Dropped p95/p99 latency from [A]ms to [B]ms across [Z] microservices.
  - Cost: Re-architected infrastructure to cut cloud infrastructure spend by [$C]/year.
  - Reliability: Maintained 99.99% uptime SLA across [Region/Services].`,
  },
  {
    label: '+ Performance Review',
    template: `\n\n• [Performance Review / Promotion]:
  - Promoted to [Level/Title] in [Year] for [key initiative/leadership impact].
  - Management Feedback: Commended for high technical bar, mentorship of [N] junior engineers, and driving system resilience.`,
  },
]

export default function CareerVaultModal({
  open,
  onClose,
  onUpgradeWithVault,
  onVaultUpdated,
}: CareerVaultModalProps) {
  const [content, setContent] = useState('')
  const [initialContent, setInitialContent] = useState('')
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [showTips, setShowTips] = useState(false)
  const [isMaximized, setIsMaximized] = useState(false)
  const [fontMono, setFontMono] = useState(false)
  const [copied, setCopied] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearch, setShowSearch] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setErrorMessage(null)
    setSavedSuccess(false)
    setSearchQuery('')
    setShowSearch(false)

    getCareerVault()
      .then((vault) => {
        if (cancelled) return
        const raw = vault.raw_content || ''
        setContent(raw)
        setInitialContent(raw)
        setLastUpdated(vault.updated_at)
        // If vault is completely empty, expand guidance by default; otherwise keep it collapsed to maximize editor room
        setShowTips(raw.trim().length === 0)
        onVaultUpdated?.(Boolean(raw && raw.trim().length > 0))
      })
      .catch((err) => {
        if (cancelled) return
        setErrorMessage(err instanceof Error ? err.message : 'Could not load career vault.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, onVaultUpdated])

  // Keyboard shortcuts (Cmd+S / Ctrl+S to save, Escape to exit)
  useEffect(() => {
    if (!open) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        handleSave()
      } else if (e.key === 'Escape') {
        if (showSearch) {
          setShowSearch(false)
        } else if (isMaximized) {
          setIsMaximized(false)
        } else {
          onClose()
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, isMaximized, showSearch, content])

  if (!open) return null

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0
  const charCount = content.length
  const isDirty = content !== initialContent

  const matchCount = searchQuery.trim()
    ? (content.match(new RegExp(searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')) || []).length
    : 0


  async function handleSave(): Promise<boolean> {
    setSaving(true)
    setErrorMessage(null)
    setSavedSuccess(false)

    try {
      const updated = await updateCareerVault(content)
      setInitialContent(content)
      setLastUpdated(updated.updated_at)
      setSavedSuccess(true)
      onVaultUpdated?.(Boolean(updated.raw_content && updated.raw_content.trim().length > 0))
      setTimeout(() => setSavedSuccess(false), 3000)
      return true
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to save career vault.')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function handleSaveAndUpgrade() {
    const success = await handleSave()
    if (success) {
      onUpgradeWithVault?.()
    }
  }

  const handleCopyAll = async () => {
    if (!content) return
    try {
      await navigator.clipboard.writeText(content)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // ignore clipboard permission error
    }
  }

  const handleInsertTemplate = (snippet: string) => {
    const textarea = textareaRef.current
    if (!textarea) {
      setContent((prev) => prev + snippet)
      return
    }

    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const before = content.substring(0, start)
    const after = content.substring(end)
    const updated = before + snippet + after
    setContent(updated)

    setTimeout(() => {
      textarea.focus()
      const newCursor = start + snippet.length
      textarea.setSelectionRange(newCursor, newCursor)
    }, 0)
  }

  const modalNode = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-5 md:p-8 bg-black/75 backdrop-blur-md overflow-hidden animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose()
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="career-vault-title"
        className={`flex flex-col w-full rounded-2xl sm:rounded-3xl border border-slate-300/80 dark:border-slate-700/80 bg-surface shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)] ring-1 ring-black/5 dark:ring-white/10 overflow-hidden transition-all duration-200 ${
          isMaximized
            ? 'fixed inset-2 sm:inset-4 z-[9999] h-[calc(100vh-1rem)] sm:h-[calc(100vh-2rem)] max-w-none'
            : 'h-[82vh] max-h-[760px] min-h-[460px] max-w-3xl lg:max-w-4xl'
        }`}
      >

        {/* Header - Strictly shrink-0 so it NEVER scrolls off screen */}
        <div className="flex shrink-0 items-center justify-between border-b border-border-theme px-5 py-3.5 sm:px-6 bg-surface-elevated/70 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500/20 to-indigo-500/20 text-brand-600 dark:text-brand-400 border border-brand-500/30 shadow-sm">
              <Archive className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="career-vault-title" className="text-base sm:text-lg font-bold text-content-primary truncate">
                  Career Vault: Master History & Brag Sheet
                </h2>
              </div>
              <p className="text-xs text-content-muted truncate">
                Drop raw metrics, latency numbers, and project wins. Persistent across all resume variants.
              </p>
            </div>

          </div>

          {/* Header Action Controls */}
          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 ml-3">
            {/* Search Toggle */}
            <button
              type="button"
              onClick={() => {
                setShowSearch(!showSearch)
                if (showSearch) setSearchQuery('')
              }}
              title="Search notes"
              className={`p-2 rounded-lg border transition ${
                showSearch
                  ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-400'
                  : 'border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Font Toggle */}
            <button
              type="button"
              onClick={() => setFontMono(!fontMono)}
              title={fontMono ? 'Switch to Proportional (Sans) font' : 'Switch to Monospace font'}
              className="px-2.5 py-1.5 rounded-lg border border-border-theme bg-surface-subtle text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary transition"
            >
              {fontMono ? 'Mono' : 'Sans'}
            </button>

            {/* Copy All */}
            <button
              type="button"
              onClick={handleCopyAll}
              disabled={!content}
              title="Copy entire vault to clipboard"
              className="p-2 rounded-lg border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary transition disabled:opacity-40"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
            </button>

            {/* Fullscreen / Maximize Toggle */}
            <button
              type="button"
              onClick={() => setIsMaximized(!isMaximized)}
              title={isMaximized ? 'Restore normal size' : 'Expand full screen'}
              className="p-2 rounded-lg border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary transition hidden sm:grid place-items-center"
            >
              {isMaximized ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              title="Close (Esc)"
              className="grid h-8 w-8 sm:h-9 sm:w-9 place-items-center rounded-lg border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary transition"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search Bar Sub-header (when active) */}
        {showSearch && (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-theme px-5 py-2.5 bg-surface-subtle">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <Search className="h-4 w-4 text-content-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find in vault notes..."
                autoFocus
                className="w-full bg-transparent text-sm text-content-primary placeholder:text-content-muted/60 focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-3 text-xs">
              {searchQuery.trim() && (
                <span className="text-content-muted">
                  {matchCount === 0 ? 'No matches' : `${matchCount} ${matchCount === 1 ? 'match' : 'matches'}`}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setShowSearch(false)
                }}
                className="text-content-muted hover:text-content-primary"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Modal Body - Strictly flex-1 min-h-0 so textarea fills exact room */}
        <div className="flex-1 min-h-0 flex flex-col p-4 sm:p-5 md:p-6 gap-3 overflow-hidden bg-surface">
          {/* Helpful Guidance Toggle Bar */}
          <div className="shrink-0 rounded-xl border border-border-theme bg-surface-subtle/70 transition overflow-hidden">
            <div className="flex items-center justify-between p-2.5 sm:px-3 text-xs">
              <button
                type="button"
                onClick={() => setShowTips(!showTips)}
                className="flex items-center gap-2 font-medium text-content-primary hover:text-brand-500 transition text-left"
              >
                <Lightbulb className="h-4 w-4 text-amber-500 shrink-0" />
                <span>Writing Tips & Metrics Framework</span>
                {showTips ? <ChevronUp className="h-3.5 w-3.5 text-content-muted" /> : <ChevronDown className="h-3.5 w-3.5 text-content-muted" />}
              </button>

              <div className="hidden md:flex items-center gap-1.5 overflow-x-auto py-0.5">
                <span className="text-[11px] text-content-muted mr-1">Quick insert:</span>
                {TEMPLATES.map((tmpl) => (
                  <button
                    key={tmpl.label}
                    type="button"
                    onClick={() => handleInsertTemplate(tmpl.template)}
                    className="rounded-lg border border-border-theme bg-surface px-2 py-0.5 text-[11px] font-medium text-content-secondary hover:border-brand-500/50 hover:bg-brand-500/10 hover:text-brand-600 dark:hover:text-brand-400 transition"
                  >
                    {tmpl.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Expandable Tips Panel */}
            {showTips && (
              <div className="border-t border-border-theme p-3 text-xs bg-surface/50">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-content-secondary">
                  <div className="p-2.5 rounded-lg border border-border-theme bg-surface-subtle/50">
                    <span className="font-semibold text-content-primary block mb-1">📊 Quantifiable Math</span>
                    <p className="text-[11px] leading-relaxed text-content-muted">QPS, DAU/MAU, latency drops (ms), $ revenue or cloud savings, % improvements.</p>
                  </div>
                  <div className="p-2.5 rounded-lg border border-border-theme bg-surface-subtle/50">
                    <span className="font-semibold text-content-primary block mb-1">🏗️ Architecture & Scale</span>
                    <p className="text-[11px] leading-relaxed text-content-muted">Design choices, trade-offs, technologies used (Kafka, Postgres, Go, React, Kubernetes).</p>
                  </div>
                  <div className="p-2.5 rounded-lg border border-border-theme bg-surface-subtle/50">
                    <span className="font-semibold text-content-primary block mb-1">🛡️ Incidents & Ownership</span>
                    <p className="text-[11px] leading-relaxed text-content-muted">Sev1/Sev2 mitigations, post-mortems, MTTR reduction, reliability guardrails.</p>
                  </div>
                  <div className="p-2.5 rounded-lg border border-border-theme bg-surface-subtle/50">
                    <span className="font-semibold text-content-primary block mb-1">⭐ Performance Reviews</span>
                    <p className="text-[11px] leading-relaxed text-content-muted">Manager feedback, promotions, peer commendations, leadership accomplishments.</p>
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-1.5 md:hidden">
                  <span className="text-[11px] text-content-muted mr-1">Insert template:</span>
                  {TEMPLATES.map((tmpl) => (
                    <button
                      key={tmpl.label}
                      type="button"
                      onClick={() => handleInsertTemplate(tmpl.template)}
                      className="rounded-lg border border-border-theme bg-surface px-2 py-0.5 text-[11px] font-medium text-content-secondary hover:bg-surface-hover"
                    >
                      {tmpl.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Feedback & Error states */}
          {errorMessage && (
            <div className="shrink-0 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400">
              {errorMessage}
            </div>
          )}

          {/* Text Area Container - Fills all available vertical space inside flex-1 */}
          <div className="relative flex-1 min-h-0 flex flex-col rounded-xl border border-border-theme-strong bg-surface-subtle focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 transition overflow-hidden">
            {loading ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-content-muted">
                <LoaderCircle className="h-6 w-6 animate-spin text-brand-500" />
                <span className="text-xs">Loading career vault...</span>
              </div>
            ) : (
              <textarea
                ref={textareaRef}
                id="career-vault-input"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder={`Paste your complete career history, performance reviews, and brag sheets here...

Example notes:
• Microsoft (2022-2025):
  - Rewrote indexing pipeline in Go, dropping search p99 latency from 850ms to 90ms (-45%) across 2.4M daily queries.
  - Migrated 14 microservices to Kubernetes, saving $120k annually in cloud infrastructure.
  - Promoted to Senior Engineer in 2024 for architecting real-time streaming pipeline.

• Side Projects & Incidents:
  - Mitigated critical Sev-1 authentication outage; introduced distributed circuit-breakers cutting MTTR to 3 mins.
  - Built full-stack AI image generator with 35k active signups in first month.`}
                className={`w-full h-full flex-1 min-h-0 p-4 bg-transparent resize-none focus:outline-none text-content-primary placeholder:text-content-muted/60 leading-relaxed overflow-y-auto ${
                  fontMono ? 'font-mono text-xs sm:text-[13px]' : 'font-sans text-sm'
                }`}
              />
            )}
          </div>
        </div>

        {/* Modal Footer - Strictly shrink-0, pinned at bottom */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border-theme px-5 py-3.5 sm:px-6 bg-surface-subtle/50">
          {/* Status & Counts */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs text-content-muted">
            <span className="inline-flex items-center gap-1 font-medium text-content-secondary">
              <FileText className="h-3.5 w-3.5 text-content-muted" />
              {wordCount} {wordCount === 1 ? 'word' : 'words'}
            </span>
            <span>•</span>
            <span>{charCount.toLocaleString()} characters</span>

            {isDirty ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
                Unsaved changes
              </span>
            ) : savedSuccess ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 animate-fade-in">
                <Check className="h-3 w-3" /> Vault saved securely!
              </span>
            ) : lastUpdated ? (
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-content-muted">
                <Clock className="h-3 w-3" />
                Saved {new Date(lastUpdated).toLocaleDateString()} at {new Date(lastUpdated).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            ) : null}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2">
            <span className="hidden lg:inline-block text-[11px] text-content-muted mr-1">
              <kbd className="px-1.5 py-0.5 rounded border border-border-theme bg-surface font-mono text-[10px]">⌘S</kbd> to save
            </span>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-border-theme bg-surface px-4 py-2 text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary transition"
            >
              Close
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-500/30 bg-surface px-4 py-2 text-sm font-semibold text-brand-600 dark:text-brand-400 hover:bg-brand-500/10 transition disabled:opacity-50"
            >
              {saving ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>Save Vault</span>
                </>
              )}
            </button>

            {onUpgradeWithVault && (
              <button
                type="button"
                onClick={handleSaveAndUpgrade}
                disabled={saving || loading || !content.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-700 hover:to-indigo-700 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:shadow transition disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>Upgrade Resume with Vault</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )

  return typeof document !== 'undefined'
    ? createPortal(modalNode, document.body)
    : modalNode
}


