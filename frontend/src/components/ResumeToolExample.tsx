import { useState } from 'react'
import { RESUME_DESIGN_PRESETS } from './ResumeEditor/resumeDesignPresets'

export type ResumeToolId = 'build' | 'templates' | 'analyze' | 'tailor' | 'review' | 'cover-letter'

function LayoutSample({ template }: { template: (typeof RESUME_DESIGN_PRESETS)[keyof typeof RESUME_DESIGN_PRESETS] }) {
  const [failed, setFailed] = useState(false)
  return (
    <div className="toolkit-sample-layout">
      {failed ? (
        <span role="alert" className="text-xs leading-5 text-slate-600">{template.name} sample unavailable.</span>
      ) : (
        <img
          src={template.previewImage}
          alt={`${template.name} layout example`}
          width={816}
          height={1056}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  )
}

export default function ResumeToolExample({ tool, galleryAvailable }: { tool: ResumeToolId; galleryAvailable: boolean }) {
  if (tool === 'build') {
    return (
      <figure className="toolkit-example">
        <figcaption>Example student resume</figcaption>
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-40 text-sm leading-6 text-slate-700">
            <p className="font-semibold">Your education. Your projects.</p>
            <p className="text-xs text-slate-600">A place for the experience you have.</p>
          </div>
          <LayoutSample template={RESUME_DESIGN_PRESETS.professional} />
        </div>
      </figure>
    )
  }
  if (tool === 'templates') {
    return (
      <figure className="toolkit-example">
        <figcaption>{galleryAvailable ? 'Real layout samples' : 'Example appearance'}</figcaption>
        {galleryAvailable ? (
          <div className="flex flex-wrap gap-x-5 gap-y-3">
            {Object.values(RESUME_DESIGN_PRESETS).map((template) => (
              <div key={template.id}>
                <LayoutSample template={template} />
                <p className="mt-1 text-xs text-slate-600">{template.name}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="border-l-2 border-brand-500 bg-white px-3 py-2">
            <p className="font-serif text-base tracking-wide text-slate-900">Your name</p>
            <p className="mt-1 border-t border-brand-200 pt-1 text-xs text-slate-600">Clear headings. Considered spacing.</p>
          </div>
        )}
      </figure>
    )
  }
  if (tool === 'analyze') {
    return (
      <figure className="toolkit-example">
        <figcaption>Example comparison, not a score</figcaption>
        <dl className="grid gap-2 text-sm leading-6">
          <div className="flex flex-wrap gap-x-3"><dt className="text-slate-500">Job asks for</dt><dd className="font-semibold text-slate-800">Python</dd></div>
          <div className="flex flex-wrap gap-x-3"><dt className="text-slate-500">Resume says</dt><dd className="text-slate-800">Built a Python API.</dd></div>
        </dl>
      </figure>
    )
  }
  if (tool === 'tailor') {
    return (
      <figure className="toolkit-example">
        <figcaption>Example placement guidance</figcaption>
        <div className="border-l-2 border-brand-300 bg-white px-3 py-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Projects</p>
          <p className="mt-1 text-sm leading-6 text-slate-800">Built an API with <span className="bg-brand-50 px-1 font-semibold">Python</span>.</p>
          <p className="mt-1 text-xs leading-5 text-slate-600">Put a skill beside the work that demonstrates it.</p>
        </div>
      </figure>
    )
  }
  if (tool === 'review') {
    return (
      <figure className="toolkit-example">
        <figcaption>Example review suggestions</figcaption>
        <ul className="grid gap-2 text-sm leading-6 text-slate-700">
          <li className="border-b border-slate-200 pb-1">Use clear section headings.</li>
          <li>Describe your contribution to each project.</li>
        </ul>
      </figure>
    )
  }
  return (
    <figure className="toolkit-example">
      <figcaption>Example letter opening</figcaption>
      <blockquote className="border-l-2 border-brand-300 bg-white px-3 py-2 font-serif text-sm leading-6 text-slate-700">
        <p>Dear Hiring Manager,</p>
        <p className="mt-1">I am applying for the internship...</p>
      </blockquote>
    </figure>
  )
}
