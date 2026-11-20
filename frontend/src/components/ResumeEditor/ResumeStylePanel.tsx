import { RotateCcw } from 'lucide-react'
import { useId } from 'react'
import type { ResumeExtendedStyleValues, ResumePresentation } from '../../types'
import { DEFAULT_RESUME_STYLE_OPTIONS, selectedResumeStyle, updateResumeStyle } from './resumeStyleState'

const FONT_OPTIONS: Array<{
  id: ResumeExtendedStyleValues['font_family']
  label: string
  hint: string
  sampleClass: string
}> = [
  { id: 'lato', label: 'Lato', hint: 'Clean geometric', sampleClass: 'font-sans tracking-tight' },
  { id: 'source-sans', label: 'Source Sans', hint: 'Modern sans', sampleClass: 'font-sans' },
  { id: 'libertinus', label: 'Libertinus', hint: 'Editorial serif', sampleClass: 'font-serif' },
]

const ACCENTS: Array<{
  id: ResumeExtendedStyleValues['accent_color']
  label: string
  swatch: string
}> = [
  { id: 'black', label: 'Black', swatch: 'bg-black dark:bg-zinc-950' },
  { id: 'navy', label: 'Navy', swatch: 'bg-[#1f3a5f]' },
  { id: 'teal', label: 'Teal', swatch: 'bg-[#0f6266]' },
  { id: 'slate', label: 'Slate', swatch: 'bg-[#475569]' },
  { id: 'forest', label: 'Forest', swatch: 'bg-[#1b593a]' },
]

const ACTIVE_PILL =
  'border-slate-900 bg-slate-900 text-white shadow-xs dark:border-white dark:bg-white dark:text-zinc-950'
const INACTIVE_PILL =
  'border-border-theme bg-surface text-content-secondary hover:border-slate-400 hover:bg-surface-hover hover:text-content-primary dark:hover:border-zinc-500'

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
  const dividerHelpId = useId()
  const fontHeadingId = useId()
  const accentHeadingId = useId()

  function restoreDefaults() {
    onChange({
      ...presentation,
      style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS },
    })
  }

  function updateStyle<Key extends keyof ResumeExtendedStyleValues>(
    key: Key,
    value: ResumeExtendedStyleValues[Key] | null,
  ) {
    onChange(updateResumeStyle(presentation, key, value))
  }

  const activeFont = selectedResumeStyle(presentation, 'font_family')
  const activeAccent = selectedResumeStyle(presentation, 'accent_color')
  const activeDensity = selectedResumeStyle(presentation, 'density')
  const activeMargin = selectedResumeStyle(presentation, 'margin')
  const activeHeadingStyle = selectedResumeStyle(presentation, 'heading_style')
  const activeContactIcons = selectedResumeStyle(presentation, 'contact_icons')
  const activeHeaderAlignment = selectedResumeStyle(presentation, 'header_alignment')
  const activeFontSize = selectedResumeStyle(presentation, 'font_size')

  return (
    <fieldset className={`min-w-0 ${embedded ? '' : 'border-y border-border-theme py-4'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="min-w-0">
          <legend className="text-sm font-semibold text-content-primary">Styling</legend>
          <p className="mt-0.5 text-xs leading-4 text-content-muted">
            {customized ? 'Custom styling is active.' : 'Using layout defaults. Change any setting to customize.'}{' '}
            <span className="journey-copy">
              {canInherit
                ? 'Only selected overrides change the layout.'
                : 'This saved design keeps its original custom-style version. Restore layout defaults to start a new design with inherited settings.'}
            </span>
          </p>
        </div>
        {customized && (
          <button
            type="button"
            onClick={restoreDefaults}
            className="journey-btn-secondary !min-h-8 !py-1 !px-2.5 text-xs inline-flex items-center gap-1.5 shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Restore layout defaults
          </button>
        )}
      </div>

      <div className="mt-3 grid gap-3">
        {/* Typography specimen cards */}
        <div role="group" aria-labelledby={fontHeadingId} className="min-w-0 rounded-xl border border-border-theme bg-surface-subtle/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span id={fontHeadingId} className="journey-label !mb-0">Font family</span>
            {canInherit && (
              <button
                type="button"
                aria-label="Layout default font"
                aria-pressed={activeFont === null}
                onClick={() => updateStyle('font_family', null)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                  activeFont === null ? ACTIVE_PILL : INACTIVE_PILL
                }`}
              >
                Layout default
              </button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {FONT_OPTIONS.map((font) => {
              const active = activeFont === font.id
              return (
                <button
                  key={font.id}
                  type="button"
                  aria-label={`${font.label} font`}
                  aria-pressed={active}
                  onClick={() => updateStyle('font_family', font.id)}
                  className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-[border-color,background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 active:scale-[0.98] motion-reduce:transition-none ${
                    active ? ACTIVE_PILL : INACTIVE_PILL
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg border text-sm font-bold ${
                      active
                        ? 'border-white/20 bg-white/10 dark:border-zinc-900/20 dark:bg-zinc-900/10'
                        : 'border-border-theme bg-surface-subtle text-content-primary'
                    } ${font.sampleClass}`}
                  >
                    Aa
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-semibold">{font.label}</span>
                    <span className={`block truncate text-[11px] ${active ? 'opacity-80' : 'text-content-muted'}`}>{font.hint}</span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Accent Color */}
        <div role="group" aria-labelledby={accentHeadingId} className="min-w-0 rounded-xl border border-border-theme bg-surface-subtle/50 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span id={accentHeadingId} className="journey-label !mb-0">Accent color</span>
            {canInherit && (
              <button
                type="button"
                aria-label="Layout default accent"
                aria-pressed={activeAccent === null}
                onClick={() => updateStyle('accent_color', null)}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                  activeAccent === null ? ACTIVE_PILL : INACTIVE_PILL
                }`}
              >
                Layout default
              </button>
            )}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {ACCENTS.map((accent) => {
              const active = activeAccent === accent.id
              return (
                <button
                  key={accent.id}
                  type="button"
                  aria-label={`${accent.label} accent`}
                  aria-pressed={active}
                  onClick={() => updateStyle('accent_color', accent.id)}
                  className={`inline-flex min-h-9 items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 active:scale-[0.98] motion-reduce:transition-none ${
                    active ? ACTIVE_PILL : INACTIVE_PILL
                  }`}
                >
                  <span className={`h-3.5 w-3.5 shrink-0 rounded-full border border-white/80 shadow-xs ${accent.swatch}`} aria-hidden="true" />
                  <span>{accent.label}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Spacing & Margins (Promoted to main surface for quick 1-page fit) */}
        <div className="grid gap-3 sm:grid-cols-2">
          <SegmentedField
            label="Spacing"
            value={activeDensity}
            canInherit={canInherit}
            defaultAriaLabel="Layout default spacing"
            options={[
              { value: 'compact', label: 'Tight', ariaLabel: 'Tight spacing' },
              { value: 'balanced', label: 'Balanced', ariaLabel: 'Balanced spacing' },
              { value: 'spacious', label: 'Relaxed', ariaLabel: 'Relaxed spacing' },
            ]}
            onChange={(value) => updateStyle('density', value)}
          />
          <SegmentedField
            label="Margins"
            value={activeMargin}
            canInherit={canInherit}
            defaultAriaLabel="Layout default margins"
            options={[
              { value: 'narrow', label: 'Narrow', ariaLabel: 'Narrow margins' },
              { value: 'standard', label: 'Standard', ariaLabel: 'Standard margins' },
            ]}
            onChange={(value) => updateStyle('margin', value)}
          />
        </div>

        {/* Header alignment & Base text size (style-v2 extended controls) */}
        {canInherit && (
          <div className="grid gap-3 sm:grid-cols-2">
            <SegmentedField
              label="Header alignment"
              value={activeHeaderAlignment}
              canInherit={canInherit}
              defaultAriaLabel="Layout default header alignment"
              options={[
                { value: 'center', label: 'Centered', ariaLabel: 'Centered header' },
                { value: 'left', label: 'Left', ariaLabel: 'Left-aligned header' },
              ]}
              onChange={(value) => updateStyle('header_alignment', value)}
            />
            <SegmentedField
              label="Text size"
              value={activeFontSize}
              canInherit={canInherit}
              defaultAriaLabel="Layout default text size"
              options={[
                { value: 'small', label: '10pt', ariaLabel: 'Compact 10pt text size' },
                { value: 'medium', label: '11pt', ariaLabel: 'Standard 11pt text size' },
                { value: 'large', label: '12pt', ariaLabel: 'Large 12pt text size' },
              ]}
              onChange={(value) => updateStyle('font_size', value)}
            />
          </div>
        )}

        {/* Dividers & Contact Icons */}
        <div className="grid gap-3 sm:grid-cols-2">
          <SegmentedField
            label="Section dividers"
            hint="Lines below headings."
            hintId={dividerHelpId}
            value={activeHeadingStyle}
            canInherit={canInherit}
            defaultAriaLabel="Layout default dividers"
            options={[
              { value: 'ruled', label: 'With line', ariaLabel: 'With divider' },
              { value: 'clean', label: 'Clean', ariaLabel: 'Without divider' },
            ]}
            onChange={(value) => updateStyle('heading_style', value)}
          />
          <SegmentedField
            label="Contact icons"
            value={activeContactIcons === null ? null : activeContactIcons ? 'show' : 'hide'}
            canInherit={canInherit}
            defaultAriaLabel="Layout default contact icons"
            options={[
              { value: 'show', label: 'Show', ariaLabel: 'Show contact icons' },
              { value: 'hide', label: 'Hide', ariaLabel: 'Hide contact icons' },
            ]}
            onChange={(value) => updateStyle('contact_icons', value === null ? null : value === 'show')}
          />
        </div>
      </div>
    </fieldset>
  )
}

function SegmentedField<Value extends string>({
  label,
  value,
  options,
  onChange,
  canInherit,
  defaultAriaLabel,
  hint,
  hintId,
}: {
  label: string
  value: Value | null
  options: Array<{ value: Value; label: string; ariaLabel: string }>
  onChange: (value: Value | null) => void
  canInherit: boolean
  defaultAriaLabel: string
  hint?: string
  hintId?: string
}) {
  const headingId = useId()
  return (
    <div
      role="group"
      aria-labelledby={headingId}
      className="min-w-0 rounded-xl border border-border-theme bg-surface-subtle/50 p-3"
      aria-describedby={hint && hintId ? hintId : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span id={headingId} className="journey-label !mb-0">{label}</span>
        {canInherit && (
          <button
            type="button"
            aria-label={defaultAriaLabel}
            aria-pressed={value === null}
            onClick={() => onChange(null)}
            className={`rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
              value === null ? ACTIVE_PILL : INACTIVE_PILL
            }`}
          >
            Default
          </button>
        )}
      </div>
      <div className={`mt-2 grid gap-1.5 ${options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
        {options.map((option) => {
          const active = value === option.value
          return (
            <button
              key={option.value}
              type="button"
              aria-label={option.ariaLabel}
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={`min-h-9 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-[border-color,background-color,color,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 active:scale-[0.98] motion-reduce:transition-none ${
                active ? ACTIVE_PILL : INACTIVE_PILL
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
      {hint && hintId && (
        <span id={hintId} className="mt-1.5 block text-[11px] text-content-muted">{hint}</span>
      )}
    </div>
  )
}
