import { Trash2 } from 'lucide-react'
import type {
  StructuredResume,
  StructuredResumeCustomEntry,
} from '../../types'
import { defaultSectionTitle } from './resumeDraft'
import { CustomEntries } from './FlexibleSectionsEditor'

interface CustomSectionEditorProps {
  sectionId: string
  document: StructuredResume
  onChange: (document: StructuredResume) => void
  onDelete: (sectionId: string) => void
}

export default function CustomSectionEditor({
  sectionId,
  document,
  onChange,
  onDelete,
}: CustomSectionEditorProps) {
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
  const isHidden = layoutItem.title.trim() === ''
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
