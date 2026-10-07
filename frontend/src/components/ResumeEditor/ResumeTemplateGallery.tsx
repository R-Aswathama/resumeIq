import { Check, ExternalLink } from 'lucide-react'
import { useState } from 'react'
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
  const [failedImages, setFailedImages] = useState<Partial<Record<ResumeTemplateId, boolean>>>({})

  return (
    <fieldset className={`min-w-0 ${embedded ? '' : 'border-y border-border-theme py-4'}`}>
      <legend className="px-1 text-sm font-semibold text-content-primary">Layout preset</legend>
      <p className="journey-copy mt-0.5 text-xs">Choose the overall layout. Your content and explicit style overrides stay unchanged.</p>
      <div className="mt-2.5 grid min-w-0 gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
        {Object.values(RESUME_DESIGN_PRESETS).map((option) => {
          const active = option.id === selected
          return (
            <div key={option.id} className="grid min-w-0 content-start gap-1">
              <button
                type="button"
                aria-label={`${option.name} layout preset`}
                aria-pressed={active}
                onClick={() => onSelect(option.id)}
                className={`journey-tab grid w-full min-w-0 grid-cols-[minmax(0,1fr)] ${embedded ? 'gap-1.5 p-2' : 'gap-3 p-3'} whitespace-normal text-left`}
              >
                <span className={`grid ${embedded ? 'h-24 sm:h-28' : 'aspect-[17/22]'} w-full min-w-0 place-items-center overflow-hidden rounded-md border border-border-theme bg-white shadow-sm`}>
                  {failedImages[option.id] ? (
                    <span role="alert" className="p-2 text-xs font-normal leading-4 text-rose-700">
                      {option.name} sample image unavailable. You can still select the layout or open its sample PDF.
                    </span>
                  ) : (
                    <img
                      src={option.previewImage}
                      alt={`${option.name} layout with example resume content`}
                      width={816}
                      height={1056}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover object-top"
                      onError={() => setFailedImages((current) => ({ ...current, [option.id]: true }))}
                    />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-xs sm:text-sm font-semibold text-content-primary">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{option.name}</span>
                    {active && <Check className="ml-auto h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />}
                  </span>
                  <span className="mt-0.5 block text-[11px] font-normal leading-4 text-content-muted">{option.description}</span>
                </span>
              </button>
              <a
                href={option.previewPdf}
                target="_blank"
                rel="noreferrer"
                aria-label={`View ${option.name} sample PDF in a new tab`}
                className="journey-btn-quiet text-[11px] !py-0.5 !min-h-6"
              >
                View sample PDF <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )
        })}
      </div>
      <p className="journey-copy mt-1.5 text-[11px] text-content-muted">
        First-page samples use the same example resume and layout defaults. Your PDF uses your own content and selected overrides.
      </p>
    </fieldset>
  )
}
