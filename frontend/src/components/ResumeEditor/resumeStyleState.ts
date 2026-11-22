import type {
  ResumeExtendedStyleValues,
  ResumePresentation,
  ResumeStyleOptions,
  ResumeStyleOverrideValues,
  ResumeTemplateId,
} from '../../types'

export const DEFAULT_RESUME_STYLE_OPTIONS: ResumeStyleOptions = {}

export const MIN_FONT_SIZE_PT = 8.5
export const MAX_FONT_SIZE_PT = 13
export const FONT_SIZE_STEP_PT = 0.5

export const MIN_MARGIN_IN = 0.4
export const MAX_MARGIN_IN = 0.85
export const MARGIN_STEP_IN = 0.05

export const COMPACT_FIT_FONT_SIZE_PT = 9.5
export const COMPACT_FIT_MARGIN_IN = MIN_MARGIN_IN

export function fontSizeToPt(
  value: ResumeExtendedStyleValues['font_size'] | null | undefined,
  templateId: ResumeTemplateId = 'professional',
): number {
  if (value === 'small') return 10
  if (value === 'medium') return 11
  if (value === 'large') return 12
  if (typeof value === 'number' && Number.isFinite(value)) {
    const clamped = Math.min(MAX_FONT_SIZE_PT, Math.max(MIN_FONT_SIZE_PT, value))
    return Math.round(clamped * 2) / 2
  }
  return templateId === 'compact' ? 10 : 11
}

export function normalizeFontSizeOverride(pt: number): ResumeExtendedStyleValues['font_size'] {
  const clamped = Math.min(MAX_FONT_SIZE_PT, Math.max(MIN_FONT_SIZE_PT, pt))
  const snapped = Math.round(clamped * 2) / 2
  if (snapped === 10) return 'small'
  if (snapped === 11) return 'medium'
  if (snapped === 12) return 'large'
  return snapped
}

export function marginToInches(
  value: ResumeExtendedStyleValues['margin'] | null | undefined,
  templateId: ResumeTemplateId = 'professional',
): number {
  if (value === 'narrow') return 0.48
  if (value === 'standard') return 0.65
  if (typeof value === 'number' && Number.isFinite(value)) {
    const clamped = Math.min(MAX_MARGIN_IN, Math.max(MIN_MARGIN_IN, value))
    return Number((Math.round(clamped * 20) / 20).toFixed(2))
  }
  return templateId === 'compact' ? 0.48 : 0.65
}

export function normalizeMarginOverride(inches: number): ResumeExtendedStyleValues['margin'] {
  const clamped = Math.min(MAX_MARGIN_IN, Math.max(MIN_MARGIN_IN, inches))
  const snapped = Number((Math.round(clamped * 20) / 20).toFixed(2))
  if (snapped === 0.65) return 'standard'
  return snapped
}

export function stepMarginInches(currentInches: number, delta: number): number {
  // Handle the legacy 0.48" narrow preset gracefully without skipping 0.50" or 0.45".
  if (Math.abs(currentInches - 0.48) < 1e-6) {
    return delta > 0 ? 0.5 : 0.45
  }
  const next = currentInches + delta
  const clamped = Math.min(MAX_MARGIN_IN, Math.max(MIN_MARGIN_IN, next))
  return Number((Math.round(clamped * 20) / 20).toFixed(2))
}

export const ACCENT_COLOR_HEX: Record<ResumeExtendedStyleValues['accent_color'], string> = {
  black: '#000000',
  navy: '#1f3a5f',
  teal: '#0f6266',
  slate: '#475569',
  forest: '#1b593a',
}

export interface ResolvedResumeStyle {
  templateId: ResumeTemplateId
  fontFamily: 'default' | ResumeExtendedStyleValues['font_family']
  fontSize: ResumeExtendedStyleValues['font_size']
  fontSizePt: number
  density: ResumeExtendedStyleValues['density']
  margin: ResumeExtendedStyleValues['margin']
  marginInches: number
  headingStyle: ResumeExtendedStyleValues['heading_style']
  headingFace: 'small-caps' | 'bold'
  headingSize: 'compact' | 'standard'
  nameStyle: 'small-caps'
  accentColor: ResumeExtendedStyleValues['accent_color']
  accentHex: string
  contactIcons: boolean
  headerAlignment: ResumeExtendedStyleValues['header_alignment']
}

export function resolveEffectiveResumeStyle(
  presentation?: ResumePresentation | null,
): ResolvedResumeStyle {
  const templateId: ResumeTemplateId = presentation?.template_id ?? 'professional'
  const fontFamily = presentation ? selectedResumeStyle(presentation, 'font_family') : null
  const fontSize = (presentation ? selectedResumeStyle(presentation, 'font_size') : null)
    ?? (templateId === 'compact' ? 'small' : 'medium')
  const fontSizePt = fontSizeToPt(fontSize, templateId)
  const density = (presentation ? selectedResumeStyle(presentation, 'density') : null)
    ?? (templateId === 'compact' ? 'compact' : templateId === 'student' ? 'spacious' : 'balanced')
  const margin = (presentation ? selectedResumeStyle(presentation, 'margin') : null)
    ?? (templateId === 'compact' ? 'narrow' : 'standard')
  const marginInches = marginToInches(margin, templateId)
  const headingStyle = (presentation ? selectedResumeStyle(presentation, 'heading_style') : null) ?? 'ruled'
  const accentColor = (presentation ? selectedResumeStyle(presentation, 'accent_color') : null) ?? 'black'
  const contactIcons = (presentation ? selectedResumeStyle(presentation, 'contact_icons') : null) ?? true
  const headerAlignment = (presentation ? selectedResumeStyle(presentation, 'header_alignment') : null) ?? 'center'
  const headingFace = templateId === 'student' ? 'bold' : 'small-caps'

  return {
    templateId,
    fontFamily: fontFamily ?? 'default',
    fontSize,
    fontSizePt,
    density,
    margin,
    marginInches,
    headingStyle,
    headingFace,
    headingSize: templateId === 'compact' ? 'compact' : 'standard',
    nameStyle: 'small-caps',
    accentColor,
    accentHex: ACCENT_COLOR_HEX[accentColor],
    contactIcons,
    headerAlignment,
  }
}

export const STYLE_FIELDS = [
  'font_family',
  'density',
  'margin',
  'heading_style',
  'accent_color',
  'contact_icons',
  'header_alignment',
  'font_size',
] as const

export function selectedResumeStyle<Key extends keyof ResumeExtendedStyleValues>(
  presentation: ResumePresentation,
  key: Key,
): ResumeExtendedStyleValues[Key] | null {
  const styles = presentation.style_options
  if (styles.style_revision !== 'style-v2') return null
  const value = styles[key]
  return (value ?? null) as ResumeExtendedStyleValues[Key] | null
}

export function countActiveStyleOverrides(presentation: ResumePresentation): number {
  const styles = presentation.style_options
  if (styles.style_revision !== 'style-v2') return 0
  return STYLE_FIELDS.filter((field) => styles[field] != null).length
}

export function applyCompactFitPreset(presentation: ResumePresentation): ResumePresentation {
  const styles = presentation.style_options
  const currentSizePt = fontSizeToPt(
    selectedResumeStyle(presentation, 'font_size'),
    presentation.template_id,
  )
  const targetFontSize = currentSizePt < COMPACT_FIT_FONT_SIZE_PT ? currentSizePt : COMPACT_FIT_FONT_SIZE_PT
  return {
    template_id: 'compact',
    style_options: {
      ...(styles.style_revision === 'style-v2' ? styles : {}),
      style_revision: 'style-v2',
      density: 'compact',
      font_size: targetFontSize,
      margin: COMPACT_FIT_MARGIN_IN,
    },
  }
}

export function isCompactFitApplied(
  presentation: ResumePresentation | null | undefined,
  stylePanelEnabled = true,
): boolean {
  if (!presentation) return false
  if (!stylePanelEnabled) {
    return presentation.template_id === 'compact'
  }
  const effective = resolveEffectiveResumeStyle(presentation)
  return (
    presentation.template_id === 'compact'
    && effective.density === 'compact'
    && effective.fontSizePt <= COMPACT_FIT_FONT_SIZE_PT
    && effective.marginInches <= COMPACT_FIT_MARGIN_IN + 1e-6
  )
}

export function presentationsMatch(left: ResumePresentation, right: ResumePresentation): boolean {
  if (left.template_id !== right.template_id) return false
  const leftRev = left.style_options.style_revision ?? null
  const rightRev = right.style_options.style_revision ?? null
  if (leftRev !== rightRev) return false
  return STYLE_FIELDS.every((field) => {
    const leftVal = selectedResumeStyle(left, field)
    const rightVal = selectedResumeStyle(right, field)
    if (field === 'font_size') {
      if (leftVal === null || rightVal === null) return leftVal === rightVal
      return fontSizeToPt(leftVal as ResumeExtendedStyleValues['font_size'], left.template_id)
        === fontSizeToPt(rightVal as ResumeExtendedStyleValues['font_size'], right.template_id)
    }
    if (field === 'margin') {
      if (leftVal === null || rightVal === null) return leftVal === rightVal
      return marginToInches(leftVal as ResumeExtendedStyleValues['margin'], left.template_id)
        === marginToInches(rightVal as ResumeExtendedStyleValues['margin'], right.template_id)
    }
    return leftVal === rightVal
  })
}

export function updateResumeStyle<Key extends keyof ResumeExtendedStyleValues>(
  presentation: ResumePresentation,
  key: Key,
  value: ResumeExtendedStyleValues[Key] | null,
): ResumePresentation {
  const overrides: ResumeStyleOverrideValues = presentation.style_options.style_revision === 'style-v2'
    ? { ...presentation.style_options }
    : {}
  overrides[key] = value
  for (const field of STYLE_FIELDS) {
    if (overrides[field] == null) delete overrides[field]
  }
  return {
    ...presentation,
    style_options: STYLE_FIELDS.some((field) => overrides[field] != null)
      ? { ...overrides, style_revision: 'style-v2' }
      : {},
  }
}
