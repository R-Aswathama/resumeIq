import { Check } from 'lucide-react'
import type { ResumeTemplateId } from '../../types'
import { RESUME_DESIGN_PRESETS } from './resumeDesignPresets'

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
      <legend className="px-1 text-sm font-semibold text-slate-900">Layout preset</legend>
      <p className="journey-copy mt-1">Choose the overall layout. Your content and explicit style overrides stay unchanged.</p>
      <div className="mt-3 grid min-w-0 gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
        {Object.values(RESUME_DESIGN_PRESETS).map((option) => {
          const active = option.id === selected
          return (
            <button
              key={option.id}
              type="button"
              aria-label={`${option.name} layout preset`}
              aria-pressed={active}
              onClick={() => onSelect(option.id)}
              className="journey-tab grid min-h-24 min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] whitespace-normal px-3 py-3 text-left"
            >
              <TemplatePreview templateId={option.id} />
              <span className="min-w-0">
                <span className="flex items-center gap-1 text-sm font-semibold text-slate-900">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{option.name}</span>
                  {active && <Check className="ml-auto h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />}
                </span>
                <span className="mt-1 block text-xs font-normal leading-5 text-slate-600">{option.description}</span>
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
