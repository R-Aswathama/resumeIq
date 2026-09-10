import type { LegacyResumeStyleOptions, ResumePresentation, ResumeStyleOverrideValues, ResumeStyleValues } from '../../types'

// These inert fields retain the original, unactivated API contract.
export const DEFAULT_RESUME_STYLE_OPTIONS: LegacyResumeStyleOptions = {
  font_family: 'lato',
  density: 'balanced',
  margin: 'standard',
  heading_style: 'ruled',
  accent_color: 'black',
  contact_icons: true,
}

export const STYLE_FIELDS = ['font_family', 'density', 'margin', 'heading_style', 'accent_color', 'contact_icons'] as const

export function selectedResumeStyle<Key extends keyof ResumeStyleValues>(
  presentation: ResumePresentation,
  key: Key,
): ResumeStyleValues[Key] | null {
  const styles = presentation.style_options
  const values: ResumeStyleOverrideValues = styles
  return styles.style_revision ? values[key] ?? null : null
}

export function updateResumeStyle<Key extends keyof ResumeStyleValues>(
  presentation: ResumePresentation,
  key: Key,
  value: ResumeStyleValues[Key] | null,
): ResumePresentation {
  if (presentation.style_options.style_revision === 'style-v1') {
    if (value === null) throw new Error('Restore layout defaults before using inherited settings on this design.')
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
