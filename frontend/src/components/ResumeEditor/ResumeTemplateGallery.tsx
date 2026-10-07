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
      <p className="journey-copy mt-1">Choose the overall layout. Your content and explicit style overrides stay unchanged.</p>
      <div className="mt-3 grid min-w-0 gap-2 [grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))]">
        {Object.values(RESUME_DESIGN_PRESETS).map((option) => {
          const active = option.id === selected
          return (
            <div key={option.id} className="grid min-w-0 content-start gap-1">
              <button
                type="button"
                aria-label={`${option.name} layout preset`}
                aria-pressed={active}
                onClick={() => onSelect(option.id)}
                className="journey-tab grid w-full min-w-0 grid-cols-[minmax(0,1fr)] gap-3 whitespace-normal p-3 text-left"
              >
                <span className="grid aspect-[17/22] w-full min-w-0 place-items-center overflow-hidden border border-border-theme bg-white shadow-sm">
                  {failedImages[option.id] ? (
                    <span role="alert" className="p-3 text-sm font-normal leading-5 text-rose-700">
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
                      className="h-auto w-full"
                      onError={() => setFailedImages((current) => ({ ...current, [option.id]: true }))}
                    />
                  )}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1 text-sm font-semibold text-content-primary">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{option.name}</span>
                    {active && <Check className="ml-auto h-4 w-4 shrink-0 text-brand-600 dark:text-brand-400" aria-hidden="true" />}
                  </span>
                  <span className="mt-1 block text-xs font-normal leading-5 text-content-muted">{option.description}</span>
                </span>
              </button>
              <a
                href={option.previewPdf}
                target="_blank"
                rel="noreferrer"
                aria-label={`View ${option.name} sample PDF in a new tab`}
                className="journey-btn-quiet text-xs"
              >
                View sample PDF <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )
        })}
      </div>
      <p className="journey-copy mt-2">
        First-page samples use the same example resume and layout defaults. Your PDF uses your own content and selected overrides.
      </p>
    </fieldset>
  )
}
