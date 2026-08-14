import { Check, FileText, Heading, Rows3 } from 'lucide-react'
import type { ResumeTemplateId } from '../../types'

const TEMPLATE_OPTIONS = [
  {
    id: 'professional',
    name: 'Classic',
    description: 'Traditional headings with balanced proportions.',
    icon: FileText,
  },
  {
    id: 'compact',
    name: 'Condensed',
    description: 'Smaller type with a wider content area.',
    icon: Rows3,
  },
  {
    id: 'student',
    name: 'Bold',
    description: 'Stronger headings with a more open rhythm.',
    icon: Heading,
  },
] satisfies Array<{
  id: ResumeTemplateId
  name: string
  description: string
  icon: typeof FileText
}>

export default function ResumeTemplateGallery({
  selected,
  onSelect,
}: {
  selected: ResumeTemplateId
  onSelect: (templateId: ResumeTemplateId) => void
}) {
  return (
    <fieldset className="border-y border-slate-200 py-4">
      <legend className="px-1 text-sm font-semibold text-slate-900">Layout</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        {TEMPLATE_OPTIONS.map((option) => {
          const active = option.id === selected
          const Icon = option.icon
          return (
            <button
              key={option.id}
              type="button"
              aria-label={`${option.name} layout`}
              aria-pressed={active}
              onClick={() => onSelect(option.id)}
              className={`grid min-h-28 grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-3 rounded-lg border p-3 text-left transition focus:outline-none focus:ring-2 focus:ring-brand-400 focus:ring-offset-2 sm:grid-cols-1 ${active ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-400'}`}
            >
              <TemplatePreview templateId={option.id} />
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{option.name}</span>
                  {active && <Check className="ml-auto h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />}
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-600">{option.description}</span>
              </span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

function TemplatePreview({ templateId }: { templateId: ResumeTemplateId }) {
  const condensed = templateId === 'compact'
  const bold = templateId === 'student'
  return (
    <span className="mx-auto block h-20 w-14 border border-slate-300 bg-white p-1.5 shadow-sm" aria-hidden="true">
      <span className={`mx-auto block bg-slate-700 ${condensed ? 'h-1 w-8' : 'h-1.5 w-9'}`} />
      <span className={`mx-auto mt-1 block bg-slate-300 ${condensed ? 'h-px w-10' : 'h-0.5 w-8'}`} />
      <span className={`block bg-brand-600 ${bold ? 'mt-2 h-1 w-9' : condensed ? 'mt-1.5 h-px w-10' : 'mt-2 h-px w-10'}`} />
      <span className={`${condensed ? 'mt-1' : 'mt-1.5'} block h-px w-full bg-slate-300`} />
      <span className="mt-1 block h-px w-10 bg-slate-300" />
      <span className={`block bg-brand-600 ${bold ? 'mt-2.5 h-1 w-7' : condensed ? 'mt-1.5 h-px w-9' : 'mt-2 h-px w-9'}`} />
      <span className={`${condensed ? 'mt-1' : 'mt-1.5'} block h-px w-full bg-slate-300`} />
      <span className="mt-1 block h-px w-8 bg-slate-300" />
      {condensed && <span className="mt-1 block h-px w-10 bg-slate-300" />}
    </span>
  )
}
