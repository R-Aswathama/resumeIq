import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from 'lucide-react'
import { defaultSectionTitle } from './resumeDraft'
import type {
  StructuredResume,
  StructuredResumeBullet,
  StructuredResumeCustomEntry,
  StructuredResumeLink,
  StructuredResumeSectionLayout,
} from '../../types'

interface FlexibleSectionsEditorProps {
  document: StructuredResume
  onChange: (document: StructuredResume) => void
  onSelectTab?: (tab: string) => void
  onAddCustomSection?: () => void
}

const fieldClass = 'journey-input'

function id(prefix: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  return `${prefix}-${suffix}`
}

function copy(document: StructuredResume): StructuredResume {
  return structuredClone(document)
}

function text(value: string | null | undefined): string {
  return value ?? ''
}

export default function FlexibleSectionsEditor({
  document,
  onChange,
  onSelectTab,
  onAddCustomSection,
}: FlexibleSectionsEditorProps) {
  const layout = document.section_layout ?? []

  function changeLayout(index: number, updates: Partial<StructuredResumeSectionLayout>) {
    const next = copy(document)
    next.section_layout![index] = { ...next.section_layout![index], ...updates }
    onChange(next)
  }

  function moveSection(index: number, offset: -1 | 1) {
    const destination = index + offset
    if (destination < 0 || destination >= layout.length) return
    const next = copy(document)
    const [moved] = next.section_layout!.splice(index, 1)
    next.section_layout!.splice(destination, 0, moved)
    onChange(next)
  }

  function addCustomSection() {
    if (onAddCustomSection) {
      onAddCustomSection()
      return
    }
    const sectionId = id('custom')
    const next = copy(document)
    next.custom_sections = [
      ...(next.custom_sections ?? []),
      { id: sectionId, entries: [] },
    ]
    next.section_layout = [
      ...(next.section_layout ?? []),
      {
        section_id: sectionId,
        section_type: 'custom',
        title: 'Custom section',
        visible: true,
      },
    ]
    onChange(next)
    onSelectTab?.(sectionId)
  }

  function removeCustomSection(sectionId: string) {
    const next = copy(document)
    next.custom_sections = (next.custom_sections ?? []).filter((section) => section.id !== sectionId)
    next.section_layout = (next.section_layout ?? []).filter((item) => item.section_id !== sectionId)
    onChange(next)
  }

  function updateCustomEntries(sectionId: string, entries: StructuredResumeCustomEntry[]) {
    const next = copy(document)
    const section = next.custom_sections?.find((item) => item.id === sectionId)
    if (!section) return
    section.entries = entries
    onChange(next)
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="journey-heading">Sections</h2>
          <p className="journey-copy mt-1">
            Rename, show, hide, and arrange sections without deleting their content. Leave a title blank to hide its header and line in the PDF.
          </p>
        </div>
        <button type="button" onClick={addCustomSection} className="journey-btn-quiet no-underline">
          <Plus className="h-4 w-4" aria-hidden="true" /> Add custom section
        </button>
      </div>

      <ol className="border-y border-slate-200">
        {layout.map((item, index) => {
          const customSection = item.section_type === 'custom'
            ? document.custom_sections?.find((section) => section.id === item.section_id)
            : undefined
          return (
            <li key={item.section_id} className="border-b border-border-theme py-4 last:border-b-0">
              <div className="grid gap-3 sm:grid-cols-[2rem_minmax(12rem,1fr)_auto] sm:items-end">
                <span className="text-sm text-content-faint">{index + 1}</span>
                <div>
                  <div className="flex items-center justify-between">
                    <label htmlFor={`section-title-${index + 1}`} className="journey-label !mb-0">
                      Section title {index + 1}
                    </label>
                    {item.title ? (
                      <button
                        type="button"
                        onClick={() => changeLayout(index, { title: '' })}
                        className="text-xs text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
                        title="Hide header and divider line in PDF"
                      >
                        Hide header
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => changeLayout(index, { title: defaultSectionTitle(item.section_type) })}
                        className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 cursor-pointer"
                        title="Restore default header"
                      >
                        Restore default
                      </button>
                    )}
                  </div>
                  <input
                    id={`section-title-${index + 1}`}
                    aria-label={`Section title ${index + 1}`}
                    className={`${fieldClass} mt-1`}
                    value={item.title}
                    placeholder={`${defaultSectionTitle(item.section_type)} (leave blank to hide header)`}
                    onChange={(event) => changeLayout(index, { title: event.target.value })}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {customSection && onSelectTab && (
                    <button
                      type="button"
                      onClick={() => onSelectTab(item.section_id)}
                      className="journey-btn-quiet text-xs font-semibold px-2.5 h-11 inline-flex items-center gap-1"
                      title="Edit entries in dedicated tab"
                    >
                      Edit content →
                    </button>
                  )}
                  <label className="inline-flex min-h-11 items-center gap-2 px-2 text-sm font-medium text-content-secondary">
                    <input
                      type="checkbox"
                      aria-label={`Show ${item.title || 'section'} in PDF`}
                      checked={item.visible}
                      onChange={(event) => changeLayout(index, { visible: event.target.checked })}
                    />
                    <span aria-hidden="true">Show in PDF</span>
                  </label>
                  <IconButton
                    label={`Move ${item.title || 'section'} earlier`}
                    disabled={index === 0}
                    onClick={() => moveSection(index, -1)}
                  >
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Move ${item.title || 'section'} later`}
                    disabled={index === layout.length - 1}
                    onClick={() => moveSection(index, 1)}
                  >
                    <ArrowDown className="h-4 w-4" aria-hidden="true" />
                  </IconButton>
                  {customSection && (
                    <IconButton label={`Remove ${item.title || 'custom section'}`} tone="danger" onClick={() => removeCustomSection(item.section_id)}>
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </IconButton>
                  )}
                </div>
              </div>

              {customSection && (
                <details className="mt-4 border-t border-slate-200 pt-3" open>
                  <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand-700">
                    Edit {item.title || 'custom section'} content
                  </summary>
                  <CustomEntries
                    entries={customSection.entries}
                    sectionTitle={item.title}
                    onChange={(entries) => updateCustomEntries(customSection.id, entries)}
                  />
                </details>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

export function CustomEntries({ entries, sectionTitle, onChange }: { entries: StructuredResumeCustomEntry[]; sectionTitle: string; onChange: (entries: StructuredResumeCustomEntry[]) => void }) {
  const entryLabel = sectionTitle.trim() || 'Custom'

  function update(index: number, updates: Partial<StructuredResumeCustomEntry>) {
    onChange(entries.map((entry, entryIndex) => entryIndex === index ? { ...entry, ...updates } : entry))
  }

  function move(index: number, offset: -1 | 1) {
    const destination = index + offset
    if (destination < 0 || destination >= entries.length) return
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
      links: source.links.map((link) => ({ ...link, id: id('custom-link') })),
      bullets: source.bullets.map((bullet) => ({ ...bullet, id: id('custom-bullet') })),
    }
    const next = [...entries]
    next.splice(index + 1, 0, duplicateEntry)
    onChange(next)
  }

  return (
    <div className="grid gap-4 pt-2">
      <div className="flex justify-end">
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700"
          onClick={() => onChange([
            ...entries,
            { id: id('custom-entry'), heading: '', links: [], bullets: [] },
          ])}
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> Add entry
        </button>
      </div>

      {entries.map((entry, index) => (
        <section key={entry.id} className="border-t border-border-theme pt-4 first:border-t-0 first:pt-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-content-primary">Entry {index + 1}</h3>
            <div className="flex gap-1">
              <IconButton label={`Move ${entryLabel} entry ${index + 1} earlier`} disabled={index === 0} onClick={() => move(index, -1)}>
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Move ${entryLabel} entry ${index + 1} later`} disabled={index === entries.length - 1} onClick={() => move(index, 1)}>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Duplicate ${entryLabel} entry ${index + 1}`} onClick={() => duplicate(index)}>
                <Copy className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Remove ${entryLabel} entry ${index + 1}`} tone="danger" onClick={() => onChange(entries.filter((_, entryIndex) => entryIndex !== index))}>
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
        <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-600 dark:text-brand-400" onClick={() => onChange([...links, { id: id('custom-link'), label: '', url: '' }])}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add link
        </button>
      </div>
      {links.map((link, index) => (
        <div key={link.id} className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[10rem_minmax(0,1fr)_auto]">
          <input aria-label={`${label} link ${index + 1} label`} className={fieldClass} value={link.label} onChange={(event) => onChange(links.map((item) => item.id === link.id ? { ...item, label: event.target.value } : item))} />
          <input aria-label={`${label} link ${index + 1} URL`} type="url" className={fieldClass} value={link.url} onChange={(event) => onChange(links.map((item) => item.id === link.id ? { ...item, url: event.target.value } : item))} />
          <IconButton label={`Remove ${label} link ${index + 1}`} tone="danger" onClick={() => onChange(links.filter((item) => item.id !== link.id))}>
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
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-content-secondary">Bullets</span>
        <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-600 dark:text-brand-400" onClick={() => onChange([...bullets, { id: id('custom-bullet'), text: '' }])}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add bullet
        </button>
      </div>
      {bullets.map((bullet, index) => (
        <div key={bullet.id} className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto]">
          <textarea aria-label={`${label} bullet ${index + 1}`} className="journey-input min-h-20 resize-y" value={bullet.text} onChange={(event) => onChange(bullets.map((item) => item.id === bullet.id ? { ...item, text: event.target.value } : item))} />
          <div className="flex flex-wrap gap-1">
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
