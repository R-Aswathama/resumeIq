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
      <legend className="px-1 text-sm font-semibold text-content-primary">
        {embedded ? 'Layout samples' : 'Layout preset'}
      </legend>
      <p className="journey-copy mt-0.5 px-1 text-xs">Choose the overall layout. Your content and explicit style overrides stay unchanged.</p>
      <div className="mt-2.5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-3">
        {Object.values(RESUME_DESIGN_PRESETS).map((option) => {
          const active = option.id === selected
          return (
            <div key={option.id} className="grid min-w-0 content-start gap-1.5">
              <button
                type="button"
                aria-label={embedded ? `Select ${option.name} sample layout` : `${option.name} layout preset`}
                aria-pressed={active}
                onClick={() => onSelect(option.id)}
                className={`group grid w-full min-w-0 grid-cols-[minmax(0,1fr)] rounded-xl border text-left transition-[border-color,box-shadow,background-color,transform] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 active:scale-[0.98] motion-reduce:transition-none ${
                  embedded ? 'gap-2 p-2.5' : 'gap-3 p-3'
                } ${
                  active
                    ? 'border-brand-600 bg-surface ring-2 ring-brand-500/20 shadow-sm dark:border-sky-400 dark:ring-sky-400/20'
                    : 'border-border-theme bg-surface hover:border-slate-400 hover:bg-surface-subtle/60 dark:hover:border-zinc-500'
                }`}
              >
                <span className={`relative grid aspect-[17/22] w-full min-w-0 place-items-center overflow-hidden rounded-lg border border-border-theme bg-white shadow-xs ${embedded ? 'max-h-52 mx-auto' : ''}`}>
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
                      className="h-full w-full object-contain"
                      onError={() => setFailedImages((current) => ({ ...current, [option.id]: true }))}
                    />
                  )}
                  {active && (
                    <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs dark:bg-white dark:text-zinc-950">
                      <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      Selected
                    </span>
                  )}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-content-primary">
                    <span className="min-w-0 [overflow-wrap:anywhere]">{option.name}</span>
                  </span>
                  <span className="mt-0.5 block text-[11px] font-normal leading-4 text-content-muted">{option.description}</span>
                </span>
              </button>
              <a
                href={option.previewPdf}
                target="_blank"
                rel="noreferrer"
                aria-label={`View ${option.name} sample PDF in a new tab`}
                className="journey-btn-quiet text-[11px] !py-0.5 !min-h-6 justify-self-center"
              >
                View sample PDF <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </a>
            </div>
          )
        })}
      </div>
      <p className="journey-copy mt-1.5 text-[11px] text-content-muted">
        First-page samples use the same example resume and layout defaults. Live preview updates using your own resume.
      </p>
    </fieldset>
  )
}
