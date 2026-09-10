import { RotateCcw } from 'lucide-react'
import type { ResumePresentation, ResumeStyleValues } from '../../types'
import { DEFAULT_RESUME_STYLE_OPTIONS, selectedResumeStyle, updateResumeStyle } from './resumeStyleState'

const ACCENTS = [
  { id: 'black', label: 'Black', swatch: 'bg-black' },
  { id: 'navy', label: 'Navy', swatch: 'bg-[#1f3a5f]' },
  { id: 'teal', label: 'Teal', swatch: 'bg-[#0f6266]' },
] satisfies Array<{
  id: ResumeStyleValues['accent_color']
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
  const customized = Boolean(presentation.style_options.style_revision)
  const canInherit = presentation.style_options.style_revision !== 'style-v1'

  function restoreDefaults() {
    onChange({
      ...presentation,
      style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS },
    })
  }

  function updateStyle<Key extends keyof ResumeStyleValues>(
    key: Key,
    value: ResumeStyleValues[Key] | null,
  ) {
    onChange(updateResumeStyle(presentation, key, value))
  }

  return (
    <fieldset className={`min-w-0 ${embedded ? 'border-t border-slate-200 pt-4' : 'border-y border-slate-200 py-4'}`}>
      <legend className="px-1 text-sm font-semibold text-slate-900">Styling</legend>
      <p className="mt-1 text-xs leading-5 text-slate-500">
        {customized ? 'Custom styling is active.' : 'Using layout defaults. Change any setting to customize.'}
      </p>
      <p className="journey-copy mt-1">
        {canInherit
          ? 'Layout default keeps that setting unchanged. Only the options you choose override the layout.'
          : 'This saved design keeps its original custom-style version. Restore layout defaults to start a new design with inherited settings.'}
      </p>

      <div className="mt-3 grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField
            label="Font family"
            value={selectedResumeStyle(presentation, 'font_family')}
            canInherit={canInherit}
            options={[
              ['lato', 'Lato'],
              ['source-sans', 'Source Sans'],
              ['libertinus', 'Libertinus'],
            ]}
            onChange={(value) => updateStyle('font_family', value)}
          />
          <SelectField
            label="Spacing"
            value={selectedResumeStyle(presentation, 'density')}
            canInherit={canInherit}
            options={[
              ['compact', 'Tight'],
              ['balanced', 'Balanced'],
              ['spacious', 'Relaxed'],
            ]}
            onChange={(value) => updateStyle('density', value)}
          />
          <SelectField
            label="Margins"
            value={selectedResumeStyle(presentation, 'margin')}
            canInherit={canInherit}
            options={[
              ['narrow', 'Narrow'],
              ['standard', 'Standard'],
            ]}
            onChange={(value) => updateStyle('margin', value)}
          />
          <SelectField
            label="Heading treatment"
            value={selectedResumeStyle(presentation, 'heading_style')}
            canInherit={canInherit}
            options={[
              ['ruled', 'Ruled'],
              ['clean', 'Clean'],
            ]}
            onChange={(value) => updateStyle('heading_style', value)}
          />
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-slate-700">Accent</legend>
          <div className={`mt-2 grid gap-2 ${canInherit ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
            {canInherit && (
              <button
                type="button"
                aria-label="Layout default accent"
                aria-pressed={selectedResumeStyle(presentation, 'accent_color') === null}
                onClick={() => updateStyle('accent_color', null)}
                className="journey-tab whitespace-normal"
              >
                Layout default
              </button>
            )}
            {ACCENTS.map((accent) => {
              const active = selectedResumeStyle(presentation, 'accent_color') === accent.id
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

        <SelectField
          label="Contact icons"
          value={selectedResumeStyle(presentation, 'contact_icons') === null
            ? null
            : selectedResumeStyle(presentation, 'contact_icons') ? 'show' : 'hide'}
          canInherit={canInherit}
          options={[['show', 'Show'], ['hide', 'Hide']]}
          onChange={(value) => updateStyle('contact_icons', value === null ? null : value === 'show')}
        />

        {customized && (
          <button
            type="button"
            onClick={restoreDefaults}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 sm:justify-self-start"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Restore layout defaults
          </button>
        )}
      </div>
    </fieldset>
  )
}

function SelectField<Value extends string>({
  label,
  value,
  options,
  onChange,
  canInherit,
}: {
  label: string
  value: Value | null
  options: Array<readonly [Value, string]>
  onChange: (value: Value | null) => void
  canInherit: boolean
}) {
  return (
    <label>
      <span className="journey-label">{label}</span>
      <select className="journey-input" value={value ?? 'default'} onChange={(event) => {
        if (canInherit && event.target.value === 'default') {
          onChange(null)
          return
        }
        const option = options.find(([optionValue]) => optionValue === event.target.value)
        if (!option) throw new Error('Unsupported resume style option.')
        onChange(option[0])
      }}>
        {canInherit && <option value="default">Layout default</option>}
        {options.map(([optionValue, optionLabel]) => (
          <option key={optionValue} value={optionValue}>{optionLabel}</option>
        ))}
      </select>
    </label>
  )
}
