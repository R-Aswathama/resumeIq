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

describe('Independent resume style controls', () => {
  it('shows inherited settings across all 1-click font and layout controls', () => {
    render(<Harness />)
    for (const defaultButton of [
      'Layout default font',
      'Layout default accent',
      'Layout default spacing',
      'Layout default margins',
      'Layout default header alignment',
      'Layout default text size',
      'Layout default dividers',
      'Layout default contact icons',
    ]) {
      expect(screen.getByRole('button', { name: defaultButton })).toHaveAttribute('aria-pressed', 'true')
    }
    expect(screen.getByRole('button', { name: 'Black accent' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Slate accent' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Forest accent' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Lato font' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('supports extended style-v2 controls (Slate/Forest accents, header alignment, text size) independently', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Forest accent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Left-aligned header' }))
    fireEvent.click(screen.getByRole('button', { name: 'Compact 10pt text size' }))
    expect(current()).toEqual({
      template_id: 'compact',
      style_options: {
        style_revision: 'style-v2',
        accent_color: 'forest',
        header_alignment: 'left',
        font_size: 'small',
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Layout default header alignment' }))
    fireEvent.click(screen.getByRole('button', { name: 'Layout default text size' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', accent_color: 'forest' })
  })

  it('changes accent without sending implicit font, margin, heading, icon, or spacing overrides', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Navy accent' }))
    expect(current()).toEqual({ template_id: 'compact', style_options: { style_revision: 'style-v2', accent_color: 'navy' } })
    expect(screen.getByRole('button', { name: 'Layout default font' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Layout default spacing' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Layout default margins' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Layout default contact icons' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('removes only the selected override when returning a setting to Layout default', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Narrow margins' }))
    fireEvent.click(screen.getByRole('button', { name: 'Teal accent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Layout default margins' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', accent_color: 'teal' })
    fireEvent.click(screen.getByRole('button', { name: 'Layout default accent' }))
    expect(current()).toEqual(defaults)
    expect(screen.queryByRole('button', { name: 'Restore layout defaults' })).not.toBeInTheDocument()
  })

  it('preserves explicit false and restores defaults without keeping hidden overrides', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Hide contact icons' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', contact_icons: false })
    fireEvent.click(screen.getByRole('button', { name: 'Libertinus font' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restore layout defaults' }))
    expect(current()).toEqual(defaults)
    expect(screen.getByRole('button', { name: 'Layout default contact icons' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('does not migrate an existing style-v1 design when editing one of its settings', () => {
    const legacy: ResumePresentation = {
      ...defaults,
      style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS, style_revision: 'style-v1', font_family: 'source-sans', density: 'spacious' },
    }
    render(<Harness initial={legacy} />)
    fireEvent.click(screen.getByRole('button', { name: 'Navy accent' }))
    expect(current()).toEqual({ ...legacy, style_options: { ...legacy.style_options, accent_color: 'navy' } })
    const fontGroup = screen.getByRole('group', { name: 'Font family' })
    expect(within(fontGroup).queryByRole('button', { name: 'Layout default font' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Source Sans font' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Relaxed spacing' })).toHaveAttribute('aria-pressed', 'true')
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
    expect(() => updateResumeStyle(legacy, 'header_alignment', 'left')).toThrow('Restore layout defaults')
    expect(() => updateResumeStyle(legacy, 'font_size', 'small')).toThrow('Restore layout defaults')
  })
})
