import { RotateCcw } from 'lucide-react'
import type { ResumePresentation, ResumeStyleOptions } from '../../types'

export const DEFAULT_RESUME_STYLE_OPTIONS: ResumeStyleOptions = {
  font_family: 'lato',
  density: 'balanced',
  margin: 'standard',
  heading_style: 'ruled',
  accent_color: 'black',
  contact_icons: true,
}

const ACCENTS = [
  { id: 'black', label: 'Black', swatch: 'bg-black' },
  { id: 'navy', label: 'Navy', swatch: 'bg-[#1f3a5f]' },
  { id: 'teal', label: 'Teal', swatch: 'bg-[#0f6266]' },
] satisfies Array<{
  id: ResumeStyleOptions['accent_color']
  label: string
  swatch: string
}>

export default function ResumeStylePanel({
  presentation,
  onChange,
  embedded = false,
}: {
  presentation: ResumePresentation
  onChange: (presentation: ResumePresentation) => void
  embedded?: boolean
}) {
  const customized = presentation.style_options.style_revision === 'style-v1'

  function setCustomized(value: boolean) {
    onChange({
      ...presentation,
      style_options: value
        ? {
            ...DEFAULT_RESUME_STYLE_OPTIONS,
            ...presentation.style_options,
            style_revision: 'style-v1',
          }
        : { ...DEFAULT_RESUME_STYLE_OPTIONS },
    })
  }

  function updateStyle<Key extends keyof ResumeStyleOptions>(
    key: Key,
    value: ResumeStyleOptions[Key],
  ) {
    onChange({
      ...presentation,
      style_options: {
        ...presentation.style_options,
        style_revision: 'style-v1',
        [key]: value,
      },
    })
  }

  return (
    <fieldset className={`min-w-0 ${embedded ? 'border-t border-slate-200 pt-4' : 'border-y border-slate-200 py-4'}`}>
      <legend className="px-1 text-sm font-semibold text-slate-900">Styling</legend>
      <div className="mt-2 grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1" role="group" aria-label="Style mode">
        <button
          type="button"
          aria-pressed={!customized}
          onClick={() => setCustomized(false)}
          className={`min-h-11 rounded-md px-3 py-2 text-sm font-semibold ${!customized ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          Default styling
        </button>
        <button
          type="button"
          aria-pressed={customized}
          onClick={() => setCustomized(true)}
          className={`min-h-11 rounded-md px-3 py-2 text-sm font-semibold ${customized ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}
        >
          Custom styling
        </button>
      </div>

      {customized && (
        <div className="mt-4 grid gap-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <SelectField
              label="Font family"
              value={presentation.style_options.font_family}
              options={[
                ['lato', 'Lato'],
                ['source-sans', 'Source Sans'],
                ['libertinus', 'Libertinus'],
              ]}
              onChange={(value) => updateStyle('font_family', value as ResumeStyleOptions['font_family'])}
            />
            <SelectField
              label="Spacing"
              value={presentation.style_options.density}
              options={[
                ['compact', 'Tight'],
                ['balanced', 'Balanced'],
                ['spacious', 'Relaxed'],
              ]}
              onChange={(value) => updateStyle('density', value as ResumeStyleOptions['density'])}
            />
            <SelectField
              label="Margins"
              value={presentation.style_options.margin}
              options={[
                ['narrow', 'Narrow'],
                ['standard', 'Standard'],
              ]}
              onChange={(value) => updateStyle('margin', value as ResumeStyleOptions['margin'])}
            />
            <SelectField
              label="Heading treatment"
              value={presentation.style_options.heading_style}
              options={[
                ['ruled', 'Ruled'],
                ['clean', 'Clean'],
              ]}
              onChange={(value) => updateStyle('heading_style', value as ResumeStyleOptions['heading_style'])}
            />
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Accent</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {ACCENTS.map((accent) => {
                const active = presentation.style_options.accent_color === accent.id
                return (
                  <button
                    key={accent.id}
                    type="button"
                    aria-label={`${accent.label} accent`}
                    aria-pressed={active}
                    onClick={() => updateStyle('accent_color', accent.id)}
                    className={`flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${active ? 'border-brand-600 bg-brand-50 text-slate-900' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    <span className={`h-4 w-4 rounded-full border border-white shadow-sm ${accent.swatch}`} aria-hidden="true" />
                    {accent.label}
                  </button>
                )
              })}
            </div>
          </fieldset>

          <label className="flex min-h-11 items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-800">
            <span>Show contact icons</span>
            <input
              type="checkbox"
              checked={presentation.style_options.contact_icons}
              onChange={(event) => updateStyle('contact_icons', event.target.checked)}
              className="h-5 w-5 accent-brand-600"
            />
          </label>

          <button
            type="button"
            onClick={() => setCustomized(false)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:justify-self-start"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset styling
          </button>
        </div>
      )}
    </fieldset>
  )
}

function SelectField({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: Array<readonly [string, string]>
  onChange: (value: string) => void
}) {
  return (
    <label>
      <span className="label">{label}</span>
      <select className="input min-h-11" value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>{optionLabel}</option>
        ))}
      </select>
    </label>
  )
}
