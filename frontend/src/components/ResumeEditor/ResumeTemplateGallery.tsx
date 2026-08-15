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
  {
    id: 'modern',
    name: 'Modern',
    description: 'Left header, ruled',
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Left header, no rules',
  },
  {
    id: 'executive',
    name: 'Executive',
    description: 'Bold centered headings',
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
      <legend className="px-1 text-sm font-semibold text-slate-900">Templates</legend>
      <div className="mt-2 grid min-w-0 gap-2.5 sm:grid-cols-3">
        {TEMPLATE_OPTIONS.map((option) => {
          const active = option.id === selected
          return (
            <button
              key={option.id}
              type="button"
              aria-label={`${option.name} layout`}
              aria-pressed={active}
              onClick={() => onSelect(option.id)}
              className={`group flex min-w-0 flex-col items-center gap-2 rounded-lg border p-3 text-center transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2 ${active ? 'border-brand-600 bg-brand-50 ring-1 ring-brand-600' : 'border-slate-200 bg-white hover:border-slate-400'}`}
            >
              <TemplatePreview templateId={option.id} />
              <span className="flex items-center gap-1 text-sm font-semibold text-slate-900">
                {option.name}
                {active && <Check className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />}
              </span>
              <span className="block text-xs leading-4 text-slate-600">{option.description}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function TemplatePreview({ templateId, size = 'lg' }: { templateId: ResumeTemplateId; size?: 'sm' | 'lg' }) {
  const compact = templateId === 'compact'
  const bold = templateId === 'student'
  const modern = templateId === 'modern'
  const minimal = templateId === 'minimal'
  const executive = templateId === 'executive'
  const leftHeader = minimal || modern
  const ruledHeader = modern || executive
  const thickHeading = bold || executive
  const lg = size === 'lg'
  const bodyRows = compact ? 4 : thickHeading ? 2 : 3
  const rowGap = compact ? 'mt-0.5' : thickHeading ? (lg ? 'mt-1.5' : 'mt-1') : 'mt-1'
  const sectionGap = compact ? (lg ? 'mt-1.5' : 'mt-1') : thickHeading ? (lg ? 'mt-2.5' : 'mt-1.5') : (lg ? 'mt-2' : 'mt-1')
  const line = lg ? 'h-0.5' : 'h-px'
  const headingHeight = thickHeading ? (lg ? 'h-1.5' : 'h-1') : minimal ? (lg ? 'h-0.5' : 'h-px') : lg ? 'h-1' : 'h-0.5'
  const heading = `${headingHeight} rounded-[1px] ${minimal ? 'bg-slate-400' : 'bg-brand-600'}`
  const name = `${thickHeading ? (lg ? 'h-1.5 w-9' : 'h-1 w-5') : lg ? 'h-1 w-8' : 'h-0.5 w-5'} rounded-[1px] bg-slate-700`

  function section(headingWidth: string, lastWidth: string) {
    return (
      <>
        <span className={`${sectionGap} block ${heading} ${headingWidth}`} />
        {Array.from({ length: bodyRows }).map((_, index) => (
          <span
            key={index}
            className={`${rowGap} block rounded-[1px] bg-slate-300 ${line} ${index === bodyRows - 1 ? lastWidth : 'w-full'}`}
          />
        ))}
      </>
    )
  }

  return (
    <span
      className={`block shrink-0 overflow-hidden rounded-sm border border-slate-300 bg-white shadow-sm ${lg ? 'h-24 w-[4.5rem] p-1.5' : 'h-11 w-8 p-1'}`}
      aria-hidden="true"
    >
      <span className={`block ${name} ${leftHeader ? '' : 'mx-auto'}`} />
      <span className={`mt-0.5 block rounded-[1px] bg-slate-300 ${line} ${lg ? 'w-11' : 'w-6'} ${leftHeader ? '' : 'mx-auto'}`} />
      {ruledHeader && <span className={`mt-1 block w-full rounded-[1px] bg-slate-300 ${line}`} />}
      {section(executive ? (lg ? 'w-8' : 'w-5') : lg ? 'w-6' : 'w-4', lg ? 'w-9' : 'w-6')}
      {section(executive ? (lg ? 'w-7' : 'w-4') : lg ? 'w-5' : 'w-3.5', lg ? 'w-8' : 'w-5')}
    </span>
  )
}
