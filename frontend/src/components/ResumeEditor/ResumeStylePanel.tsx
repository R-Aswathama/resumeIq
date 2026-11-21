import { AlignCenter, AlignLeft, Minus, Plus, RotateCcw } from 'lucide-react'
import { useEffect, useId, useState, type CSSProperties } from 'react'
import type { ResumeExtendedStyleValues, ResumePresentation } from '../../types'
import {
  DEFAULT_RESUME_STYLE_OPTIONS,
  FONT_SIZE_STEP_PT,
  MARGIN_STEP_IN,
  MAX_FONT_SIZE_PT,
  MAX_MARGIN_IN,
  MIN_FONT_SIZE_PT,
  MIN_MARGIN_IN,
  countActiveStyleOverrides,
  fontSizeToPt,
  marginToInches,
  normalizeFontSizeOverride,
  normalizeMarginOverride,
  resolveEffectiveResumeStyle,
  selectedResumeStyle,
  stepMarginInches,
  updateResumeStyle,
} from './resumeStyleState'

const FONT_OPTIONS: Array<{
  id: ResumeExtendedStyleValues['font_family']
  label: string
}> = [
  { id: 'lato', label: 'Lato · Clean sans' },
  { id: 'source-sans', label: 'Source Sans · Modern' },
  { id: 'libertinus', label: 'Libertinus · Editorial serif' },
]

const ACCENTS: Array<{
  id: ResumeExtendedStyleValues['accent_color']
  label: string
  swatch: string
}> = [
  { id: 'black', label: 'Black', swatch: 'bg-neutral-950' },
  { id: 'navy', label: 'Navy', swatch: 'bg-[#1f3a5f]' },
  { id: 'teal', label: 'Teal', swatch: 'bg-[#0f6266]' },
  { id: 'slate', label: 'Slate', swatch: 'bg-[#475569]' },
  { id: 'forest', label: 'Forest', swatch: 'bg-[#1b593a]' },
]

const DENSITY_STEPS: ResumeExtendedStyleValues['density'][] = ['compact', 'balanced', 'spacious']
const DENSITY_LABELS: Record<ResumeExtendedStyleValues['density'], string> = {
  compact: 'Tight',
  balanced: 'Balanced',
  spacious: 'Open',
}

const SEG_ACTIVE =
  'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-zinc-950'
const SEG_INACTIVE =
  'text-content-muted hover:text-content-primary'

function updateMultipleStyles(
  presentation: ResumePresentation,
  updates: Partial<{ [K in keyof ResumeExtendedStyleValues]: ResumeExtendedStyleValues[K] | null }>,
): ResumePresentation {
  let next = presentation
  for (const [key, value] of Object.entries(updates)) {
    next = updateResumeStyle(
      next,
      key as keyof ResumeExtendedStyleValues,
      value as ResumeExtendedStyleValues[keyof ResumeExtendedStyleValues] | null,
    )
  }
  return next
}

export default function ResumeStylePanel({
  presentation,
  onChange,
  embedded = false,
}: {
  presentation: ResumePresentation
  onChange: (presentation: ResumePresentation) => void
  embedded?: boolean
}) {
  const customizedCount = countActiveStyleOverrides(presentation)
  const customized = customizedCount > 0
  const effective = resolveEffectiveResumeStyle(presentation)

  const fontSelectId = useId()
  const sizeInputId = useId()
  const densitySliderId = useId()
  const marginInputId = useId()
  const accentGroupId = useId()
  const detailsGroupId = useId()

  const activeFont = selectedResumeStyle(presentation, 'font_family')
  const activeAccent = selectedResumeStyle(presentation, 'accent_color')
  const activeDensity = selectedResumeStyle(presentation, 'density')
  const activeMargin = selectedResumeStyle(presentation, 'margin')
  const activeHeadingStyle = selectedResumeStyle(presentation, 'heading_style')
  const activeContactIcons = selectedResumeStyle(presentation, 'contact_icons')
  const activeHeaderAlignment = selectedResumeStyle(presentation, 'header_alignment')
  const activeFontSize = selectedResumeStyle(presentation, 'font_size')

  const effectiveSizePt = fontSizeToPt(activeFontSize, presentation.template_id)
  const [sizeDraft, setSizeDraft] = useState(() => String(effectiveSizePt))
  const effectiveMarginIn = marginToInches(activeMargin, presentation.template_id)
  const [marginDraft, setMarginDraft] = useState(() => effectiveMarginIn.toFixed(2))

  useEffect(() => {
    setSizeDraft(String(effectiveSizePt))
  }, [effectiveSizePt])

  useEffect(() => {
    setMarginDraft(effectiveMarginIn.toFixed(2))
  }, [effectiveMarginIn])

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

  function applyNumericSize(pt: number) {
    const normalized = normalizeFontSizeOverride(pt)
    const snappedPt = fontSizeToPt(normalized, presentation.template_id)
    setSizeDraft(String(snappedPt))
    updateStyle('font_size', normalized)
  }

  function handleSizeInputChange(raw: string) {
    setSizeDraft(raw)
    const trimmed = raw.trim()
    if (!trimmed || trimmed.endsWith('.')) return
    const parsed = Number(trimmed)
    if (
      Number.isFinite(parsed)
      && parsed >= MIN_FONT_SIZE_PT
      && parsed <= MAX_FONT_SIZE_PT
      && Math.abs(parsed * 2 - Math.round(parsed * 2)) < 1e-9
    ) {
      updateStyle('font_size', normalizeFontSizeOverride(parsed))
    }
  }

  function commitSizeDraft() {
    const trimmed = sizeDraft.trim()
    if (!trimmed) {
      updateStyle('font_size', null)
      setSizeDraft(String(fontSizeToPt(null, presentation.template_id)))
      return
    }
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed)) {
      setSizeDraft(String(effectiveSizePt))
      return
    }
    applyNumericSize(parsed)
  }

  function stepSize(delta: number) {
    const base = Number.isFinite(Number(sizeDraft.trim())) && sizeDraft.trim() !== ''
      ? Number(sizeDraft.trim())
      : effectiveSizePt
    applyNumericSize(base + delta)
  }

  function applyNumericMargin(inches: number) {
    const normalized = normalizeMarginOverride(inches)
    const snapped = marginToInches(normalized, presentation.template_id)
    setMarginDraft(snapped.toFixed(2))
    updateStyle('margin', normalized)
  }

  function handleMarginInputChange(raw: string) {
    setMarginDraft(raw)
    const trimmed = raw.trim()
    if (!trimmed || trimmed.endsWith('.')) return
    const parsed = Number(trimmed)
    if (
      Number.isFinite(parsed)
      && parsed >= MIN_MARGIN_IN - 1e-9
      && parsed <= MAX_MARGIN_IN + 1e-9
      && Math.abs(parsed * 20 - Math.round(parsed * 20)) < 1e-9
    ) {
      updateStyle('margin', normalizeMarginOverride(parsed))
    }
  }

  function commitMarginDraft() {
    const trimmed = marginDraft.trim()
    if (!trimmed) {
      updateStyle('margin', null)
      setMarginDraft(marginToInches(null, presentation.template_id).toFixed(2))
      return
    }
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed)) {
      setMarginDraft(effectiveMarginIn.toFixed(2))
      return
    }
    applyNumericMargin(parsed)
  }

  function stepMargin(delta: number) {
    const base = Number.isFinite(Number(marginDraft.trim())) && marginDraft.trim() !== ''
      ? Number(marginDraft.trim())
      : effectiveMarginIn
    applyNumericMargin(stepMarginInches(base, delta))
  }

  const densityIndex = DENSITY_STEPS.indexOf(effective.density)
  const activeAccentMeta = ACCENTS.find((item) => item.id === effective.accentColor) ?? ACCENTS[0]

  const typeCustomized = activeFont !== null || activeFontSize !== null
  const accentCustomized = activeAccent !== null
  const spaceCustomized = activeDensity !== null || activeMargin !== null
  const detailsCustomized =
    activeHeaderAlignment !== null || activeHeadingStyle !== null || activeContactIcons !== null

  return (
    <fieldset className={`min-w-0 ${embedded ? '' : 'border-y border-border-theme py-3'}`}>
      {/* Slim header */}
      <div className="flex items-center justify-between gap-2 pb-1.5">
        <div className="flex items-center gap-2 min-w-0">
          <legend className="text-xs font-semibold uppercase tracking-wide text-content-muted">
            Styling
          </legend>
          <span className="text-[11px] text-content-muted">
            {customized ? `${customizedCount} custom` : 'Layout defaults'}
          </span>
        </div>
        {customized && (
          <button
            type="button"
            onClick={restoreDefaults}
            aria-label="Restore layout defaults"
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-content-muted hover:bg-surface-hover hover:text-content-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
          >
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            Reset
          </button>
        )}
      </div>

      {/* Flat hairline inspector rows — zero nested card blocks */}
      <div className="divide-y divide-border-theme">
        {/* Row 1: Typography (Font family + editable numeric pt stepper on ONE row) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
          <RowLabel
            label="Type"
            htmlFor={fontSelectId}
            customized={typeCustomized}
            resetAriaLabel="Reset typography to layout default"
            onReset={() => onChange(updateMultipleStyles(presentation, { font_family: null, font_size: null }))}
          />
          <div className="flex flex-1 min-w-0 flex-wrap items-center gap-2">
            <select
              id={fontSelectId}
              aria-label="Font family"
              value={activeFont ?? ''}
              onChange={(event) => {
                const value = event.target.value
                updateStyle(
                  'font_family',
                  value ? (value as ResumeExtendedStyleValues['font_family']) : null,
                )
              }}
              className={`h-8 min-w-[140px] flex-1 rounded-lg border border-border-theme bg-surface-subtle px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                activeFont ? 'text-content-primary' : 'text-content-secondary'
              }`}
            >
              <option value="">Layout default</option>
              {FONT_OPTIONS.map((font) => (
                <option key={font.id} value={font.id}>
                  {font.label}
                </option>
              ))}
            </select>

            <div
              className="inline-flex h-8 shrink-0 items-center rounded-lg border border-border-theme bg-surface-subtle overflow-hidden focus-within:ring-2 focus-within:ring-brand-600"
              title="Enter any text size from 8.5 to 13 pt (0.5pt steps). Clear to use layout default."
            >
              <button
                type="button"
                aria-label="Decrease text size"
                disabled={effectiveSizePt <= MIN_FONT_SIZE_PT}
                onClick={() => stepSize(-FONT_SIZE_STEP_PT)}
                className="grid h-full w-7 place-items-center text-content-muted hover:bg-surface-hover hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <input
                id={sizeInputId}
                type="number"
                inputMode="decimal"
                min={MIN_FONT_SIZE_PT}
                max={MAX_FONT_SIZE_PT}
                step={FONT_SIZE_STEP_PT}
                aria-label="Text size in pt"
                value={sizeDraft}
                onChange={(event) => handleSizeInputChange(event.target.value)}
                onBlur={commitSizeDraft}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    commitSizeDraft()
                  }
                }}
                className={`studio-pt-input h-full w-11 bg-transparent text-center text-xs font-semibold tabular-nums focus:outline-none ${
                  activeFontSize !== null ? 'text-content-primary' : 'text-content-secondary'
                }`}
              />
              <span className="pr-1.5 text-[11px] font-medium text-content-muted select-none">pt</span>
              <button
                type="button"
                aria-label="Increase text size"
                disabled={effectiveSizePt >= MAX_FONT_SIZE_PT}
                onClick={() => stepSize(FONT_SIZE_STEP_PT)}
                className="grid h-full w-7 place-items-center text-content-muted hover:bg-surface-hover hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Accent Color (Pure circular dots, zero pills) */}
        <div role="group" aria-labelledby={accentGroupId} className="flex items-center gap-3 py-2.5">
          <RowLabel
            id={accentGroupId}
            label="Accent"
            customized={accentCustomized}
            resetAriaLabel="Reset accent color to layout default"
            onReset={() => updateStyle('accent_color', null)}
          />
          <div className="flex flex-1 min-w-0 items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {ACCENTS.map((accent) => {
                const isOverride = activeAccent === accent.id
                const isEffective = effective.accentColor === accent.id
                return (
                  <button
                    key={accent.id}
                    type="button"
                    aria-label={`${accent.label} accent`}
                    aria-pressed={isOverride}
                    title={accent.label}
                    onClick={() => updateStyle('accent_color', accent.id)}
                    className={`relative h-5 w-5 shrink-0 rounded-full border border-slate-400/50 dark:border-zinc-500/70 transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 focus-visible:ring-offset-surface motion-reduce:transition-none ${accent.swatch} ${
                      isOverride
                        ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-surface dark:ring-white'
                        : isEffective
                          ? 'ring-1 ring-slate-400 ring-offset-2 ring-offset-surface dark:ring-zinc-400'
                          : ''
                    }`}
                  />
                )
              })}
            </div>
            <span className="truncate text-xs text-content-muted">
              {activeAccentMeta.label}
              {!accentCustomized && <span className="opacity-70"> (default)</span>}
            </span>
          </div>
        </div>

        {/* Row 3: Space & Margins (Native range slider + compact margin switch) */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
          <RowLabel
            label="Space"
            htmlFor={densitySliderId}
            customized={spaceCustomized}
            resetAriaLabel="Reset spacing and margins to layout default"
            onReset={() => onChange(updateMultipleStyles(presentation, { density: null, margin: null }))}
          />
          <div className="flex flex-1 min-w-0 flex-wrap items-center gap-3">
            <div className="flex min-w-[130px] flex-1 items-center gap-2">
              <button
                type="button"
                onClick={() => updateStyle('density', 'compact')}
                className="text-[11px] font-medium text-content-muted hover:text-content-primary transition-colors"
              >
                Tight
              </button>
              <input
                id={densitySliderId}
                type="range"
                min={0}
                max={2}
                step={1}
                value={densityIndex}
                aria-label="Spacing density"
                aria-valuetext={DENSITY_LABELS[effective.density]}
                onChange={(event) => {
                  const next = DENSITY_STEPS[Number(event.target.value)] ?? 'balanced'
                  updateStyle('density', next)
                }}
                className="studio-range-slider flex-1"
                style={{
                  '--attr-min': 0,
                  '--attr-max': 2,
                  '--control-value': densityIndex,
                } as CSSProperties}
              />
              <button
                type="button"
                onClick={() => updateStyle('density', 'spacious')}
                className="text-[11px] font-medium text-content-muted hover:text-content-primary transition-colors"
              >
                Open
              </button>
            </div>

            <div
              className="inline-flex h-8 shrink-0 items-center rounded-lg border border-border-theme bg-surface-subtle overflow-hidden focus-within:ring-2 focus-within:ring-brand-600"
              title="Enter any page margin from 0.40 to 0.85 in (0.05 in steps). Clear to use layout default."
            >
              <button
                type="button"
                aria-label="Decrease margins"
                disabled={effectiveMarginIn <= MIN_MARGIN_IN}
                onClick={() => stepMargin(-MARGIN_STEP_IN)}
                className="grid h-full w-7 place-items-center text-content-muted hover:bg-surface-hover hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Minus className="h-3 w-3" aria-hidden="true" />
              </button>
              <input
                id={marginInputId}
                type="number"
                inputMode="decimal"
                min={MIN_MARGIN_IN}
                max={MAX_MARGIN_IN}
                step={MARGIN_STEP_IN}
                aria-label="Margins in inches"
                value={marginDraft}
                onChange={(event) => handleMarginInputChange(event.target.value)}
                onBlur={commitMarginDraft}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    commitMarginDraft()
                  }
                }}
                className={`studio-pt-input h-full w-11 bg-transparent text-center text-xs font-semibold tabular-nums focus:outline-none ${
                  activeMargin !== null ? 'text-content-primary' : 'text-content-secondary'
                }`}
              />
              <span className="pr-1.5 text-[11px] font-medium text-content-muted select-none">in</span>
              <button
                type="button"
                aria-label="Increase margins"
                disabled={effectiveMarginIn >= MAX_MARGIN_IN}
                onClick={() => stepMargin(MARGIN_STEP_IN)}
                className="grid h-full w-7 place-items-center text-content-muted hover:bg-surface-hover hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Row 4: Details (Header alignment + Section lines + Contact icons on ONE row) */}
        <div role="group" aria-labelledby={detailsGroupId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
          <RowLabel
            id={detailsGroupId}
            label="Details"
            customized={detailsCustomized}
            resetAriaLabel="Reset layout details to layout default"
            onReset={() =>
              onChange(
                updateMultipleStyles(presentation, {
                  header_alignment: null,
                  heading_style: null,
                  contact_icons: null,
                }),
              )
            }
          />
          <div className="flex flex-1 min-w-0 flex-wrap items-center gap-2">
            {/* Header Alignment segmented icon pair */}
            <div
              role="group"
              aria-label="Header alignment"
              className="inline-flex h-7 items-center rounded-lg border border-border-theme bg-surface-subtle p-0.5"
            >
              <button
                type="button"
                aria-label="Centered header"
                aria-pressed={activeHeaderAlignment === 'center'}
                title="Centered header"
                onClick={() => updateStyle('header_alignment', 'center')}
                className={`inline-flex h-full items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                  effective.headerAlignment === 'center' ? SEG_ACTIVE : SEG_INACTIVE
                }`}
              >
                <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Center</span>
              </button>
              <button
                type="button"
                aria-label="Left-aligned header"
                aria-pressed={activeHeaderAlignment === 'left'}
                title="Left-aligned header"
                onClick={() => updateStyle('header_alignment', 'left')}
                className={`inline-flex h-full items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                  effective.headerAlignment === 'left' ? SEG_ACTIVE : SEG_INACTIVE
                }`}
              >
                <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Left</span>
              </button>
            </div>

            {/* Section dividers toggle */}
            <button
              type="button"
              aria-label="Section dividers"
              aria-pressed={effective.headingStyle === 'ruled'}
              title="Toggle horizontal lines below section headings"
              onClick={() =>
                updateStyle('heading_style', effective.headingStyle === 'ruled' ? 'clean' : 'ruled')
              }
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                effective.headingStyle === 'ruled'
                  ? 'border-border-theme bg-surface-subtle text-content-primary hover:bg-surface-hover'
                  : 'border-border-theme bg-surface text-content-muted hover:text-content-primary'
              }`}
            >
              <span>Lines: {effective.headingStyle === 'ruled' ? 'On' : 'Off'}</span>
            </button>

            {/* Contact icons toggle */}
            <button
              type="button"
              aria-label="Contact icons"
              aria-pressed={effective.contactIcons}
              title="Show or hide small contact icons in the header"
              onClick={() => updateStyle('contact_icons', !effective.contactIcons)}
              className={`inline-flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                effective.contactIcons
                  ? 'border-border-theme bg-surface-subtle text-content-primary hover:bg-surface-hover'
                  : 'border-border-theme bg-surface text-content-muted hover:text-content-primary'
              }`}
            >
              <span>Icons: {effective.contactIcons ? 'On' : 'Off'}</span>
            </button>
          </div>
        </div>
      </div>

      {customized && (
        <p className="mt-1.5 text-[11px] text-content-muted">
          Click any blue dot beside a label to reset that row to layout defaults.
        </p>
      )}
    </fieldset>
  )
}

function RowLabel({
  id,
  label,
  htmlFor,
  customized,
  resetAriaLabel,
  onReset,
}: {
  id?: string
  label: string
  htmlFor?: string
  customized: boolean
  resetAriaLabel: string
  onReset: () => void
}) {
  return (
    <div className="flex w-16 shrink-0 items-center gap-1.5">
      {htmlFor ? (
        <label id={id} htmlFor={htmlFor} className="text-xs font-medium text-content-muted">
          {label}
        </label>
      ) : (
        <span id={id} className="text-xs font-medium text-content-muted">
          {label}
        </span>
      )}
      {customized && (
        <button
          type="button"
          aria-label={resetAriaLabel}
          title={resetAriaLabel}
          onClick={onReset}
          className="h-2 w-2 shrink-0 rounded-full bg-brand-600 transition-transform hover:scale-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 dark:bg-sky-400"
        />
      )}
    </div>
  )
}
