import { ChevronDown, Palette } from 'lucide-react'
import { useState } from 'react'
import type { ResumePresentation } from '../../types'
import ResumeStylePanel from './ResumeStylePanel'
import ResumeTemplateGallery from './ResumeTemplateGallery'
import { STYLE_FIELDS } from './resumeStyleState'

const LAYOUT_LABELS: Record<ResumePresentation['template_id'], string> = {
  professional: 'Classic',
  compact: 'Condensed',
  student: 'Bold',
}

const FONT_LABELS = {
  lato: 'Lato',
  'source-sans': 'Source Sans',
  libertinus: 'Libertinus',
} as const

const SPACING_LABELS = {
  compact: 'Tight',
  balanced: 'Balanced',
  spacious: 'Relaxed',
} as const

const ACCENT_LABELS = {
  black: 'Black',
  navy: 'Navy',
  teal: 'Teal',
} as const

export default function ResumeDesignPanel({
  presentation,
  stylePanelEnabled,
  onSelectLayout,
  onChange,
}: {
  presentation: ResumePresentation
  stylePanelEnabled: boolean
  onSelectLayout: (templateId: ResumePresentation['template_id']) => void
  onChange: (presentation: ResumePresentation) => void
}) {
  const [open, setOpen] = useState(false)
  const summary = designSummary(presentation, stylePanelEnabled)

  return (
    <section className="min-w-0 max-w-full border-y border-slate-200">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="resume-design-settings"
        aria-label={open ? 'Close design settings' : 'Change design settings'}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-14 min-w-0 w-full items-center gap-3 py-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-offset-2"
      >
        <Palette className="h-5 w-5 shrink-0 text-brand-700" aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900">Design</span>
          <span className="mt-0.5 block truncate text-xs text-slate-600">{summary}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-brand-700">{open ? 'Close' : 'Change'}</span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>

      {open && (
        <div id="resume-design-settings" className="grid min-w-0 gap-4 border-t border-slate-200 py-4">
          <ResumeTemplateGallery
            embedded
            selected={presentation.template_id}
            onSelect={onSelectLayout}
          />
          {stylePanelEnabled && (
            <ResumeStylePanel
              embedded
              presentation={presentation}
              onChange={onChange}
            />
          )}
          <div className="flex justify-end border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="min-h-11 rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function designSummary(presentation: ResumePresentation, stylePanelEnabled: boolean): string {
  const layout = LAYOUT_LABELS[presentation.template_id]
  if (!stylePanelEnabled) return layout
  const styles = presentation.style_options
  if (styles.style_revision === 'style-v2') {
    const count = STYLE_FIELDS.filter((field) => styles[field] != null).length
    return count === 0
      ? `${layout} · Default styling`
      : `${layout} · ${count} custom setting${count === 1 ? '' : 's'}${count < STYLE_FIELDS.length ? ' · Other settings use layout defaults' : ''}`
  }
  if (!styles.style_revision) return `${layout} · Default styling`
  return [
    layout,
    FONT_LABELS[styles.font_family],
    SPACING_LABELS[styles.density],
    ACCENT_LABELS[styles.accent_color],
  ].join(' · ')
}