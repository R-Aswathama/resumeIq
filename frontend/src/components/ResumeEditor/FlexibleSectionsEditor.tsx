import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { defaultSectionTitle } from './resumeDraft'
import type {
  StructuredResume,
  StructuredResumeSectionLayout,
} from '../../types'

export { CustomEntries } from './CustomSectionEditor'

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
        title: defaultSectionTitle('custom'),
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

  return (
    <div className="grid grid-cols-1 min-w-0 gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="journey-heading">Sections</h2>
          <p className="text-xs text-content-secondary mt-0.5">
            Rename, show, hide, and arrange sections without deleting their content. Leave a title blank to hide its header and line in the PDF.
          </p>
        </div>
        <button type="button" onClick={addCustomSection} className="journey-btn-quiet no-underline">
          <Plus className="h-4 w-4" aria-hidden="true" /> Add custom section
        </button>
      </div>

      <ol className="divide-y divide-border-theme rounded-xl border border-border-theme bg-surface-subtle">
        {layout.map((item, index) => {
          const defaultTitle = defaultSectionTitle(item.section_type)
          const isHidden = (item.title ?? '').trim() === ''
          const isCustomized = !isHidden && item.title !== defaultTitle
          const customSection = document.custom_sections?.find((section) => section.id === item.section_id)

          return (
            <li
              key={item.section_id}
              className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2"
              data-section={item.section_id}
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="w-4 shrink-0 text-center text-xs font-semibold tabular-nums text-content-muted">
                  {index + 1}
                </span>
                <label htmlFor={`section-title-${index + 1}`} className="sr-only">
                  Section title {index + 1}
                </label>
                <input
                  id={`section-title-${index + 1}`}
                  type="text"
                  className={`${fieldClass} !min-h-8 !py-1 !px-2.5 text-sm font-medium min-w-[7rem] flex-1`}
                  aria-label={`Section title ${index + 1}`}
                  placeholder={`${defaultTitle} (leave blank to hide header)`}
                  value={item.title}
                  onChange={(event) => changeLayout(index, { title: event.target.value })}
                />
                {isHidden ? (
                  <button
                    type="button"
                    onClick={() => changeLayout(index, { title: defaultTitle })}
                    className="shrink-0 whitespace-nowrap text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 cursor-pointer"
                  >
                    Restore default ({defaultTitle})
                  </button>
                ) : isCustomized ? (
                  <button
                    type="button"
                    onClick={() => changeLayout(index, { title: defaultTitle })}
                    className="shrink-0 whitespace-nowrap text-xs text-brand-600 hover:text-brand-700 dark:text-brand-400 cursor-pointer"
                  >
                    Reset to default ({defaultTitle})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => changeLayout(index, { title: '' })}
                    className="shrink-0 whitespace-nowrap text-xs text-content-muted hover:text-content-primary cursor-pointer"
                    title="Hide header and divider line in PDF"
                  >
                    Hide header
                  </button>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {customSection && onSelectTab && (
                  <button
                    type="button"
                    onClick={() => onSelectTab(item.section_id)}
                    className="journey-btn-quiet text-xs font-semibold px-2 h-8 inline-flex items-center gap-1 text-brand-600 hover:text-brand-700 dark:text-brand-400 cursor-pointer"
                    title="Edit entries in dedicated tab"
                  >
                    Edit content →
                  </button>
                )}
                <label className="inline-flex min-h-8 items-center gap-1.5 px-1.5 text-xs font-medium text-content-secondary whitespace-nowrap cursor-pointer">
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
                  <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                </IconButton>
                <IconButton
                  label={`Move ${item.title || 'section'} later`}
                  disabled={index === layout.length - 1}
                  onClick={() => moveSection(index, 1)}
                >
                  <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                </IconButton>
                {customSection && (
                  <IconButton label={`Remove ${item.title || 'custom section'}`} tone="danger" onClick={() => removeCustomSection(item.section_id)}>
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                )}
              </div>
            </li>
          )
        })}
      </ol>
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
      className={`${tone === 'danger' ? 'journey-btn-danger' : 'journey-btn-quiet'} h-8 w-8 px-1.5 no-underline`}
    >
      {children}
    </button>
  )
}
