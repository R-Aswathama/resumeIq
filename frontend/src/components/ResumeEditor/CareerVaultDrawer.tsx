import { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, Check, Copy, ExternalLink, Plus, RefreshCw, Search, Sparkles, X } from 'lucide-react'
import { getCareerVault } from '../../api/client'
import type { StructuredResume, VaultRecord } from '../../types'
import type { EditorTab } from './types'
import { extractVaultSnippets, type VaultSectionCategory, type VaultSnippet } from './vaultOutline'

export interface VaultInsertTarget {
  section: EditorTab
  entryId?: string
  label: string
}

export interface CareerVaultDrawerProps {
  open: boolean
  activeTab: EditorTab
  document: StructuredResume
  onInsertSnippet: (snippet: VaultSnippet, target: VaultInsertTarget) => void
  onOpenFullVault: () => void
  onOpenVaultUpgrade?: () => void
  onClose: () => void
}

type FilterMode = 'all' | 'metrics' | VaultSectionCategory

const FILTER_OPTIONS: Array<{ id: FilterMode; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'metrics', label: 'Metrics' },
  { id: 'company', label: 'Roles' },
  { id: 'project', label: 'Projects' },
  { id: 'incident', label: 'Incidents' },
  { id: 'review', label: 'Reviews' },
]

function buildInsertTargets(document: StructuredResume, activeTab: EditorTab): VaultInsertTarget[] {
  const targets: VaultInsertTarget[] = []

  if (activeTab === 'experience') {
    for (const [idx, entry] of (document.experience ?? []).entries()) {
      targets.push({
        section: 'experience',
        entryId: entry.id,
        label: `Experience: ${entry.organization || entry.title || `Role ${idx + 1}`}`,
      })
    }
    if (targets.length === 0) {
      targets.push({ section: 'experience', label: 'Experience (creates first role)' })
    }
  } else if (activeTab === 'projects') {
    for (const [idx, proj] of (document.projects ?? []).entries()) {
      targets.push({
        section: 'projects',
        entryId: proj.id,
        label: `Project: ${proj.name || `Project ${idx + 1}`}`,
      })
    }
    if (targets.length === 0) {
      targets.push({ section: 'projects', label: 'Projects (creates first project)' })
    }
  } else if (activeTab === 'achievements') {
    targets.push({ section: 'achievements', label: 'Achievements list' })
  } else if (activeTab === 'summary') {
    targets.push({ section: 'summary', label: 'Summary paragraph' })
  } else if (activeTab === 'education') {
    for (const [idx, edu] of (document.education ?? []).entries()) {
      targets.push({
        section: 'education',
        entryId: edu.id,
        label: `Education: ${edu.institution || `Education ${idx + 1}`}`,
      })
    }
    if (targets.length === 0) {
      targets.push({ section: 'education', label: 'Education details' })
    }
  } else {
    const customSection = (document.custom_sections ?? []).find((s) => s.id === activeTab)
    if (customSection) {
      for (const [idx, entry] of (customSection.entries ?? []).entries()) {
        targets.push({
          section: activeTab,
          entryId: entry.id,
          label: `${entry.heading || `Entry ${idx + 1}`}`,
        })
      }
      if (targets.length === 0) {
        targets.push({ section: activeTab, label: 'Custom section (creates first entry)' })
      }
    } else if ((document.experience ?? []).length > 0) {
      const first = document.experience[0]
      targets.push({
        section: 'experience',
        entryId: first.id,
        label: `Experience: ${first.organization || first.title || 'Role 1'}`,
      })
    } else if ((document.projects ?? []).length > 0) {
      const first = document.projects[0]
      targets.push({
        section: 'projects',
        entryId: first.id,
        label: `Project: ${first.name || 'Project 1'}`,
      })
    } else {
      targets.push({ section: 'achievements', label: 'Achievements list' })
    }
  }

  return targets
}

function defaultFilterForTab(activeTab: EditorTab): FilterMode {
  if (activeTab === 'projects') return 'project'
  return 'all'
}

export default function CareerVaultDrawer({
  open,
  activeTab,
  document,
  onInsertSnippet,
  onOpenFullVault,
  onOpenVaultUpgrade,
  onClose,
}: CareerVaultDrawerProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const [rawContent, setRawContent] = useState('')
  const [vaultRecords, setVaultRecords] = useState<VaultRecord[]>([])
  const [loading, setLoading] = useState(false)
  const [loadedOnce, setLoadedOnce] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [filter, setFilter] = useState<FilterMode>(() => defaultFilterForTab(activeTab))
  const [selectedTargetIdx, setSelectedTargetIdx] = useState(0)
  const [insertedId, setInsertedId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const targets = useMemo(() => buildInsertTargets(document, activeTab), [document, activeTab])
  const activeTarget = targets[selectedTargetIdx] ?? targets[0]

  useEffect(() => {
    setSelectedTargetIdx(0)
  }, [activeTab, targets.length])

  useEffect(() => {
    if (!open) return
    setFilter((current) => {
      // Only auto-switch filter if user hasn't typed a search query
      if (searchQuery.trim()) return current
      return defaultFilterForTab(activeTab)
    })
  }, [open, activeTab, searchQuery])

  const loadVault = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await getCareerVault()
      setRawContent(res.raw_content || '')
      setVaultRecords(res.records || [])
      setLoadedOnce(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load Career Vault.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open && !loadedOnce && !loading) {
      void loadVault()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // Sync native <dialog> top-layer modal open/close cleanly with jsdom fallback
  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal()
        } else {
          dialog.setAttribute('open', '')
        }
      }
    } else if (dialog.open || dialog.hasAttribute('open')) {
      if (typeof dialog.close === 'function') {
        dialog.close()
      } else {
        dialog.removeAttribute('open')
      }
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onClose])

  const snippets = useMemo(() => {
    const structured: VaultSnippet[] = vaultRecords.map((record) => {
      const mappedCategory: VaultSectionCategory =
        record.category === 'Experience'
          ? 'company'
          : record.category === 'Projects' || record.category === 'Hackathons' || record.category === 'System Design'
            ? 'project'
            : record.category === 'DSA & Coding'
              ? 'metric'
              : 'general'
      return {
        id: `record-${record.id}`,
        text: record.bullet,
        sectionTitle: record.title,
        category: mappedCategory,
        metrics: record.metric ? [record.metric] : [],
        hasMetric: Boolean(record.metric || record.verified),
      }
    })
    const seen = new Set(structured.map((s) => s.text.trim().toLowerCase()))
    const fromRaw = extractVaultSnippets(rawContent).filter((s) => !seen.has(s.text.trim().toLowerCase()))
    return [...structured, ...fromRaw]
  }, [rawContent, vaultRecords])
  const wordCount = useMemo(
    () => (rawContent.trim() ? rawContent.trim().split(/\s+/).length : 0),
    [rawContent],
  )

  const filteredSnippets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = snippets.filter((snippet) => {
      if (filter === 'metrics' && !snippet.hasMetric) return false
      if (filter !== 'all' && filter !== 'metrics' && snippet.category !== filter) return false
      if (!q) return true
      return (
        snippet.text.toLowerCase().includes(q) ||
        snippet.sectionTitle.toLowerCase().includes(q) ||
        snippet.metrics.some((m) => m.toLowerCase().includes(q))
      )
    })
    // Surface quantified highlights first when browsing All
    if (filter === 'all' && !q) {
      return [...matches].sort((a, b) => Number(b.hasMetric) - Number(a.hasMetric))
    }
    return matches
  }, [snippets, filter, searchQuery])

  // If auto-selected 'project' filter has zero hits while snippets exist, fall back cleanly to 'all'
  useEffect(() => {
    if (open && loadedOnce && filter === 'project' && snippets.length > 0 && filteredSnippets.length === 0 && !searchQuery.trim()) {
      setFilter('all')
    }
  }, [open, loadedOnce, filter, snippets.length, filteredSnippets.length, searchQuery])

  const handleInsert = (snippet: VaultSnippet) => {
    if (!activeTarget) return
    onInsertSnippet(snippet, activeTarget)
    setInsertedId(snippet.id)
    window.setTimeout(() => {
      setInsertedId((current) => (current === snippet.id ? null : current))
    }, 1800)
  }

  const handleCopy = async (snippet: VaultSnippet) => {
    try {
      await navigator.clipboard?.writeText(snippet.text)
      setCopiedId(snippet.id)
      window.setTimeout(() => {
        setCopiedId((current) => (current === snippet.id ? null : current))
      }, 1600)
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  if (!open) return null

  return (
    <dialog
      ref={dialogRef}
      aria-label="Career Vault reference"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (sheetRef.current && !sheetRef.current.contains(event.target as Node)) {
          onClose()
        }
      }}
      className="vault-drawer-dialog fixed inset-0 z-50 flex justify-end"
    >
      <div
        ref={sheetRef}
        className="vault-drawer-sheet flex flex-col border-l border-border-theme bg-surface text-content-primary shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border-theme px-4 py-3.5 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700 dark:bg-sky-950/60 dark:text-sky-300">
                <Archive className="h-4 w-4" aria-hidden="true" />
              </span>
              <h2 className="text-base font-bold text-content-primary truncate">Career Vault</h2>
              {wordCount > 0 && (
                <span className="rounded-full border border-border-theme bg-surface-subtle px-2 py-0.5 text-[11px] font-medium tabular-nums text-content-muted">
                  {wordCount} words
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-content-muted">
              Search saved wins and click Insert to drop facts directly into your draft.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => void loadVault()}
              disabled={loading}
              aria-label="Refresh Career Vault"
              title="Refresh Career Vault"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
            </button>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="Close Career Vault drawer"
              title="Close"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Insert target bar + search + filters */}
        <div className="grid gap-2.5 border-b border-border-theme bg-surface-subtle/70 px-4 py-3 shrink-0">
          {targets.length > 0 && (
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="vault-insert-target" className="shrink-0 font-semibold text-content-secondary">
                Insert into:
              </label>
              {targets.length === 1 ? (
                <span className="truncate rounded-md border border-border-theme bg-surface px-2 py-1 font-medium text-content-primary">
                  {activeTarget.label}
                </span>
              ) : (
                <select
                  id="vault-insert-target"
                  value={selectedTargetIdx}
                  onChange={(event) => setSelectedTargetIdx(Number(event.target.value))}
                  className="min-w-0 flex-1 rounded-md border border-border-theme bg-surface px-2 py-1 text-xs font-medium text-content-primary focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                >
                  {targets.map((target, idx) => (
                    <option key={`${target.section}-${target.entryId ?? idx}`} value={idx}>
                      {target.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}

          <div className="relative">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search Career Vault notes"
              placeholder="Search metrics, projects, incidents..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className="w-full rounded-lg border border-border-theme bg-surface py-1.5 pl-8 pr-3 text-xs text-content-primary placeholder:text-content-muted focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter Career Vault highlights">
            {FILTER_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={filter === option.id}
                onClick={() => setFilter(option.id)}
                className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === option.id
                    ? 'bg-brand-600 text-white dark:bg-sky-500 dark:text-slate-950'
                    : 'border border-border-theme bg-surface text-content-secondary hover:bg-surface-hover hover:text-content-primary'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
          {loading && !loadedOnce && (
            <p className="py-8 text-center text-xs text-content-muted">Loading your Career Vault...</p>
          )}

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {!loading && loadedOnce && snippets.length === 0 && (
            <div className="rounded-xl border border-dashed border-border-theme bg-surface-subtle/60 p-5 text-center space-y-2.5">
              <p className="text-sm font-semibold text-content-primary">Your Career Vault is empty</p>
              <p className="text-xs leading-relaxed text-content-muted">
                Save raw project wins, metrics, and performance review notes in your Vault so you can insert verified facts into any resume.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onOpenFullVault()
                }}
                className="journey-btn-primary !min-h-8 !py-1.5 !px-3 text-xs font-semibold"
              >
                Open Career Vault
              </button>
            </div>
          )}

          {!loading && loadedOnce && snippets.length > 0 && filteredSnippets.length === 0 && (
            <div className="rounded-xl border border-border-theme bg-surface-subtle/60 p-4 text-center space-y-2">
              <p className="text-xs text-content-secondary">No Career Vault highlights match that filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setFilter('all')
                }}
                className="text-xs font-semibold text-brand-600 hover:underline dark:text-sky-400 cursor-pointer"
              >
                Show all {snippets.length} highlights
              </button>
            </div>
          )}

          {filteredSnippets.map((snippet) => {
            const isInserted = insertedId === snippet.id
            const isCopied = copiedId === snippet.id
            return (
              <article
                key={snippet.id}
                className="rounded-xl border border-border-theme bg-surface-subtle/60 p-3 space-y-2 transition-colors hover:border-brand-300 dark:hover:border-sky-700"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[11px] font-semibold text-content-muted">
                    {snippet.sectionTitle}
                  </span>
                  {snippet.hasMetric && (
                    <div className="flex shrink-0 flex-wrap items-center gap-1">
                      {snippet.metrics.slice(0, 2).map((metric) => (
                        <span
                          key={metric}
                          className="rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300"
                        >
                          {metric}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <p className="text-xs leading-relaxed text-content-primary">{snippet.text}</p>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleInsert(snippet)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      isInserted
                        ? 'bg-emerald-600 text-white'
                        : 'bg-brand-600 text-white hover:bg-brand-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400'
                    }`}
                  >
                    {isInserted ? (
                      <>
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Inserted</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        <span>Insert</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy(snippet)}
                    aria-label="Copy Vault highlight"
                    className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface px-2 py-1 text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            )
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-theme bg-surface-subtle/60 px-4 py-2.5 shrink-0">
          {onOpenVaultUpgrade && (
            <button
              type="button"
              onClick={() => {
                onClose()
                onOpenVaultUpgrade()
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline dark:text-sky-400 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Review &amp; upgrade resume</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              onClose()
              onOpenFullVault()
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-content-secondary hover:text-content-primary cursor-pointer ml-auto"
          >
            <span>Edit full Vault</span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>
    </dialog>
  )
}
