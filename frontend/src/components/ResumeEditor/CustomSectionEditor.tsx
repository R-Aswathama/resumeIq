import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react'
import type {
  StructuredResume,
  StructuredResumeBullet,
  StructuredResumeCustomEntry,
  StructuredResumeLink,
} from '../../types'
import { defaultSectionTitle } from './resumeDraft'
import { useEditorHighlightTarget, type HighlightTarget } from './ResumeSectionEditor'

interface CustomSectionEditorProps {
  sectionId: string
  document: StructuredResume
  onChange: (document: StructuredResume) => void
  onDelete: (sectionId: string) => void
  highlightTarget?: HighlightTarget | null
  onClearHighlight?: () => void
}

const fieldClass = 'journey-input'

function id(prefix: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  return `${prefix}-${suffix}`
}

function text(value: string | null | undefined): string {
  return value ?? ''
}

export default function CustomSectionEditor({
  sectionId,
  document,
  onChange,
  onDelete,
  highlightTarget,
  onClearHighlight,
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

  return (
    <div className="grid gap-6" data-section={sectionId} data-testid={`custom-section-editor-${sectionId}`}>
      <div
        data-testid={`custom-section-heading-${sectionId}`}
        className="rounded-xl border border-border-theme bg-surface p-3.5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor={`custom-heading-input-${sectionId}`}
            className="text-xs font-semibold uppercase tracking-wider text-content-secondary"
          >
            Section heading in PDF
          </label>
          <div className="flex items-center gap-2">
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
                className="text-xs font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                Hide heading & line
              </button>
            )}
            <button
              type="button"
              onClick={() => onDelete(sectionId)}
              className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-400 cursor-pointer ml-2 border-l border-border-theme pl-2"
              title="Delete this custom section"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Delete section
            </button>
          </div>
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <input
            id={`custom-heading-input-${sectionId}`}
            aria-label="Section heading in PDF"
            type="text"
            className="journey-input !py-1.5 text-sm"
            value={layoutItem.title}
            placeholder="e.g. Certifications, Leadership, Volunteering"
            onChange={(event) => handleTitleChange(event.target.value)}
          />
        </div>
        <p className="mt-1 text-xs text-content-secondary">
          {isHidden
            ? 'Heading and divider line are omitted in the finished PDF.'
            : 'Appears as the section title and dividing line in the PDF. Name this section (e.g. Certifications, Leadership, Volunteering).'}
        </p>
      </div>

      <div className="grid gap-3">
        <CustomEntries
          entries={customSection.entries}
          sectionTitle={layoutItem.title || 'Custom'}
          onChange={handleEntriesChange}
        />
      </div>
    </div>
  )
}

export function CustomEntries({
  entries,
  sectionTitle,
  onChange,
}: {
  entries: StructuredResumeCustomEntry[]
  sectionTitle: string
  onChange: (entries: StructuredResumeCustomEntry[]) => void
}) {
  const entryLabel = (sectionTitle ?? '').trim() || 'Custom'

  function update(index: number, updates: Partial<StructuredResumeCustomEntry>) {
    onChange((entries ?? []).map((entry, entryIndex) => (entryIndex === index ? { ...entry, ...updates } : entry)))
  }

  function move(index: number, offset: -1 | 1) {
    const destination = index + offset
    if (destination < 0 || destination >= (entries ?? []).length) return
    const next = structuredClone(entries)
    const [moved] = next.splice(index, 1)
    next.splice(destination, 0, moved)
    onChange(next)
  }

  function duplicate(index: number) {
    const source = structuredClone(entries[index])
    const duplicateEntry: StructuredResumeCustomEntry = {
      ...source,
      id: id('custom-entry'),
      links: (source.links ?? []).map((link) => ({ ...link, id: id('custom-link') })),
      bullets: (source.bullets ?? []).map((bullet) => ({ ...bullet, id: id('custom-bullet') })),
    }
    const next = [...(entries ?? [])]
    next.splice(index + 1, 0, duplicateEntry)
    onChange(next)
  }

  return (
    <div className="grid gap-4 pt-2">
      <div className="flex justify-end">
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700"
          onClick={() =>
            onChange([
              ...(entries ?? []),
              { id: id('custom-entry'), heading: '', links: [], bullets: [] },
            ])
          }
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add entry
        </button>
      </div>

      {(entries ?? []).map((entry, index) => (
        <section key={entry.id} data-entry-id={entry.id} className="rounded-lg border-t border-border-theme pt-4 first:border-t-0 first:pt-0 transition-shadow duration-200">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-content-primary">Entry {index + 1}</h3>
            <div className="flex gap-1">
              <IconButton label={`Move ${entryLabel} entry ${index + 1} earlier`} disabled={index === 0} onClick={() => move(index, -1)}>
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Move ${entryLabel} entry ${index + 1} later`} disabled={index === (entries ?? []).length - 1} onClick={() => move(index, 1)}>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Duplicate ${entryLabel} entry ${index + 1}`} onClick={() => duplicate(index)}>
                <Copy className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Remove ${entryLabel} entry ${index + 1}`} tone="danger" onClick={() => onChange((entries ?? []).filter((_, entryIndex) => entryIndex !== index))}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={`${entryLabel} entry ${index + 1} heading`} value={text(entry.heading)} onChange={(value) => update(index, { heading: value })} />
            <Field label={`${entryLabel} entry ${index + 1} subheading`} value={text(entry.subheading)} onChange={(value) => update(index, { subheading: value })} />
            <Field label={`${entryLabel} entry ${index + 1} location`} value={text(entry.location)} onChange={(value) => update(index, { location: value })} />
            <Field label={`${entryLabel} entry ${index + 1} start date`} value={text(entry.start_date)} onChange={(value) => update(index, { start_date: value })} />
            <Field label={`${entryLabel} entry ${index + 1} end date`} value={text(entry.end_date)} onChange={(value) => update(index, { end_date: value })} />
          </div>
          <label className="mt-3 block">
            <span className="journey-label">{entryLabel} entry {index + 1} description</span>
            <textarea
              className="journey-input min-h-24 resize-y"
              value={text(entry.description)}
              onChange={(event) => update(index, { description: event.target.value })}
            />
          </label>
          <CustomLinks links={entry.links} onChange={(links) => update(index, { links })} label={`${entryLabel} entry ${index + 1}`} />
          <CustomBullets bullets={entry.bullets} onChange={(bullets) => update(index, { bullets })} label={`${entryLabel} entry ${index + 1}`} />
        </section>
      ))}
    </div>
  )
}

function CustomLinks({ links, onChange, label }: { links: StructuredResumeLink[]; onChange: (links: StructuredResumeLink[]) => void; label: string }) {
  return (
    <div className="mt-3 grid gap-2">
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

function CustomBullets({ bullets, onChange, label }: { bullets: StructuredResumeBullet[]; onChange: (bullets: StructuredResumeBullet[]) => void; label: string }) {
  return (
    <div className="mt-3 grid gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-sm font-medium text-content-secondary">Bullets</span>
          <span className="text-xs text-content-muted">
            (XYZ formula: Accomplished [X], measured by [Y], by doing [Z])
          </span>
          <span className="inline-flex items-center gap-1 rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
            <span>**bold**</span>
            <span>*italic*</span>
          </span>
        </div>
        <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-600 dark:text-brand-400" onClick={() => onChange([...(bullets ?? []), { id: id('custom-bullet'), text: '' }])}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add bullet
        </button>
      </div>
      {(bullets ?? []).map((bullet, index) => (
        <div key={bullet.id} data-bullet-id={bullet.id} className="group grid gap-2 md:grid-cols-[minmax(0,1fr)_auto] items-start transition-all duration-300 rounded-lg p-1">
          <div className="flex items-start gap-2.5 min-w-0">
            <span
              data-testid="bullet-marker"
              className="mt-3.5 flex h-2 w-2 shrink-0 rounded-full bg-slate-400 dark:bg-slate-500 group-focus-within:bg-brand-500 dark:group-focus-within:bg-brand-400 group-focus-within:scale-125 transition-all"
              aria-hidden="true"
            />
            <textarea
              aria-label={`${label} bullet ${index + 1}`}
              className="journey-input min-h-20 resize-y flex-1"
              placeholder="Accomplished [X] as measured by [Y], by doing [Z]..."
              value={bullet.text}
              onChange={(event) => onChange(bullets.map((item) => item.id === bullet.id ? { ...item, text: event.target.value } : item))}
            />
          </div>
          <div className="flex flex-wrap gap-1 shrink-0 pt-0.5">
            <IconButton label={`Move ${label} bullet ${index + 1} earlier`} disabled={index === 0} onClick={() => onChange(moveItem(bullets, index, -1))}>
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </IconButton>
            <IconButton label={`Move ${label} bullet ${index + 1} later`} disabled={index === bullets.length - 1} onClick={() => onChange(moveItem(bullets, index, 1))}>
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </IconButton>
            <IconButton label={`Duplicate ${label} bullet ${index + 1}`} onClick={() => { const next = [...bullets]; next.splice(index + 1, 0, { ...bullet, id: id('custom-bullet') }); onChange(next) }}>
              <Copy className="h-4 w-4" aria-hidden="true" />
            </IconButton>
            <IconButton label={`Remove ${label} bullet ${index + 1}`} tone="danger" onClick={() => onChange(bullets.filter((item) => item.id !== bullet.id))}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </div>
        </div>
      ))}
    </div>
  )
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return <label><span className="journey-label">{label}</span><input className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)} /></label>
}

function IconButton({ label, disabled = false, tone = 'default', onClick, children }: { label: string; disabled?: boolean; tone?: 'default' | 'danger'; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={`${tone === 'danger' ? 'journey-btn-danger' : 'journey-btn-quiet'} h-11 w-11 px-2 no-underline`}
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
