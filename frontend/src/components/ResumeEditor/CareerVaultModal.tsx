import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Archive,
  Award,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  Copy,
  FileText,
  FileUp,
  Hash,
  Lightbulb,
  LoaderCircle,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  Percent,
  Rocket,
  Save,
  Search,
  ShieldAlert,
  Sparkles,
  Tag,
  TrendingUp,
  Wand2,
  X,
} from 'lucide-react'
import {
  getCareerVault,
  importVaultDocument,
  polishCareerVault,
  scanVaultWeakMetrics,
  updateCareerVault,
  VaultConflictError,
} from '../../api/client'
import type { VaultMetricScanResponse, VaultPolishResponse, WeakVaultBullet } from '../../types'
import { extractVaultSnippets, parseVaultOutline, type VaultSection, type VaultSectionCategory } from './vaultOutline'
import MetricPrompterModal from './MetricPrompterModal'


interface CareerVaultModalProps {
  open: boolean
  onClose: () => void
  onUpgradeWithVault?: () => void
  onVaultUpdated?: (hasContent: boolean) => void
  onBulletEnriched?: (original: string, enriched: string) => void
  initialAction?: 'metrics' | null
}

function dispatchVaultUpdatedEvent(rawContent: string, updatedAt: string | null) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent('tryresumeiq:vault-updated', {
      detail: {
        raw_content: rawContent,
        updated_at: updatedAt,
        hasContent: Boolean(rawContent && rawContent.trim().length > 0),
      },
    }),
  )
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

const CATEGORY_META: Record<VaultSectionCategory, { label: string; icon: typeof Building2; color: string; badge: string }> = {
  company: {
    label: 'Companies',
    icon: Building2,
    color: 'text-blue-500',
    badge: 'bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/20',
  },
  project: {
    label: 'Projects',
    icon: Rocket,
    color: 'text-sky-500',
    badge: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20',
  },
  incident: {
    label: 'Incidents & MTTR',
    icon: ShieldAlert,
    color: 'text-rose-500',
    badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/20',
  },
  review: {
    label: 'Reviews',
    icon: Award,
    color: 'text-amber-500',
    badge: 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
  },
  metric: {
    label: 'Metrics',
    icon: Tag,
    color: 'text-emerald-500',
    badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20',
  },
  general: {
    label: 'General',
    icon: Hash,
    color: 'text-slate-500',
    badge: 'bg-slate-500/10 text-slate-600 dark:text-slate-400 border-slate-500/20',
  },
}

export default function CareerVaultModal({
  open,
  onClose,
  onUpgradeWithVault,
  onVaultUpdated,
  onBulletEnriched,
  initialAction = null,
}: CareerVaultModalProps) {
  const [content, setContent] = useState('')
  const [initialContent, setInitialContent] = useState('')
  const [revision, setRevision] = useState<string>()
  const [ready, setReady] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [conflict, setConflict] = useState<VaultConflictError | null>(null)
  const [lastUpdated, setLastUpdated] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [savedSuccess, setSavedSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [showTips, setShowTips] = useState(false)
  const [showOutline, setShowOutline] = useState(true)
  const [selectedCategory, setSelectedCategory] = useState<VaultSectionCategory | 'all'>('all')
  const [isMaximized, setIsMaximized] = useState(false)
  const [fontMono, setFontMono] = useState(false)
  const [copied, setCopied] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importSuccess, setImportSuccess] = useState<string | null>(null)
  const [polishing, setPolishing] = useState(false)
  const [polishResult, setPolishResult] = useState<VaultPolishResponse | null>(null)
  const [showPolishModal, setShowPolishModal] = useState(false)
  const [polishMobileTab, setPolishMobileTab] = useState<'polished' | 'original'>('polished')
  const [metricPrompterOpen, setMetricPrompterOpen] = useState(false)
  const [metricScanning, setMetricScanning] = useState(false)
  const [metricScanResult, setMetricScanResult] = useState<VaultMetricScanResponse | null>(null)
  const [metricBannerDismissed, setMetricBannerDismissed] = useState(false)

  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const autoActionRanRef = useRef(false)

  const sections = useMemo(() => parseVaultOutline(content), [content])

  const weakBulletCount = useMemo(() => {
    if (!content.trim()) return 0
    return extractVaultSnippets(content).filter(
      (snippet) => !snippet.hasMetric && !/\[(?:Project Name|Role|Year|System Name|X|Y|Z|A|B|C|D|N)\b/i.test(snippet.text),
    ).length
  }, [content])

  const filteredSections = useMemo(() => {
    if (selectedCategory === 'all') return sections
    return sections.filter((s) => s.category === selectedCategory)
  }, [sections, selectedCategory])


  const onVaultLoaded = useRef(onVaultUpdated)
  useEffect(() => { onVaultLoaded.current = onVaultUpdated }, [onVaultUpdated])

  useEffect(() => {
    if (!open) {
      autoActionRanRef.current = false
      return
    }
    let cancelled = false
    setLoading(true)
    setReady(false)
    setConflict(null)
    setContent('')
    setInitialContent('')
    setLastUpdated(null)
    setErrorMessage(null)
    setSavedSuccess(false)
    setSearchQuery('')
    setShowSearch(false)

    getCareerVault()
      .then((vault) => {
        if (cancelled) return
        const raw = vault.raw_content || ''
        setReady(true)
        setRevision(vault.revision)
        setContent(raw)
        setInitialContent(raw)
        setLastUpdated(vault.updated_at)
        // If vault is completely empty, expand guidance by default; otherwise keep it collapsed to maximize editor room
        setShowTips(raw.trim().length === 0)
        onVaultLoaded.current?.(Boolean(raw && raw.trim().length > 0))
        dispatchVaultUpdatedEvent(raw, vault.updated_at ?? null)

        if (initialAction === 'metrics' && raw.trim().length > 0 && !autoActionRanRef.current) {
          autoActionRanRef.current = true
          setMetricPrompterOpen(true)
          setMetricScanning(true)
          scanVaultWeakMetrics(raw)
            .then((scan) => {
              if (!cancelled) setMetricScanResult(scan)
            })
            .catch((err) => {
              if (!cancelled) {
                setMetricPrompterOpen(false)
                setErrorMessage(err instanceof Error ? err.message : 'Failed to scan Career Vault for missing metrics.')
              }
            })
            .finally(() => {
              if (!cancelled) setMetricScanning(false)
            })
        }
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
  }, [open, initialAction, loadAttempt])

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
  }, [open, isMaximized, showSearch, content, ready, saving, conflict, revision])

  if (!open) return null

  const wordCount = content.trim() ? content.trim().split(/\s+/).length : 0
  const charCount = content.length
  const isDirty = content !== initialContent

  const matchCount = searchQuery.trim()
    ? (content.match(new RegExp(searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi')) || []).length
    : 0


  async function handleSave(nextContent = content): Promise<boolean> {
    if (!ready || saving || conflict) return false
    setSaving(true)
    setErrorMessage(null)
    setSavedSuccess(false)

    try {
      const updated = await updateCareerVault(nextContent, revision)
      setRevision(updated.revision)
      setInitialContent(updated.raw_content)
      setLastUpdated(updated.updated_at)
      setSavedSuccess(true)
      onVaultUpdated?.(Boolean(updated.raw_content && updated.raw_content.trim().length > 0))
      dispatchVaultUpdatedEvent(updated.raw_content ?? nextContent, updated.updated_at ?? null)
      setTimeout(() => setSavedSuccess(false), 3000)
      return true
    } catch (err) {
      if (err instanceof VaultConflictError) setConflict(err)
      else setErrorMessage(err instanceof Error ? err.message : 'Failed to save career vault.')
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

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setImporting(true)
    setErrorMessage(null)
    setImportSuccess(null)

    try {
      const res = await importVaultDocument(file)
      const imported = res.extracted_text.trim()
      if (!imported) {
        setErrorMessage('Could not extract readable text from this file.')
        return
      }

      setContent((prev) => {
        if (!prev.trim()) {
          return imported
        }
        return `${prev.trim()}\n\n---\n\n## 📄 Imported from ${res.filename}\n\n${imported}`
      })
      setImportSuccess(`Imported "${res.filename}" (${res.word_count} words).`)
      setTimeout(() => setImportSuccess(null), 4000)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to import document.')
    } finally {
      setImporting(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  async function handlePolish() {
    if (!content.trim() || polishing) return
    setPolishing(true)
    setErrorMessage(null)

    try {
      const result = await polishCareerVault(content)
      setPolishResult(result)
      setShowPolishModal(true)
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to polish Career Vault.')
    } finally {
      setPolishing(false)
    }
  }

  async function handleApplyPolish() {
    if (!polishResult) return
    const polished = polishResult.polished_content
    setContent(polished)
    setShowPolishModal(false)
    setPolishing(false)

    await handleSave(polished)
  }

  async function handleOpenMetricPrompter() {
    if (!content.trim() || metricScanning) return
    setMetricPrompterOpen(true)
    setMetricScanning(true)
    setErrorMessage(null)
    try {
      const scan = await scanVaultWeakMetrics(content)
      setMetricScanResult(scan)
    } catch (err) {
      setMetricPrompterOpen(false)
      setErrorMessage(err instanceof Error ? err.message : 'Failed to scan Career Vault for missing metrics.')
    } finally {
      setMetricScanning(false)
    }
  }

  async function handleApplyEnrichedBullet(bullet: WeakVaultBullet, enrichedText: string): Promise<boolean> {
    const lines = content.split('\n')
    let replaced = false
    const replaceAtIndex = (idx: number) => {
      const rawLine = lines[idx]
      const prefixMatch = rawLine.match(/^(\s*(?:[•\-*▪‣◦]\s+)?)/)
      const prefix = prefixMatch ? prefixMatch[1] : '- '
      lines[idx] = `${prefix}${enrichedText.trim()}`
      replaced = true
    }

    if (
      bullet.line_index >= 0
      && bullet.line_index < lines.length
      && lines[bullet.line_index].toLowerCase().includes(bullet.original.toLowerCase())
    ) {
      replaceAtIndex(bullet.line_index)
    } else {
      const foundIdx = lines.findIndex((line) => line.toLowerCase().includes(bullet.original.toLowerCase()))
      if (foundIdx >= 0) {
        replaceAtIndex(foundIdx)
      }
    }

    const nextContent = replaced
      ? lines.join('\n')
      : `${content.trim()}\n- ${enrichedText.trim()}`

    setContent(nextContent)
    const saved = await handleSave(nextContent)
    if (saved) onBulletEnriched?.(bullet.original, enrichedText.trim())
    return saved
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

  const jumpToSection = (sec: VaultSection) => {
    const textarea = textareaRef.current
    if (!textarea) return
    textarea.focus()
    textarea.setSelectionRange(sec.charIndex, sec.charIndex + sec.title.length)

    // Calculate approximate line scroll position
    const totalLines = content.split('\n').length
    const targetRatio = sec.lineIndex / Math.max(1, totalLines)
    const targetScrollTop = targetRatio * textarea.scrollHeight
    textarea.scrollTop = Math.max(0, targetScrollTop - 60)
  }

  const insertSectionHeader = (type: 'company' | 'project' | 'incident' | 'review') => {
    let snippet = ''
    if (type === 'company') {
      snippet = `\n\n## 🏢 Company / Organization (2024-Present):\n- Role: Senior Software Engineer\n- Focus: `
    } else if (type === 'project') {
      snippet = `\n\n### 🚀 Project: [System Name]\n- Ownership: Lead architect\n- Tech Stack: \n- Impact: `
    } else if (type === 'incident') {
      snippet = `\n\n### 🛡️ Incident: [Sev-1 / Sev-2 Outage Title]\n- Impact & Duration: \n- Root Cause: \n- MTTR & Post-Mortem Fix: `
    } else if (type === 'review') {
      snippet = `\n\n### ⭐ Performance Review ([Cycle / Year]):\n- Key Feedback: \n- Promotion / Commendation: `
    }
    handleInsertTemplate(snippet)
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
        className={`animate-modal-in flex flex-col w-full rounded-2xl sm:rounded-3xl border border-slate-300/80 dark:border-slate-700/80 border-t-white/60 dark:border-t-white/15 bg-surface shadow-[0_25px_60px_-15px_rgba(0,0,0,0.7)] ring-1 ring-black/5 dark:ring-white/10 overflow-hidden overscroll-contain transition-[height,max-width,inset] duration-200 ${
          isMaximized
            ? 'fixed inset-2 sm:inset-4 z-[9999] h-[calc(100dvh-1rem)] sm:h-[calc(100dvh-2rem)] max-w-none'
            : 'h-[85dvh] max-h-[820px] min-h-[480px] max-w-4xl lg:max-w-5xl xl:max-w-6xl'
        }`}
      >

        {/* Header - Strictly shrink-0 so it NEVER scrolls off screen */}
        <div className="flex shrink-0 items-center justify-between border-b border-border-theme px-5 py-3.5 sm:px-6 bg-surface-elevated/70 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500/20 to-sky-500/20 text-brand-600 dark:text-brand-400 border border-brand-500/30 shadow-sm">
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
            {/* Hidden File Input for document import */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              onChange={handleFileSelected}
              className="hidden"
              data-testid="vault-file-input"
            />

            {/* Document Import Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={importing || !ready}
              aria-busy={importing}
              title="Import document into Career Vault (PDF, DOCX, TXT, MD)"
              className="group relative overflow-hidden px-2.5 py-1.5 rounded-lg border border-border-theme bg-surface-subtle text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary active:scale-[0.98] transition flex items-center gap-1.5 disabled:cursor-wait disabled:opacity-50"
            >
              {importing && (
                <span className="absolute inset-0 bg-brand-500/10 animate-pulse pointer-events-none" aria-hidden="true" />
              )}
              {importing ? (
                <LoaderCircle className="relative z-10 h-4 w-4 animate-spin text-brand-500" />
              ) : (
                <FileUp className="relative z-10 h-4 w-4 text-brand-500" />
              )}
              <span className="relative z-10 hidden md:inline">Import</span>
            </button>

            {/* Boost Metrics Button (#157) */}
            <button
              type="button"
              onClick={() => void handleOpenMetricPrompter()}
              disabled={metricScanning || loading || !content.trim()}
              aria-busy={metricScanning}
              title="Find accomplishments missing numbers and strengthen them with Google XYZ metrics"
              className="group relative overflow-hidden px-2.5 py-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 active:scale-[0.98] text-xs font-semibold transition flex items-center gap-1.5 disabled:cursor-wait disabled:opacity-40 cursor-pointer"
            >
              {metricScanning ? (
                <LoaderCircle className="h-4 w-4 animate-spin text-amber-600 dark:text-amber-400" aria-hidden="true" />
              ) : (
                <TrendingUp className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">Boost metrics</span>
              {weakBulletCount > 0 && (
                <span
                  aria-hidden="true"
                  className="rounded-full bg-amber-600 px-1.5 py-0.2 text-[10px] font-bold text-white tabular-nums"
                >
                  {weakBulletCount}
                </span>
              )}
            </button>

            {/* AI Polish Button */}
            <button
              type="button"
              onClick={handlePolish}
              disabled={polishing || loading || !content.trim()}
              aria-busy={polishing}
              title="Strip code snippets, logs, and polish notes with AI"
              className="group relative overflow-hidden px-2.5 py-1.5 rounded-lg border border-purple-500/30 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:bg-purple-500/20 active:scale-[0.98] text-xs font-semibold transition flex items-center gap-1.5 disabled:cursor-wait disabled:opacity-40"
            >
              {polishing && (
                <span className="absolute inset-0 bg-purple-500/15 animate-pulse pointer-events-none" aria-hidden="true" />
              )}
              {polishing ? (
                <LoaderCircle className="relative z-10 h-4 w-4 animate-spin text-purple-500" />
              ) : (
                <Wand2 className="relative z-10 h-4 w-4 text-purple-500" />
              )}
              <span className="relative z-10 hidden sm:inline">{polishing ? 'Polishing...' : 'Polish with AI'}</span>
            </button>

            {/* Outline Toggle */}
            <button
              type="button"
              onClick={() => setShowOutline(!showOutline)}
              title={showOutline ? 'Hide Document Outline' : 'Show Document Outline'}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition flex items-center gap-1.5 ${
                showOutline
                  ? 'border-brand-500 bg-brand-500/10 text-brand-600 dark:text-brand-400'
                  : 'border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary'
              }`}
            >
              <Compass className="h-4 w-4" />
              <span className="hidden sm:inline">Outline</span>
              {sections.length > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface border border-border-theme text-content-secondary font-mono">
                  {sections.length}
                </span>
              )}
            </button>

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

        {/* Modal Body - Strictly flex-1 min-h-0 with side-by-side Outline Drawer and Editor */}
        <div className="flex-1 min-h-0 flex flex-row overflow-hidden bg-surface">
          {/* Left: Document Outline Drawer */}
          {showOutline && (
            <div className="w-56 sm:w-64 md:w-72 shrink-0 border-r border-border-theme flex flex-col min-h-0 bg-surface-subtle/40 overflow-hidden animate-fade-in">
              {/* Outline Drawer Header */}
              <div className="p-3 border-b border-border-theme flex items-center justify-between shrink-0">
                <div className="flex items-center gap-1.5 font-semibold text-xs text-content-primary">
                  <Compass className="h-4 w-4 text-brand-500" />
                  <span>Document Outline</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-brand-500/10 text-brand-600 dark:text-brand-400">
                    {sections.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOutline(false)}
                  title="Close outline drawer"
                  aria-label="Close outline drawer"
                  className="p-1 rounded text-content-muted hover:text-content-primary transition"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              </div>

              {/* Filter Tags Row */}
              <div className="p-2 border-b border-border-theme flex items-center gap-1 overflow-x-auto text-[11px] shrink-0 scrollbar-none">
                <button
                  type="button"
                  onClick={() => setSelectedCategory('all')}
                  className={`px-2 py-0.5 rounded-md font-medium transition ${
                    selectedCategory === 'all'
                      ? 'bg-brand-600 text-white'
                      : 'text-content-muted hover:text-content-primary hover:bg-surface-hover'
                  }`}
                >
                  All ({sections.length})
                </button>
                {(['company', 'project', 'incident', 'review'] as VaultSectionCategory[]).map((cat) => {
                  const count = sections.filter((s) => s.category === cat).length
                  if (count === 0) return null
                  const meta = CATEGORY_META[cat]
                  const Icon = meta.icon
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(selectedCategory === cat ? 'all' : cat)}
                      title={`Filter by ${meta.label}`}
                      aria-label={`Filter by ${meta.label}`}
                      data-testid={`outline-filter-${cat}`}
                      className={`px-2 py-0.5 rounded-md font-medium transition flex items-center gap-1 shrink-0 ${
                        selectedCategory === cat
                          ? 'bg-brand-600 text-white'
                          : 'text-content-muted hover:text-content-primary hover:bg-surface-hover'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{count}</span>
                    </button>
                  )
                })}
              </div>

              {/* Section Items List */}
              <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
                {filteredSections.length === 0 ? (
                  <div className="py-6 px-3 text-center text-xs text-content-muted">
                    <p className="font-medium text-content-secondary mb-1">No section headings found</p>
                    <p className="text-[11px] leading-relaxed mb-3 text-content-muted">
                      Add <code className="bg-surface px-1 py-0.5 rounded border border-border-theme">## Heading</code> or bullet titles to jump across long notes.
                    </p>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => insertSectionHeader('company')}
                        className="p-1.5 rounded border border-border-theme bg-surface hover:bg-surface-hover text-left flex items-center gap-1 text-content-secondary"
                      >
                        <Building2 className="h-3 w-3 text-blue-500" />
                        <span>+ Company</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSectionHeader('project')}
                        className="p-1.5 rounded border border-border-theme bg-surface hover:bg-surface-hover text-left flex items-center gap-1 text-content-secondary"
                      >
                        <Rocket className="h-3 w-3 text-sky-500" />
                        <span>+ Project</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSectionHeader('incident')}
                        className="p-1.5 rounded border border-border-theme bg-surface hover:bg-surface-hover text-left flex items-center gap-1 text-content-secondary"
                      >
                        <ShieldAlert className="h-3 w-3 text-rose-500" />
                        <span>+ Incident</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => insertSectionHeader('review')}
                        className="p-1.5 rounded border border-border-theme bg-surface hover:bg-surface-hover text-left flex items-center gap-1 text-content-secondary"
                      >
                        <Award className="h-3 w-3 text-amber-500" />
                        <span>+ Review</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  filteredSections.map((sec) => {
                    const meta = CATEGORY_META[sec.category]
                    const Icon = meta.icon
                    return (
                      <button
                        key={sec.id}
                        type="button"
                        onClick={() => jumpToSection(sec)}
                        className="w-full text-left p-1.5 rounded-lg hover:bg-surface-hover transition group flex items-start gap-2 border border-transparent hover:border-border-theme"
                      >
                        <Icon className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${meta.color}`} />
                        <div className="flex-1 min-w-0">
                          <span className="block text-xs font-medium text-content-primary truncate group-hover:text-brand-500">
                            {sec.cleanTitle}
                          </span>
                          <span className="text-[10px] text-content-muted">
                            Line {sec.lineIndex + 1}
                          </span>
                        </div>
                      </button>
                    )
                  })
                )}
              </div>

              {/* Outline Quick Add Footer */}
              <div className="p-2 border-t border-border-theme bg-surface/50 text-[11px] flex items-center justify-between shrink-0">
                <span className="text-content-muted">Add section:</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => insertSectionHeader('project')}
                    title="Add Project Section"
                    className="px-1.5 py-0.5 rounded border border-border-theme bg-surface hover:bg-surface-hover text-content-secondary transition"
                  >
                    + Project
                  </button>
                  <button
                    type="button"
                    onClick={() => insertSectionHeader('incident')}
                    title="Add Incident Section"
                    className="px-1.5 py-0.5 rounded border border-border-theme bg-surface hover:bg-surface-hover text-content-secondary transition"
                  >
                    + Incident
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Right: Main Editor Canvas */}
          <div className="flex-1 min-h-0 flex flex-col p-3 sm:p-5 gap-3 overflow-hidden">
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

            {/* Impact Metric Prompter inline alert (#157) */}
            {!loading && weakBulletCount > 0 && !metricBannerDismissed && (
              <div
                role="region"
                aria-label="Accomplishments missing metrics"
                className="shrink-0 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300/80 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 px-3 py-2 text-xs text-amber-950 dark:text-amber-100"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <TrendingUp className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">
                      {weakBulletCount} accomplishment{weakBulletCount === 1 ? '' : 's'}
                    </strong>{' '}
                    can be strengthened with metrics.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleOpenMetricPrompter()}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 px-2.5 py-1 text-xs font-semibold text-white transition cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add metrics</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetricBannerDismissed(true)}
                    aria-label="Dismiss metric prompt notice"
                    className="rounded-md p-1 text-amber-800/80 hover:bg-amber-200/60 dark:text-amber-300 dark:hover:bg-amber-900/50 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Feedback & Error states */}
            {importSuccess && (
              <div className="shrink-0 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-600 dark:text-emerald-400 flex items-center justify-between animate-fade-in">
                <span className="flex items-center gap-1.5 font-medium">
                  <Check className="h-4 w-4" /> {importSuccess}
                </span>
                <button
                  type="button"
                  onClick={() => setImportSuccess(null)}
                  className="text-emerald-600 dark:text-emerald-400 hover:opacity-75"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {conflict && (
              <section aria-label="Save conflict" className="shrink-0 rounded-lg border border-amber-500/40 bg-surface p-3 text-sm text-content-primary">
                <p role="alert">Your Vault changed in another tab. Compare the saved notes below with your draft and keep the edits you want.</p>
                <pre aria-label="Latest saved notes" tabIndex={0} className="my-2 max-h-24 overflow-auto whitespace-pre-wrap break-words rounded bg-surface-subtle p-2 text-xs">
                  {conflict.savedNotes || 'The saved Vault is empty.'}
                </pre>
                <button type="button" className="font-semibold text-brand-700 underline dark:text-brand-300"
                  onClick={() => {
                    setInitialContent(conflict.savedNotes)
                    setRevision(conflict.revision)
                    setConflict(null)
                  }}>
                  I’ve reviewed the saved notes
                </button>
              </section>
            )}

            {errorMessage && (
              <div className="shrink-0 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-600 dark:text-red-400 flex items-center justify-between">
                <span>{errorMessage}</span>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-red-600 dark:text-red-400 hover:opacity-75"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Text Area Container - Fills all available vertical space inside flex-1 */}
            <div className="relative flex-1 min-h-0 flex flex-col rounded-xl border border-border-theme-strong bg-surface-subtle focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 transition overflow-hidden">
              {loading ? (
                <div className="flex-1 flex flex-col items-center justify-center gap-3 text-content-muted">
                  <LoaderCircle className="h-6 w-6 animate-spin text-brand-500" />
                  <span className="text-xs">Loading career vault...</span>
                </div>
              ) : !ready ? (
                <button type="button" onClick={() => setLoadAttempt((value) => value + 1)}
                  className="m-auto rounded p-2 font-semibold text-brand-700 underline dark:text-brand-300">
                  Retry loading Vault
                </button>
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
              onClick={() => void handleSave()}
              disabled={saving || !ready || Boolean(conflict)}
              aria-busy={saving}
              className={`group relative inline-flex items-center gap-1.5 overflow-hidden rounded-xl border border-brand-500/30 bg-surface px-4 py-2 text-sm font-semibold text-brand-600 dark:text-brand-400 transition focus:outline-none focus:ring-2 focus:ring-brand-500 ${
                saving
                  ? 'cursor-wait opacity-90'
                  : loading
                  ? 'cursor-not-allowed opacity-50'
                  : 'hover:bg-brand-500/10 active:scale-[0.98]'
              }`}
            >
              {saving && (
                <>
                  <span className="absolute inset-0 bg-brand-500/10 animate-pulse pointer-events-none" aria-hidden="true" />
                  <span className="absolute bottom-0 left-0 h-0.5 w-full bg-brand-500/20 overflow-hidden" aria-hidden="true">
                    <span className="block h-full w-full bg-brand-500 animate-pulse" />
                  </span>
                </>
              )}
              {saving ? (
                <>
                  <LoaderCircle className="relative z-10 h-4 w-4 animate-spin" />
                  <span className="relative z-10">Saving...</span>
                </>
              ) : (
                <>
                  <Save className="relative z-10 h-4 w-4" />
                  <span className="relative z-10">Save Vault</span>
                </>
              )}
            </button>

            {onUpgradeWithVault && (
              <button
                type="button"
                onClick={handleSaveAndUpgrade}
                disabled={saving || !ready || Boolean(conflict) || !content.trim()}
                aria-busy={saving}
                className={`group relative inline-flex items-center gap-1.5 overflow-hidden rounded-xl bg-gradient-to-r from-brand-600 via-sky-600 to-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-sm transition focus:outline-none focus:ring-2 focus:ring-brand-500 ${
                  saving
                    ? 'cursor-wait opacity-90'
                    : saving || loading || !content.trim()
                    ? 'cursor-not-allowed opacity-50'
                    : 'hover:from-brand-500 hover:to-sky-500 hover:shadow active:scale-[0.98]'
                }`}
              >
                {saving ? (
                  <>
                    <span className="absolute inset-0 bg-white/20 animate-pulse pointer-events-none" aria-hidden="true" />
                    <span className="absolute bottom-0 left-0 h-0.5 w-full bg-white/30 overflow-hidden" aria-hidden="true">
                      <span className="block h-full w-full bg-white animate-pulse" />
                    </span>
                    <LoaderCircle className="relative z-10 h-4 w-4 animate-spin" />
                    <span className="relative z-10">Saving & Upgrading...</span>
                  </>
                ) : (
                  <>
                    <div className="absolute inset-0 flex h-full w-full justify-center [transform:skew(-13deg)_translateX(-100%)] group-hover:duration-1000 group-hover:[transform:skew(-13deg)_translateX(100%)] pointer-events-none">
                      <div className="relative h-full w-6 bg-white/20" />
                    </div>
                    <Sparkles className="relative z-10 h-4 w-4 text-amber-300" />
                    <span className="relative z-10">Upgrade Resume with Vault</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Polish Comparison Review Modal */}
      {showPolishModal && polishResult && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="polish-dialog-title"
          className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-5 md:p-8 bg-black/80 backdrop-blur-md animate-fade-in"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowPolishModal(false)
            }
          }}
        >
          <div className="flex flex-col w-full max-w-4xl lg:max-w-5xl h-[85vh] max-h-[780px] rounded-2xl sm:rounded-3xl border border-purple-500/30 bg-surface shadow-2xl ring-1 ring-purple-500/20 overflow-hidden">
            {/* Header */}
            <div className="flex shrink-0 items-center justify-between border-b border-border-theme px-5 py-4 bg-surface-elevated/80 backdrop-blur">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20 shadow-sm">
                  <Wand2 className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 id="polish-dialog-title" className="text-base sm:text-lg font-bold text-content-primary truncate">
                    AI Career Vault Polish & Code Reducer
                  </h3>
                  <p className="text-xs text-content-muted truncate">
                    Review stripped code and structured brag sheet sections before applying.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPolishModal(false)}
                className="grid h-8 w-8 place-items-center rounded-lg border border-border-theme bg-surface-subtle text-content-secondary hover:bg-surface-hover hover:text-content-primary transition"
                aria-label="Close polish review"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Stats Bar */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-border-theme bg-purple-500/5">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-500/10 text-purple-600 dark:text-purple-400 font-semibold border border-purple-500/20">
                  <Percent className="h-3.5 w-3.5" />
                  {polishResult.original_word_count} → {polishResult.polished_word_count} words
                  {polishResult.reduction_percentage > 0 && ` (-${polishResult.reduction_percentage}%)`}
                </span>
                {polishResult.removed_code_blocks_count > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-medium border border-emerald-500/20">
                    <Check className="h-3.5 w-3.5" />
                    {polishResult.removed_code_blocks_count} code block{polishResult.removed_code_blocks_count === 1 ? '' : 's'} / trace{polishResult.removed_code_blocks_count === 1 ? '' : 's'} stripped
                  </span>
                )}
              </div>
              {polishResult.summary && (
                <span className="text-xs text-content-muted truncate max-w-md">
                  {polishResult.summary}
                </span>
              )}
            </div>

            {/* Mobile Tab Switcher */}
            <div className="flex sm:hidden border-b border-border-theme bg-surface-subtle p-1 shrink-0">
              <button
                type="button"
                onClick={() => setPolishMobileTab('polished')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                  polishMobileTab === 'polished'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                ✨ Polished Result
              </button>
              <button
                type="button"
                onClick={() => setPolishMobileTab('original')}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                  polishMobileTab === 'original'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-content-secondary hover:text-content-primary'
                }`}
              >
                Original (Raw)
              </button>
            </div>

            {/* Comparison Body */}
            <div className="flex-1 min-h-0 grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-border-theme overflow-hidden">
              {/* Original */}
              <div className={`flex flex-col min-h-0 bg-surface-subtle/50 ${polishMobileTab === 'polished' ? 'hidden sm:flex' : 'flex'}`}>
                <div className="p-2.5 px-4 border-b border-border-theme text-xs font-semibold text-content-secondary flex items-center justify-between shrink-0">
                  <span>Original Notes (Raw)</span>
                  <span className="text-[11px] font-normal text-content-muted">{polishResult.original_word_count} words</span>
                </div>
                <div className="flex-1 min-h-0 p-4 overflow-y-auto font-mono text-xs text-content-muted leading-relaxed whitespace-pre-wrap select-text">
                  {content}
                </div>
              </div>

              {/* Polished */}
              <div className={`flex flex-col min-h-0 bg-surface ${polishMobileTab === 'original' ? 'hidden sm:flex' : 'flex'}`}>
                <div className="p-2.5 px-4 border-b border-border-theme text-xs font-semibold text-purple-600 dark:text-purple-400 flex items-center justify-between bg-purple-500/5 shrink-0">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3.5 w-3.5 text-amber-500" /> Polished Notes (Structured)
                  </span>
                  <span className="text-[11px] font-normal text-content-muted">{polishResult.polished_word_count} words</span>
                </div>
                <div className="flex-1 min-h-0 p-4 overflow-y-auto font-sans text-sm text-content-primary leading-relaxed whitespace-pre-wrap select-text">
                  {polishResult.polished_content}
                </div>
              </div>
            </div>

            {/* Footer Actions */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border-theme px-5 py-3.5 bg-surface-elevated/70">
              <button
                type="button"
                onClick={() => setShowPolishModal(false)}
                className="rounded-xl border border-border-theme bg-surface px-4 py-2 text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary transition"
              >
                Discard
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(polishResult.polished_content)
                    setCopied(true)
                    setTimeout(() => setCopied(false), 2000)
                  }}
                  className="rounded-xl border border-border-theme bg-surface px-3.5 py-2 text-sm font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary transition flex items-center gap-1.5"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Copy className="h-4 w-4" />}
                  <span>Copy Polished</span>
                </button>

                <button
                  type="button"
                  onClick={handleApplyPolish}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-brand-600 hover:from-purple-500 hover:to-brand-500 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:shadow transition"
                >
                  <Check className="h-4 w-4" />
                  <span>Apply to Career Vault</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <MetricPrompterModal
        open={metricPrompterOpen}
        scanResult={metricScanResult}
        scanning={metricScanning}
        onApplyEnrichedBullet={handleApplyEnrichedBullet}
        onClose={() => setMetricPrompterOpen(false)}
      />
    </div>
  )

  return typeof document !== 'undefined'
    ? createPortal(modalNode, document.body)
    : modalNode
}


