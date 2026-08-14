import { Check } from 'lucide-react'
import type { ResumeTemplateId } from '../../types'

const TEMPLATE_OPTIONS = [
  {
    id: 'professional',
    name: 'Classic',
    description: 'Balanced structure',
  },
  {
    id: 'compact',
    name: 'Condensed',
    description: 'Fits more content',
  },
  {
    id: 'student',
    name: 'Bold',
    description: 'Open, strong headings',
  },
] satisfies Array<{
  id: ResumeTemplateId
  name: string
  description: string
}>

export default function ResumeTemplateGallery({
  selected,
  onSelect,
  embedded = false,
}: {
  selected: ResumeTemplateId
  onSelect: (templateId: ResumeTemplateId) => void
  embedded?: boolean
}) {
  return (
    <fieldset className={`min-w-0 ${embedded ? '' : 'border-y border-slate-200 py-4'}`}>
      <legend className="px-1 text-sm font-semibold text-slate-900">Layout</legend>
      <div className="mt-2 grid min-w-0 gap-2 sm:grid-cols-3">
        {TEMPLATE_OPTIONS.map((option) => {
          const active = option.id === selected
          return (
            <button
              key={option.id}
              type="button"
              aria-label={`${option.name} layout`}
              aria-pressed={active}
              onClick={() => onSelect(option.id)}
              className={`grid min-h-20 min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 ${active ? 'border-brand-600 bg-brand-50' : 'border-slate-200 bg-white hover:border-slate-400'}`}
            >
              <TemplatePreview templateId={option.id} />
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-sm font-semibold text-slate-900">
                  <span>{option.name}</span>
                  {active && <Check className="ml-auto h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />}
                </span>
                <span className="mt-0.5 block text-xs leading-4 text-slate-600">{option.description}</span>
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
    <span className="block h-14 w-10 border border-slate-300 bg-white p-1 shadow-sm" aria-hidden="true">
      <span className={`mx-auto block bg-slate-700 ${condensed ? 'h-0.5 w-5' : 'h-1 w-6'}`} />
      <span className={`mx-auto mt-1 block bg-slate-300 ${condensed ? 'h-px w-7' : 'h-0.5 w-6'}`} />
      <span className={`block bg-brand-600 ${bold ? 'mt-1.5 h-1 w-7' : condensed ? 'mt-1 h-px w-7' : 'mt-1.5 h-px w-7'}`} />
      <span className={`${condensed ? 'mt-1' : 'mt-1.5'} block h-px w-full bg-slate-300`} />
      <span className="mt-1 block h-px w-7 bg-slate-300" />
      <span className={`block bg-brand-600 ${bold ? 'mt-2 h-1 w-5' : condensed ? 'mt-1 h-px w-6' : 'mt-1.5 h-px w-6'}`} />
      <span className={`${condensed ? 'mt-1' : 'mt-1.5'} block h-px w-full bg-slate-300`} />
      {condensed && <span className="mt-1 block h-px w-7 bg-slate-300" />}
    </span>
  )
}
