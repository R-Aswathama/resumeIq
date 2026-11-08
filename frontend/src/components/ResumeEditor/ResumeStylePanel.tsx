import { ChevronDown, RotateCcw } from 'lucide-react'
import { useId } from 'react'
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
  const advancedFields = ['density', 'margin', 'heading_style', 'contact_icons'] as const
  const advancedOverrides = advancedFields.filter((field) => selectedResumeStyle(presentation, field) !== null).length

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
    <fieldset className={`min-w-0 ${embedded ? '' : 'border-y border-border-theme py-4'}`}>
      <legend className="px-1 text-sm font-semibold text-content-primary">Styling</legend>
      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs leading-4 text-content-muted">
          <span>
            {customized ? 'Custom styling is active.' : 'Using layout defaults. Change any setting to customize.'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="journey-copy">
            {canInherit
              ? 'Layout default keeps that setting unchanged. Only the options you choose override the layout.'
              : 'This saved design keeps its original custom-style version. Restore layout defaults to start a new design with inherited settings.'}
          </span>
        </div>
        {customized && (
          <button
            type="button"
            onClick={restoreDefaults}
            className="journey-btn-secondary !min-h-8 !py-1 !px-2.5 text-xs inline-flex items-center gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore layout defaults
          </button>
        )}
      </div>

      <div className="mt-3 grid gap-3">
        <fieldset className="grid min-w-0 gap-2.5 rounded-xl border border-border-theme bg-surface-subtle/60 p-3">
          <legend className="sr-only">Appearance</legend>
          <div className="grid gap-4 md:grid-cols-[minmax(0,14rem)_1fr] items-end">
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
            <fieldset className="min-w-0">
              <legend className="journey-label">Accent color</legend>
              <div className={`mt-1 grid gap-2 ${canInherit ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
                {canInherit && (
                  <button
                    type="button"
                    aria-label="Layout default accent"
                    aria-pressed={selectedResumeStyle(presentation, 'accent_color') === null}
                    onClick={() => updateStyle('accent_color', null)}
                    className="journey-tab !min-h-9 !py-1.5 !px-2.5 text-xs whitespace-nowrap"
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
                      className="journey-tab !min-h-9 !py-1.5 !px-2.5 text-xs whitespace-nowrap"
                    >
                      <span className={`h-3.5 w-3.5 shrink-0 rounded-full border border-white/80 shadow-sm ${accent.swatch}`} aria-hidden="true" />
                      {accent.label}
                    </button>
                  )
                })}
              </div>
            </fieldset>
          </div>
        </fieldset>

        <details className="group min-w-0 rounded-xl border border-border-theme bg-surface-subtle">
          <summary className="journey-disclosure cursor-pointer gap-2 px-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="block text-xs sm:text-sm font-medium">Advanced layout settings</span>
              <span className="mt-0.5 block text-[11px] font-normal leading-4 text-content-muted">
                Spacing, margins, dividers and contact icons
                {advancedOverrides > 0 && <span className="block font-medium text-brand-600 dark:text-brand-400">{advancedOverrides} custom setting{advancedOverrides === 1 ? '' : 's'} active</span>}
              </span>
            </span>
            <ChevronDown className="h-4 w-4 shrink-0 text-content-muted transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
          </summary>
          <div className="grid min-w-0 gap-3 border-t border-border-theme p-3">
            <p className="journey-copy text-xs">These settings adjust the selected preset. They do not choose a different layout or change your content.</p>
            <div className="grid min-w-0 gap-3 sm:grid-cols-2 md:grid-cols-4">
              <SelectField
                label="Spacing"
                hint="Adjusts the gaps between sections and entries within this preset."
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
                label="Section dividers"
                hint="Lines below section headings, not their font or boldness."
                value={selectedResumeStyle(presentation, 'heading_style')}
                canInherit={canInherit}
                options={[
                  ['ruled', 'With divider'],
                  ['clean', 'Without divider'],
                ]}
                onChange={(value) => updateStyle('heading_style', value)}
              />
              <SelectField
                label="Contact icons"
                value={selectedResumeStyle(presentation, 'contact_icons') === null
                  ? null
                  : selectedResumeStyle(presentation, 'contact_icons') ? 'show' : 'hide'}
                canInherit={canInherit}
                options={[['show', 'Show'], ['hide', 'Hide']]}
                onChange={(value) => updateStyle('contact_icons', value === null ? null : value === 'show')}
              />
            </div>
          </div>
        </details>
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
  hint,
}: {
  label: string
  value: Value | null
  options: Array<readonly [Value, string]>
  onChange: (value: Value | null) => void
  canInherit: boolean
  hint?: string
}) {
  const fieldId = useId()
  const hintId = `${fieldId}-help`
  return (
    <div className="min-w-0">
      <label className="journey-label" htmlFor={fieldId}>{label}</label>
      <select id={fieldId} className="journey-input" aria-describedby={hint ? hintId : undefined} value={value ?? 'default'} onChange={(event) => {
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
      {hint && <span id={hintId} className="journey-copy mt-1 block">{hint}</span>}
    </div>
  )
}
