import type {
  LegacyResumeStyleOptions,
  ResumeExtendedStyleValues,
  ResumePresentation,
  ResumeStyleOverrideValues,
} from '../../types'

// These inert fields retain the original, unactivated API contract.
export const DEFAULT_RESUME_STYLE_OPTIONS: LegacyResumeStyleOptions = {
  font_family: 'lato',
  density: 'balanced',
  margin: 'standard',
  heading_style: 'ruled',
  accent_color: 'black',
  contact_icons: true,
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
  const values: ResumeStyleOverrideValues = styles
  return styles.style_revision ? values[key] ?? null : null
}

export function countActiveStyleOverrides(presentation: ResumePresentation): number {
  const styles = presentation.style_options
  if (styles.style_revision === 'style-v2') {
    return STYLE_FIELDS.filter((field) => styles[field] != null).length
  }
  return styles.style_revision ? 6 : 0
}

export function applyCompactFitPreset(presentation: ResumePresentation): ResumePresentation {
  const styles = presentation.style_options
  const nextStyleOptions = styles.style_revision === 'style-v1'
    ? { ...styles, density: 'compact' as const, margin: 'narrow' as const }
    : {
        ...(styles.style_revision === 'style-v2' ? styles : {}),
        style_revision: 'style-v2' as const,
        density: 'compact' as const,
        margin: 'narrow' as const,
      }
  return {
    template_id: 'compact',
    style_options: nextStyleOptions,
  }
}

export function presentationsMatch(left: ResumePresentation, right: ResumePresentation): boolean {
  if (left.template_id !== right.template_id) return false
  const leftRev = left.style_options.style_revision ?? null
  const rightRev = right.style_options.style_revision ?? null
  if (leftRev !== rightRev) return false
  return STYLE_FIELDS.every(
    (field) => selectedResumeStyle(left, field) === selectedResumeStyle(right, field),
  )
}

export function updateResumeStyle<Key extends keyof ResumeExtendedStyleValues>(
  presentation: ResumePresentation,
  key: Key,
  value: ResumeExtendedStyleValues[Key] | null,
): ResumePresentation {
  if (presentation.style_options.style_revision === 'style-v1') {
    if (value === null) throw new Error('Restore layout defaults before using inherited settings on this design.')
    if (key === 'header_alignment' || key === 'font_size') {
      throw new Error('Restore layout defaults before using extended style settings on this design.')
    }
    return { ...presentation, style_options: { ...presentation.style_options, [key]: value } }
  }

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
      : { ...DEFAULT_RESUME_STYLE_OPTIONS },
  }
}
