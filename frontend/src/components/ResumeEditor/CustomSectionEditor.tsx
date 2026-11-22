import { useEffect, useId, useRef, useState } from 'react'
import { Archive, ArrowDown, ArrowUp, BookmarkPlus, Check, ChevronDown, Copy, LoaderCircle, Plus, Sparkles, Trash2 } from 'lucide-react'
import type {
  InlineBulletRewriteAction,
  InlineBulletRewriteResponse,
  StructuredResume,
  StructuredResumeBullet,
  StructuredResumeCustomEntry,
  StructuredResumeLink,
  VaultAppendItem,
} from '../../types'
import { defaultSectionTitle } from './resumeDraft'
import {
  BulletAiTrigger,
  InlineBulletRewriteCard,
  type BulletAiRewriteParams,
} from './BulletAiPopover'
import { analyzeBulletCoach } from './bulletCoach'
import { isBulletInVault } from './vaultSyncUtils'
import {
  analyzeBulletLength,
  applyMarkdownWrap,
  autoResizeBulletTextarea,
  formatEntryDateRange,
  summarizeMeta,
  useBulletReveal,
  useEditorHighlightTarget,
  type HighlightTarget,
} from './ResumeSectionEditor'

interface CustomSectionEditorProps {
  sectionId: string
  document: StructuredResume
  onChange: (document: StructuredResume) => void
  onDelete: (sectionId: string) => void
  highlightTarget?: HighlightTarget | null
  onClearHighlight?: () => void
  onOpenVaultDrawer?: () => void
  onRewriteBullet?: (params: BulletAiRewriteParams) => Promise<InlineBulletRewriteResponse | null>
  onSaveBulletToVault?: (item: VaultAppendItem) => Promise<boolean>
  vaultRawContent?: string | null
  hasActiveJd?: boolean
}

const fieldClass = 'journey-input !min-h-9.5 !py-1.5 !px-3 !text-sm'

function id(prefix: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  return `${prefix}-${suffix}`
}

function text(value: string | null | undefined): string {
  return value ?? ''
}

function resolveHighlightedCustomEntryId(
  entries: StructuredResumeCustomEntry[] | undefined,
  target: HighlightTarget | null | undefined,
): string | null {
  if (!target || !entries) return null
  if (target.entryId) return target.entryId
  if (!target.bulletId) return null
  const found = entries.find((e) => (e.bullets ?? []).some((b) => b.id === target.bulletId))
  return found?.id ?? null
}

export default function CustomSectionEditor({
  sectionId,
  document,
  onChange,
  onDelete,
  highlightTarget,
  onClearHighlight,
  onOpenVaultDrawer,
  onRewriteBullet,
  onSaveBulletToVault,
  vaultRawContent,
  hasActiveJd = false,
}: CustomSectionEditorProps) {
  useEditorHighlightTarget(highlightTarget, sectionId, onClearHighlight)
  const layoutItem = document.section_layout?.find((item) => item.section_id === sectionId)
  const customSection = document.custom_sections?.find((item) => item.id === sectionId)

  if (!customSection || !layoutItem) {
    return (
      <div className="card journey-panel p-6 text-center text-content-secondary">
        This custom section was not found.
      </div>
    )
  }

  const defaultTitle = defaultSectionTitle('custom')
  const isHidden = (layoutItem.title ?? '').trim() === ''
  const isCustomized = !isHidden && layoutItem.title !== defaultTitle
  const highlightedEntryId =
    highlightTarget?.section === sectionId
      ? resolveHighlightedCustomEntryId(customSection.entries, highlightTarget)
      : null

  const handleTitleChange = (newTitle: string) => {
    const next = structuredClone(document)
    const target = next.section_layout?.find((item) => item.section_id === sectionId)
    if (target) {
      target.title = newTitle
    }
    onChange(next)
  }

  const handleEntriesChange = (newEntries: StructuredResumeCustomEntry[]) => {
    const next = structuredClone(document)
    const target = next.custom_sections?.find((item) => item.id === sectionId)
    if (target) {
      target.entries = newEntries
    }
    onChange(next)
  }

  const headingControl = (
    <div
      data-testid={`custom-section-heading-${sectionId}`}
      className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border-theme/80 bg-surface-subtle px-2.5 py-1"
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <label
          htmlFor={`custom-heading-input-${sectionId}`}
          className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-content-muted"
        >
          PDF heading
        </label>
        <input
          id={`custom-heading-input-${sectionId}`}
          aria-label="Section heading in PDF"
          type="text"
          className="journey-input !min-h-7 !py-0.5 !px-2 text-xs font-medium w-40 sm:w-48"
          value={layoutItem.title}
          placeholder="e.g. Certifications, Leadership"
          onChange={(event) => handleTitleChange(event.target.value)}
        />
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {isHidden && (
          <span className="text-[11px] text-content-muted">
            Heading and divider line are omitted in the finished PDF.
          </span>
        )}
        {isHidden ? (
          <button
            type="button"
            onClick={() => handleTitleChange(defaultTitle)}
            className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 cursor-pointer"
          >
            Restore heading ("{defaultTitle}")
          </button>
        ) : isCustomized ? (
          <button
            type="button"
            onClick={() => handleTitleChange(defaultTitle)}
            className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400 cursor-pointer"
          >
            Reset to default ("{defaultTitle}")
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleTitleChange('')}
            className="text-xs font-medium text-content-secondary hover:text-content-primary cursor-pointer"
          >
            Hide heading & line
          </button>
        )}
        <button
          type="button"
          onClick={() => onDelete(sectionId)}
          className="inline-flex items-center gap-1 border-l border-border-theme pl-2 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400 cursor-pointer"
          title="Delete this custom section"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Delete section
        </button>
      </div>
    </div>
  )

  return (
    <div className="grid grid-cols-1 min-w-0 gap-3.5" data-section={sectionId} data-testid={`custom-section-editor-${sectionId}`}>
      <CustomEntries
        entries={customSection.entries}
        sectionTitle={layoutItem.title || 'Custom'}
        headingControl={headingControl}
        onChange={handleEntriesChange}
        highlightedEntryId={highlightedEntryId}
        highlightNonce={highlightTarget?.nonce}
        onOpenVaultDrawer={onOpenVaultDrawer}
        onRewriteBullet={onRewriteBullet}
        onSaveBulletToVault={onSaveBulletToVault}
        vaultRawContent={vaultRawContent}
        hasActiveJd={hasActiveJd}
      />
    </div>
  )
}

export function CustomEntries({
  entries,
  sectionTitle,
  headingControl,
  onChange,
  highlightedEntryId,
  highlightNonce,
  onOpenVaultDrawer,
  onRewriteBullet,
  onSaveBulletToVault,
  vaultRawContent,
  hasActiveJd = false,
}: {
  entries: StructuredResumeCustomEntry[]
  sectionTitle: string
  headingControl?: React.ReactNode
  onChange: (entries: StructuredResumeCustomEntry[]) => void
  highlightedEntryId?: string | null
  highlightNonce?: number
  onOpenVaultDrawer?: () => void
  onRewriteBullet?: (params: BulletAiRewriteParams) => Promise<InlineBulletRewriteResponse | null>
  onSaveBulletToVault?: (item: VaultAppendItem) => Promise<boolean>
  vaultRawContent?: string | null
  hasActiveJd?: boolean
}) {
  const entryLabel = (sectionTitle ?? '').trim() || 'Custom'
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    if (!highlightedEntryId) return
    setCollapsedIds((prev) => {
      if (!prev.has(highlightedEntryId)) return prev
      const next = new Set(prev)
      next.delete(highlightedEntryId)
      return next
    })
  }, [highlightedEntryId, highlightNonce])

  const isEntryExpanded = (entryId: string) => !collapsedIds.has(entryId)

  const toggleEntryExpanded = (entryId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (next.has(entryId)) next.delete(entryId)
      else next.add(entryId)
      return next
    })
  }

  const expandEntry = (entryId: string) => {
    setCollapsedIds((prev) => {
      if (!prev.has(entryId)) return prev
      const next = new Set(prev)
      next.delete(entryId)
      return next
    })
  }

  const safeEntries = entries ?? []
  const entryIds = safeEntries.map((e) => e.id)
  const allExpanded = entryIds.every((entryId) => isEntryExpanded(entryId))

  const toggleAll = () => {
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (allExpanded) {
        entryIds.forEach((entryId) => next.add(entryId))
      } else {
        entryIds.forEach((entryId) => next.delete(entryId))
      }
      return next
    })
  }

  function update(index: number, updates: Partial<StructuredResumeCustomEntry>) {
    onChange(safeEntries.map((entry, entryIndex) => (entryIndex === index ? { ...entry, ...updates } : entry)))
  }

  function move(index: number, offset: -1 | 1) {
    const destination = index + offset
    if (destination < 0 || destination >= safeEntries.length) return
    const next = structuredClone(safeEntries)
    const [moved] = next.splice(index, 1)
    next.splice(destination, 0, moved)
    onChange(next)
  }

  function duplicate(index: number) {
    const source = structuredClone(safeEntries[index])
    const newId = id('custom-entry')
    const duplicateEntry: StructuredResumeCustomEntry = {
      ...source,
      id: newId,
      links: (source.links ?? []).map((link) => ({ ...link, id: id('custom-link') })),
      bullets: (source.bullets ?? []).map((bullet) => ({ ...bullet, id: id('custom-bullet') })),
    }
    const next = [...safeEntries]
    next.splice(index + 1, 0, duplicateEntry)
    expandEntry(newId)
    onChange(next)
  }

  return (
    <div className="grid grid-cols-1 min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h2 className="journey-heading">{entryLabel}</h2>
          {headingControl}
        </div>
        <div className="flex items-center gap-1.5">
          {safeEntries.length >= 1 && (
            <button
              type="button"
              aria-expanded={allExpanded}
              onClick={toggleAll}
              className="inline-flex min-h-8 items-center rounded-lg px-2.5 py-1 text-xs font-medium text-content-muted hover:bg-surface-hover hover:text-content-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 cursor-pointer"
            >
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          )}
          <button
            type="button"
            className="journey-btn-quiet !min-h-8 !py-1 !px-2.5 text-xs no-underline"
            onClick={() => {
              const newId = id('custom-entry')
              expandEntry(newId)
              onChange([
                ...safeEntries,
                { id: newId, heading: '', links: [], bullets: [] },
              ])
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add entry
          </button>
        </div>
      </div>

      {safeEntries.length === 0 ? (
        <div
          data-testid={`empty-custom-section-${entryLabel.toLowerCase().replace(/\s+/g, '-')}`}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border-theme bg-surface-subtle/70 px-4 py-3.5 text-xs text-content-secondary"
        >
          <span>No {entryLabel.toLowerCase()} entries added yet.</span>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenVaultDrawer && (
              <button
                type="button"
                onClick={onOpenVaultDrawer}
                className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface px-2.5 py-1 text-xs font-medium text-content-secondary hover:border-brand-400 hover:text-brand-700 dark:hover:text-sky-300 cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Browse Career Vault</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const newId = id('custom-entry')
                expandEntry(newId)
                onChange([{ id: newId, heading: '', links: [], bullets: [] }])
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface px-2.5 py-1 text-xs font-semibold text-brand-600 hover:border-brand-400 hover:text-brand-700 dark:text-sky-400 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add first entry</span>
            </button>
          </div>
        </div>
      ) : (
        safeEntries.map((entry, index) => {
          const bulletCount = (entry.bullets ?? []).filter((b) => b.text.trim()).length
          const summaryMeta = summarizeMeta([
            entry.subheading,
            formatEntryDateRange(entry.start_date, entry.end_date),
            bulletCount > 0 ? `${bulletCount} bullet${bulletCount === 1 ? '' : 's'}` : null,
          ])
          const title = (entry.heading ?? '').trim() || `Entry ${index + 1}`
          const expanded = isEntryExpanded(entry.id)

          return (
            <CustomEntryCard
              key={entry.id}
              entry={entry}
              index={index}
              count={safeEntries.length}
              entryLabel={entryLabel}
              title={title}
              summaryMeta={summaryMeta}
              expanded={expanded}
              onToggleExpand={() => toggleEntryExpanded(entry.id)}
              onRevealFromFind={() => expandEntry(entry.id)}
              onMove={(offset) => move(index, offset)}
              onDuplicate={() => duplicate(index)}
              onRemove={() => onChange(safeEntries.filter((_, entryIndex) => entryIndex !== index))}
              onUpdate={(updates) => update(index, updates)}
              onRewriteBullet={onRewriteBullet}
              onSaveBulletToVault={onSaveBulletToVault}
              vaultRawContent={vaultRawContent}
              hasActiveJd={hasActiveJd}
            />
          )
        })
      )}
    </div>
  )
}

function CustomEntryCard({
  entry,
  index,
  count,
  entryLabel,
  title,
  summaryMeta,
  expanded,
  onToggleExpand,
  onRevealFromFind,
  onMove,
  onDuplicate,
  onRemove,
  onUpdate,
  onRewriteBullet,
  onSaveBulletToVault,
  vaultRawContent,
  hasActiveJd = false,
}: {
  entry: StructuredResumeCustomEntry
  index: number
  count: number
  entryLabel: string
  title: string
  summaryMeta?: string
  expanded: boolean
  onToggleExpand: () => void
  onRevealFromFind: () => void
  onMove: (offset: -1 | 1) => void
  onDuplicate: () => void
  onRemove: () => void
  onUpdate: (updates: Partial<StructuredResumeCustomEntry>) => void
  onRewriteBullet?: (params: BulletAiRewriteParams) => Promise<InlineBulletRewriteResponse | null>
  onSaveBulletToVault?: (item: VaultAppendItem) => Promise<boolean>
  vaultRawContent?: string | null
  hasActiveJd?: boolean
}) {
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const bodyId = useId()

  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    const handleBeforeMatch = () => onRevealFromFind()
    el.addEventListener('beforematch', handleBeforeMatch)
    return () => el.removeEventListener('beforematch', handleBeforeMatch)
  }, [onRevealFromFind])

  return (
    <section
      data-entry-id={entry.id}
      className="grid grid-cols-1 min-w-0 rounded-xl border border-border-theme bg-surface-subtle transition-shadow duration-200"
    >
      <div className={`flex min-w-0 items-center justify-between gap-2 px-3.5 ${expanded ? 'pt-3 pb-2' : 'py-2.5'}`}>
        <h3 className="min-w-0 flex-1">
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={bodyId}
            onClick={onToggleExpand}
            className="group flex w-full min-w-0 items-center gap-2 rounded-lg py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
          >
            <ChevronDown
              aria-hidden="true"
              className={`h-4 w-4 shrink-0 text-content-muted transition-transform duration-150 motion-reduce:transition-none ${
                expanded ? 'rotate-0' : '-rotate-90'
              }`}
            />
            <span className="min-w-0 flex-1">
              <span className="journey-subheading block truncate group-hover:text-brand-700 dark:group-hover:text-sky-300 transition-colors">
                {title}
              </span>
              {summaryMeta && (
                <span className="block truncate text-xs font-normal text-content-muted">
                  {summaryMeta}
                </span>
              )}
            </span>
          </button>
        </h3>
        <div className="flex shrink-0 items-center gap-1">
          <IconButton label={`Move ${entryLabel} entry ${index + 1} earlier`} disabled={index === 0} onClick={() => onMove(-1)}>
            <ArrowUp className="h-4 w-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={`Move ${entryLabel} entry ${index + 1} later`} disabled={index === count - 1} onClick={() => onMove(1)}>
            <ArrowDown className="h-4 w-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={`Duplicate ${entryLabel} entry ${index + 1}`} onClick={onDuplicate}>
            <Copy className="h-4 w-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={`Remove ${entryLabel} entry ${index + 1}`} tone="danger" onClick={onRemove}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        </div>
      </div>

      <div
        ref={bodyRef}
        id={bodyId}
        hidden={expanded ? undefined : ('until-found' as unknown as boolean)}
        className={
          expanded
            ? 'grid grid-cols-1 min-w-0 gap-3.5 border-t border-border-theme/70 px-4 pb-4 pt-3.5'
            : 'hidden'
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={`${entryLabel} entry ${index + 1} heading`} value={text(entry.heading)} onChange={(value) => onUpdate({ heading: value })} />
          <Field label={`${entryLabel} entry ${index + 1} subheading`} value={text(entry.subheading)} onChange={(value) => onUpdate({ subheading: value })} />
          <Field label={`${entryLabel} entry ${index + 1} location`} value={text(entry.location)} onChange={(value) => onUpdate({ location: value })} />
          <Field label={`${entryLabel} entry ${index + 1} start date`} value={text(entry.start_date)} onChange={(value) => onUpdate({ start_date: value })} />
          <Field label={`${entryLabel} entry ${index + 1} end date`} value={text(entry.end_date)} onChange={(value) => onUpdate({ end_date: value })} />
        </div>
        <label className="block">
          <span className="journey-label">{entryLabel} entry {index + 1} description</span>
          <textarea
            className="journey-input min-h-24 resize-y"
            value={text(entry.description)}
            onChange={(event) => onUpdate({ description: event.target.value })}
          />
        </label>
        <CustomLinks links={entry.links} onChange={(links) => onUpdate({ links })} label={`${entryLabel} entry ${index + 1}`} />
        <CustomBullets
          bullets={entry.bullets}
          onChange={(bullets) => onUpdate({ bullets })}
          label={`${entryLabel} entry ${index + 1}`}
          section={entryLabel}
          entryTitle={entry.heading}
          entrySubtitle={entry.subheading}
          onRewriteBullet={onRewriteBullet}
          onSaveBulletToVault={onSaveBulletToVault}
          vaultRawContent={vaultRawContent}
          hasActiveJd={hasActiveJd}
        />
      </div>
    </section>
  )
}

function CustomLinks({ links, onChange, label }: { links: StructuredResumeLink[]; onChange: (links: StructuredResumeLink[]) => void; label: string }) {
  return (
    <div className="grid grid-cols-1 min-w-0 gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-content-secondary">Links</span>
        <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-600 dark:text-brand-400" onClick={() => onChange([...(links ?? []), { id: id('custom-link'), label: '', url: '' }])}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add link
        </button>
      </div>
      {(links ?? []).map((link, index) => (
        <div key={link.id} className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
          <input aria-label={`${label} link ${index + 1} label`} className={fieldClass} value={link.label} onChange={(event) => onChange((links ?? []).map((item) => item.id === link.id ? { ...item, label: event.target.value } : item))} />
          <input aria-label={`${label} link ${index + 1} URL`} type="url" className={fieldClass} value={link.url} onChange={(event) => onChange((links ?? []).map((item) => item.id === link.id ? { ...item, url: event.target.value } : item))} />
          <IconButton label={`Remove ${label} link ${index + 1}`} tone="danger" onClick={() => onChange((links ?? []).filter((item) => item.id !== link.id))}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </IconButton>
        </div>
      ))}
    </div>
  )
}

function CustomBullets({
  bullets,
  onChange,
  label,
  section = 'custom',
  entryTitle,
  entrySubtitle,
  onRewriteBullet,
  onSaveBulletToVault,
  vaultRawContent,
  hasActiveJd = false,
}: {
  bullets: StructuredResumeBullet[]
  onChange: (bullets: StructuredResumeBullet[]) => void
  label: string
  section?: string
  entryTitle?: string | null
  entrySubtitle?: string | null
  onRewriteBullet?: (params: BulletAiRewriteParams) => Promise<InlineBulletRewriteResponse | null>
  onSaveBulletToVault?: (item: VaultAppendItem) => Promise<boolean>
  vaultRawContent?: string | null
  hasActiveJd?: boolean
}) {
  const [focusedBulletId, setFocusedBulletId] = useState<string | null>(null)
  const [rewritingId, setRewritingId] = useState<string | null>(null)
  const [savingVaultId, setSavingVaultId] = useState<string | null>(null)
  const [savedVaultIds, setSavedVaultIds] = useState<Set<string>>(() => new Set())
  const [rewriteResults, setRewriteResults] = useState<
    Record<string, { action: InlineBulletRewriteAction; result: InlineBulletRewriteResponse }>
  >({})
  const [rewriteErrors, setRewriteErrors] = useState<Record<string, string>>({})
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({})
  const safeBullets = bullets ?? []
  const { highlightedBulletId, revealBullet } = useBulletReveal(safeBullets, textareaRefs)

  function handleAddBullet() {
    const lastBullet = safeBullets[safeBullets.length - 1]
    if (lastBullet && !lastBullet.text.trim()) {
      revealBullet(lastBullet.id)
      return
    }
    const newBulletId = id('custom-bullet')
    onChange([...safeBullets, { id: newBulletId, text: '' }])
    revealBullet(newBulletId)
  }

  async function handleSaveSingleBulletToVault(bulletId: string, bulletText: string) {
    if (!onSaveBulletToVault || !bulletText.trim() || savingVaultId === bulletId) return
    setSavingVaultId(bulletId)
    try {
      const ok = await onSaveBulletToVault({
        bullet: bulletText.trim(),
        section,
        entry_title: entryTitle ?? null,
      })
      if (ok) {
        setSavedVaultIds((prev) => new Set([...prev, bulletId]))
      }
    } finally {
      setSavingVaultId((current) => (current === bulletId ? null : current))
    }
  }

  async function runBulletRewrite(bulletId: string, bulletText: string, action: InlineBulletRewriteAction) {
    if (!onRewriteBullet || !bulletText.trim()) return
    setRewritingId(bulletId)
    setRewriteErrors((prev) => {
      if (!(bulletId in prev)) return prev
      const next = { ...prev }
      delete next[bulletId]
      return next
    })
    try {
      const response = await onRewriteBullet({
        bulletText,
        action,
        section,
        entryTitle,
        entrySubtitle,
      })
      if (response) {
        setRewriteResults((prev) => ({ ...prev, [bulletId]: { action, result: response } }))
      }
    } catch (caught) {
      setRewriteErrors((prev) => ({
        ...prev,
        [bulletId]: caught instanceof Error ? caught.message : 'Could not rewrite this bullet right now.',
      }))
    } finally {
      setRewritingId((current) => (current === bulletId ? null : current))
    }
  }

  const formatActiveBullet = (marker: '**' | '*', targetBulletId?: string) => {
    const activeId = targetBulletId ?? focusedBulletId ?? safeBullets[safeBullets.length - 1]?.id
    if (!activeId) return
    const targetBullet = safeBullets.find((b) => b.id === activeId)
    if (!targetBullet) return
    const el = textareaRefs.current[activeId]
    const start = el ? el.selectionStart ?? targetBullet.text.length : targetBullet.text.length
    const end = el ? el.selectionEnd ?? targetBullet.text.length : targetBullet.text.length
    const result = applyMarkdownWrap(targetBullet.text, start, end, marker)
    onChange(safeBullets.map((item) => (item.id === activeId ? { ...item, text: result.text } : item)))
    queueMicrotask(() => {
      const node = textareaRefs.current[activeId]
      if (!node) return
      node.focus()
      node.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  return (
    <div className="grid grid-cols-1 min-w-0 gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-content-secondary">Bullets</span>
          <span className="text-xs text-content-muted">
            (XYZ formula: Accomplished [X], measured by [Y], by doing [Z])
          </span>
          <div className="inline-flex items-center gap-0.5 rounded-md border border-border-theme bg-surface-subtle p-0.5 text-[11px] font-mono">
            <button
              type="button"
              aria-label={`Bold ${label} bullets`}
              title="Wrap selection in **bold** (Cmd/Ctrl+B)"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => formatActiveBullet('**')}
              className="rounded px-1.5 py-0.5 font-semibold text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-colors cursor-pointer"
            >
              **bold**
            </button>
            <button
              type="button"
              aria-label={`Italic ${label} bullets`}
              title="Wrap selection in *italic* (Cmd/Ctrl+I)"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => formatActiveBullet('*')}
              className="rounded px-1.5 py-0.5 italic text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-colors cursor-pointer"
            >
              *italic*
            </button>
          </div>
        </div>
        <button type="button" className="journey-btn-quiet no-underline" onClick={handleAddBullet}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add bullet
        </button>
      </div>
      {safeBullets.map((bullet, index) => {
        const lengthHint = analyzeBulletLength(bullet.text)
        const siblingTexts = safeBullets.filter((item) => item.id !== bullet.id).map((item) => item.text)
        const earlierSiblings = safeBullets.slice(0, index).map((item) => item.text)
        const coach = analyzeBulletCoach(bullet.text, siblingTexts, {
          isLong: lengthHint?.tone === 'warn',
          earlierSiblings,
        })
        const showLengthHint = Boolean(lengthHint) && (focusedBulletId === bullet.id || lengthHint?.tone === 'warn')
        const showCoachTip =
          Boolean(coach.tip) &&
          !rewriteResults[bullet.id] &&
          (focusedBulletId === bullet.id || coach.tip?.tone === 'warn')
        const alreadyInVault =
          savedVaultIds.has(bullet.id) || (vaultRawContent ? isBulletInVault(bullet.text, vaultRawContent) : false)
        const isHighlighted = highlightedBulletId === bullet.id
        return (
          <div
            key={bullet.id}
            data-bullet-id={bullet.id}
            data-highlighted={isHighlighted ? 'true' : undefined}
            className={`group grid gap-2 md:grid-cols-[minmax(0,1fr)_auto] items-start transition-all duration-300 rounded-lg p-1 ${
              isHighlighted
                ? 'ring-2 ring-brand-500/80 dark:ring-sky-400/80 bg-brand-50/60 dark:bg-sky-950/35 shadow-sm shadow-brand-500/15'
                : ''
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  data-testid="bullet-marker"
                  className="mt-3.5 flex h-2 w-2 shrink-0 rounded-full bg-slate-500 dark:bg-slate-400 group-focus-within:bg-brand-500 dark:group-focus-within:bg-brand-400 group-focus-within:scale-125 transition-all"
                  aria-hidden="true"
                />
                <textarea
                  ref={(node) => {
                    textareaRefs.current[bullet.id] = node
                    autoResizeBulletTextarea(node)
                  }}
                  rows={2}
                  aria-label={`${label} bullet ${index + 1}`}
                  className="journey-input !min-h-14 !py-1.5 !px-3 !text-sm resize-y flex-1"
                  placeholder="Accomplished [X] as measured by [Y], by doing [Z]..."
                  value={bullet.text}
                  onFocus={() => setFocusedBulletId(bullet.id)}
                  onBlur={() => setFocusedBulletId((current) => (current === bullet.id ? null : current))}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
                      const key = event.key.toLowerCase()
                      if (key === 'b') {
                        event.preventDefault()
                        formatActiveBullet('**', bullet.id)
                      } else if (key === 'i') {
                        event.preventDefault()
                        formatActiveBullet('*', bullet.id)
                      } else if (event.key === 'Enter') {
                        event.preventDefault()
                        const newBulletId = id('custom-bullet')
                        const next = [...safeBullets]
                        next.splice(index + 1, 0, { id: newBulletId, text: '' })
                        onChange(next)
                        revealBullet(newBulletId)
                      }
                    }
                  }}
                  onChange={(event) => {
                    autoResizeBulletTextarea(event.currentTarget)
                    onChange(safeBullets.map((item) => item.id === bullet.id ? { ...item, text: event.target.value } : item))
                  }}
                />
              </div>
              {(showLengthHint || showCoachTip) && (
                <div className="mt-1 pl-4.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium">
                  {showLengthHint && lengthHint && (
                    <span
                      data-testid={`bullet-length-hint-${bullet.id}`}
                      className={`tabular-nums ${
                        lengthHint.tone === 'warn'
                          ? 'text-amber-700 dark:text-amber-300'
                          : lengthHint.tone === 'good'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-content-muted'
                      }`}
                    >
                      {lengthHint.label}
                    </span>
                  )}
                  {showCoachTip && coach.tip && (
                    <span
                      data-testid={`bullet-coach-${bullet.id}`}
                      className="inline-flex flex-wrap items-center gap-1.5"
                    >
                      {coach.tip.kind !== 'long_bullet' && (
                        <span
                          className={
                            coach.tip.tone === 'warn'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-content-muted'
                          }
                        >
                          {coach.tip.message}
                        </span>
                      )}
                      {coach.tip.kind === 'duplicate_bullet' && (
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => onChange(safeBullets.filter((item) => item.id !== bullet.id))}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/40 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100/80 dark:text-rose-300 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Remove duplicate</span>
                        </button>
                      )}
                      {onRewriteBullet && coach.tip.aiAction && coach.tip.aiLabel && (
                        <button
                          type="button"
                          disabled={rewritingId === bullet.id}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => void runBulletRewrite(bullet.id, bullet.text, coach.tip!.aiAction!)}
                          className="inline-flex items-center gap-1 rounded-md border border-brand-200 dark:border-sky-800/70 bg-brand-50/70 dark:bg-sky-950/40 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700 hover:bg-brand-100/80 dark:text-sky-300 dark:hover:bg-sky-900/50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {rewritingId === bullet.id ? (
                            <LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{coach.tip.aiLabel}</span>
                        </button>
                      )}
                    </span>
                  )}
                </div>
              )}
              {rewriteErrors[bullet.id] && (
                <p role="alert" className="mt-1.5 ml-4.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 text-xs text-rose-800 dark:text-rose-200">
                  {rewriteErrors[bullet.id]}
                </p>
              )}
              {rewriteResults[bullet.id] && (
                <InlineBulletRewriteCard
                  result={rewriteResults[bullet.id].result}
                  action={rewriteResults[bullet.id].action}
                  loading={rewritingId === bullet.id}
                  onApply={() => {
                    const improvedText = rewriteResults[bullet.id].result.improved
                    onChange(safeBullets.map((item) => (item.id === bullet.id ? { ...item, text: improvedText } : item)))
                    setRewriteResults((prev) => {
                      const next = { ...prev }
                      delete next[bullet.id]
                      return next
                    })
                  }}
                  onRetry={() => void runBulletRewrite(bullet.id, bullet.text, rewriteResults[bullet.id].action)}
                  onDismiss={() =>
                    setRewriteResults((prev) => {
                      const next = { ...prev }
                      delete next[bullet.id]
                      return next
                    })
                  }
                />
              )}
            </div>
            <div className="flex flex-wrap gap-1 shrink-0 pt-0.5">
              {onRewriteBullet && (
                <BulletAiTrigger
                  bulletLabel={`${label} bullet ${index + 1}`}
                  bulletText={bullet.text}
                  loading={rewritingId === bullet.id}
                  hasActiveJd={hasActiveJd}
                  onSelectAction={(action) => void runBulletRewrite(bullet.id, bullet.text, action)}
                />
              )}
              {onSaveBulletToVault && (
                <button
                  type="button"
                  disabled={savingVaultId === bullet.id || alreadyInVault || bullet.text.trim().length < 12}
                  aria-label={
                    alreadyInVault
                      ? `${label} bullet ${index + 1} saved in Career Vault`
                      : `Save ${label} bullet ${index + 1} to Career Vault`
                  }
                  title={
                    alreadyInVault
                      ? 'Already saved in Career Vault'
                      : coach.hasMetric
                        ? 'Save this quantified bullet to Career Vault'
                        : 'Save bullet to Career Vault'
                  }
                  onClick={() => void handleSaveSingleBulletToVault(bullet.id, bullet.text)}
                  className={`journey-btn-quiet !min-h-8 h-8 w-8 px-1.5 no-underline disabled:opacity-45 ${
                    alreadyInVault
                      ? 'text-emerald-600 dark:text-emerald-400 !opacity-80'
                      : coach.hasMetric
                        ? 'text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300'
                        : 'text-content-muted hover:text-brand-700 dark:hover:text-sky-300'
                  }`}
                >
                  {savingVaultId === bullet.id ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : alreadyInVault ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
              <IconButton label={`Move ${label} bullet ${index + 1} earlier`} disabled={index === 0} onClick={() => onChange(moveItem(safeBullets, index, -1))}>
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Move ${label} bullet ${index + 1} later`} disabled={index === safeBullets.length - 1} onClick={() => onChange(moveItem(safeBullets, index, 1))}>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Duplicate ${label} bullet ${index + 1}`} onClick={() => { const dupId = id('custom-bullet'); const next = [...safeBullets]; next.splice(index + 1, 0, { ...bullet, id: dupId }); onChange(next); revealBullet(dupId) }}>
                <Copy className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Remove ${label} bullet ${index + 1}`} tone="danger" onClick={() => onChange(safeBullets.filter((item) => item.id !== bullet.id))}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>
          </div>
        )
      })}
      {safeBullets.length >= 2 && (
        <div className="pl-5 pt-0.5">
          <button
            type="button"
            onClick={handleAddBullet}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-theme px-3 py-1.5 text-xs font-semibold text-brand-600 hover:border-brand-400 hover:bg-brand-50/60 dark:text-sky-400 dark:hover:border-sky-500/70 dark:hover:bg-sky-950/35 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add another bullet</span>
          </button>
        </div>
      )}
    </div>
  )
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const inputId = useId()
  const isEndDate = label.toLowerCase().includes('end date')
  const isPresent = value.trim().toLowerCase() === 'present'

  if (!isEndDate) {
    return (
      <label className="block min-w-0">
        <span className="journey-label !mb-1 !text-xs">{label}</span>
        <input className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)} />
      </label>
    )
  }

  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="journey-label !mb-0 !text-xs">
          {label}
        </label>
        <button
          type="button"
          aria-pressed={isPresent}
          onClick={() => onChange(isPresent ? '' : 'Present')}
          title={isPresent ? 'Clear Present end date' : 'Set end date to Present'}
          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            isPresent
              ? 'bg-brand-600 text-white dark:bg-sky-500 dark:text-slate-950'
              : 'border border-border-theme bg-surface text-content-muted hover:border-brand-400 hover:text-brand-700 dark:hover:text-sky-300'
          }`}
        >
          Present
        </button>
      </div>
      <input id={inputId} className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)} />
    </div>
  )
}

function IconButton({ label, disabled = false, tone = 'default', onClick, children }: { label: string; disabled?: boolean; tone?: 'default' | 'danger'; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`${tone === 'danger' ? 'journey-btn-danger' : 'journey-btn-quiet'} !min-h-8 h-8 w-8 px-1.5 no-underline`}
    >
      {children}
    </button>
  )
}

function moveItem<T>(items: T[], index: number, offset: -1 | 1): T[] {
  const destination = index + offset
  if (destination < 0 || destination >= items.length) return items
  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(destination, 0, moved)
  return next
}
