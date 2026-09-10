import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ResumePresentation } from '../../types'
import ResumeDesignPanel from './ResumeDesignPanel'
import ResumeStylePanel from './ResumeStylePanel'
import { DEFAULT_RESUME_STYLE_OPTIONS, selectedResumeStyle, updateResumeStyle } from './resumeStyleState'

const defaults: ResumePresentation = {
  template_id: 'compact',
  style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS },
}

function Harness({ initial = defaults }: { initial?: ResumePresentation }) {
  const [presentation, setPresentation] = useState(initial)
  return (
    <>
      <ResumeStylePanel presentation={presentation} onChange={setPresentation} />
      <output aria-label="Current presentation">{JSON.stringify(presentation)}</output>
    </>
  )
}

function current(): ResumePresentation {
  return JSON.parse(screen.getByLabelText('Current presentation').textContent ?? '{}')
}

function openAdvanced() {
  fireEvent.click(screen.getByText('Advanced layout settings'))
}

describe('Independent resume style controls', () => {
  it('shows inherited settings rather than the inactive legacy placeholder values', () => {
    render(<Harness />)
    openAdvanced()
    for (const name of ['Font family', 'Spacing', 'Margins', 'Section dividers', 'Contact icons']) {
      expect(screen.getByLabelText(name)).toHaveValue('default')
    }
    expect(screen.getByRole('button', { name: 'Layout default accent' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Black accent' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('changes accent without sending implicit font, margin, heading, icon, or spacing overrides', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Navy accent' }))
    expect(current()).toEqual({ template_id: 'compact', style_options: { style_revision: 'style-v2', accent_color: 'navy' } })
    expect(screen.getByLabelText('Font family')).toHaveValue('default')
    expect(screen.getByLabelText('Spacing')).toHaveValue('default')
    expect(screen.getByLabelText('Margins')).toHaveValue('default')
    expect(screen.getByLabelText('Contact icons')).toHaveValue('default')
  })

  it('removes only the selected override when returning a setting to Layout default', () => {
    render(<Harness />)
    openAdvanced()
    fireEvent.change(screen.getByLabelText('Margins'), { target: { value: 'narrow' } })
    fireEvent.click(screen.getByRole('button', { name: 'Teal accent' }))
    fireEvent.change(screen.getByLabelText('Margins'), { target: { value: 'default' } })
    expect(current().style_options).toEqual({ style_revision: 'style-v2', accent_color: 'teal' })
    fireEvent.click(screen.getByRole('button', { name: 'Layout default accent' }))
    expect(current()).toEqual(defaults)
    expect(screen.queryByRole('button', { name: 'Restore layout defaults' })).not.toBeInTheDocument()
  })

  it('preserves explicit false and restores defaults without keeping hidden overrides', () => {
    render(<Harness />)
    openAdvanced()
    fireEvent.change(screen.getByLabelText('Contact icons'), { target: { value: 'hide' } })
    expect(current().style_options).toEqual({ style_revision: 'style-v2', contact_icons: false })
    fireEvent.change(screen.getByLabelText('Font family'), { target: { value: 'libertinus' } })
    fireEvent.click(screen.getByRole('button', { name: 'Restore layout defaults' }))
    expect(current()).toEqual(defaults)
    expect(screen.getByLabelText('Contact icons')).toHaveValue('default')
  })

  it('does not migrate an existing style-v1 design when editing one of its settings', () => {
    const legacy: ResumePresentation = {
      ...defaults,
      style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS, style_revision: 'style-v1', font_family: 'source-sans', density: 'spacious' },
    }
    render(<Harness initial={legacy} />)
    fireEvent.click(screen.getByRole('button', { name: 'Navy accent' }))
    expect(current()).toEqual({ ...legacy, style_options: { ...legacy.style_options, accent_color: 'navy' } })
    expect(within(screen.getByLabelText('Font family')).queryByRole('option', { name: 'Layout default' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('Font family')).toHaveValue('source-sans')
    expect(screen.getByLabelText('Spacing')).toHaveValue('spacious')
  })

  it('shows sparse customizations accurately in the collapsed design summary', () => {
    render(
      <ResumeDesignPanel
        presentation={{ ...defaults, style_options: { style_revision: 'style-v2', accent_color: 'navy' } }}
        stylePanelEnabled
        onSelectLayout={vi.fn()}
        onChange={vi.fn()}
      />,
    )
    expect(screen.getByText('Condensed · 1 custom setting · Other settings use layout defaults')).toBeInTheDocument()
    expect(screen.queryByText(/Default styling/)).not.toBeInTheDocument()
  })
})

describe('Resume override state', () => {
  it('round-trips sparse/null inheritance without mutating the input', () => {
    const original: ResumePresentation = { ...defaults, style_options: { style_revision: 'style-v2', font_family: null, contact_icons: false } }
    const next = updateResumeStyle(original, 'accent_color', 'navy')
    expect(next.style_options).toEqual({ style_revision: 'style-v2', contact_icons: false, accent_color: 'navy' })
    expect(original.style_options).toEqual({ style_revision: 'style-v2', font_family: null, contact_icons: false })
    expect(selectedResumeStyle(original, 'font_family')).toBeNull()
    expect(selectedResumeStyle(original, 'contact_icons')).toBe(false)
  })

  it('rejects implicit conversion of legacy complete styles to inherited settings', () => {
    const legacy: ResumePresentation = { ...defaults, style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS, style_revision: 'style-v1' } }
    expect(() => updateResumeStyle(legacy, 'density', null)).toThrow('Restore layout defaults')
  })
})
