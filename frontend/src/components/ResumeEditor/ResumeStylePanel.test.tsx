import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ResumePresentation } from '../../types'
import ResumeDesignPanel from './ResumeDesignPanel'
import ResumeStylePanel from './ResumeStylePanel'
import {
  DEFAULT_RESUME_STYLE_OPTIONS,
  fontSizeToPt,
  marginToInches,
  normalizeFontSizeOverride,
  normalizeMarginOverride,
  selectedResumeStyle,
  stepMarginInches,
  updateResumeStyle,
} from './resumeStyleState'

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

describe('Flat Option A resume style controls', () => {
  it('shows inherited layout defaults cleanly without per-row Default buttons or card clutter', () => {
    render(<Harness />)
    expect(screen.getByText('Layout defaults')).toBeInTheDocument()
    expect(screen.getByLabelText('Font family')).toHaveValue('')
    expect(screen.getByLabelText('Text size in pt')).toHaveValue(10)
    expect(screen.getByRole('slider', { name: 'Spacing density' })).toHaveAttribute('aria-valuetext', 'Tight')
    expect(screen.getByRole('button', { name: 'Black accent' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Slate accent' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Forest accent' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: 'Restore layout defaults' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Reset .* to layout default/ })).not.toBeInTheDocument()
  })

  it('supports custom numeric text size typing, steppers, clamping, and clearing back to default', () => {
    render(<Harness />)
    const sizeInput = screen.getByLabelText('Text size in pt')

    // Typing a custom half-point size applies immediately
    fireEvent.change(sizeInput, { target: { value: '9.5' } })
    expect(current()).toEqual({
      template_id: 'compact',
      style_options: { style_revision: 'style-v2', font_size: 9.5 },
    })

    // Stepper + increases by 0.5pt (10pt canonicalizes to 'small')
    fireEvent.click(screen.getByRole('button', { name: 'Increase text size' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', font_size: 'small' })

    // Stepper + again -> 10.5pt
    fireEvent.click(screen.getByRole('button', { name: 'Increase text size' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', font_size: 10.5 })

    // Typing out-of-range value clamps safely on blur
    fireEvent.change(sizeInput, { target: { value: '16' } })
    fireEvent.blur(sizeInput)
    expect(current().style_options).toEqual({ style_revision: 'style-v2', font_size: 13 })
    expect(screen.getByRole('button', { name: 'Increase text size' })).toBeDisabled()

    // Lower clamp at 8.5pt
    fireEvent.change(sizeInput, { target: { value: '6' } })
    fireEvent.blur(sizeInput)
    expect(current().style_options).toEqual({ style_revision: 'style-v2', font_size: 8.5 })
    expect(screen.getByRole('button', { name: 'Decrease text size' })).toBeDisabled()

    // Clearing input resets font_size back to layout default
    fireEvent.change(sizeInput, { target: { value: '' } })
    fireEvent.blur(sizeInput)
    expect(current()).toEqual(defaults)
  })

  it('supports extended style-v2 controls (Slate/Forest accents, header alignment, text size) independently', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Forest accent' }))
    fireEvent.click(screen.getByRole('button', { name: 'Left-aligned header' }))
    fireEvent.change(screen.getByLabelText('Text size in pt'), { target: { value: '10.5' } })
    expect(current()).toEqual({
      template_id: 'compact',
      style_options: {
        style_revision: 'style-v2',
        accent_color: 'forest',
        header_alignment: 'left',
        font_size: 10.5,
      },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Reset layout details to layout default' }))
    fireEvent.click(screen.getByRole('button', { name: 'Reset typography to layout default' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', accent_color: 'forest' })
  })

  it('changes accent without sending implicit font, margin, heading, icon, or spacing overrides', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Navy accent' }))
    expect(current()).toEqual({
      template_id: 'compact',
      style_options: { style_revision: 'style-v2', accent_color: 'navy' },
    })
    expect(screen.getByRole('button', { name: 'Reset accent color to layout default' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset typography to layout default' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset spacing and margins to layout default' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Reset layout details to layout default' })).not.toBeInTheDocument()
  })

  it('removes only the selected row override when clicking its modified dot', () => {
    render(<Harness />)
    fireEvent.change(screen.getByLabelText('Margins in inches'), { target: { value: '0.55' } })
    fireEvent.click(screen.getByRole('button', { name: 'Teal accent' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', margin: 0.55, accent_color: 'teal' })
    fireEvent.click(screen.getByRole('button', { name: 'Reset spacing and margins to layout default' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', accent_color: 'teal' })
    fireEvent.click(screen.getByRole('button', { name: 'Reset accent color to layout default' }))
    expect(current()).toEqual(defaults)
    expect(screen.queryByRole('button', { name: 'Restore layout defaults' })).not.toBeInTheDocument()
  })

  it('preserves explicit false and restores defaults without keeping hidden overrides', () => {
    render(<Harness />)
    fireEvent.click(screen.getByRole('button', { name: 'Contact icons' }))
    expect(current().style_options).toEqual({ style_revision: 'style-v2', contact_icons: false })
    fireEvent.change(screen.getByLabelText('Font family'), { target: { value: 'libertinus' } })
    fireEvent.click(screen.getByRole('button', { name: 'Restore layout defaults' }))
    expect(current()).toEqual(defaults)
    expect(screen.getByLabelText('Font family')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Contact icons' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('preserves existing style-v2 overrides when editing another setting', () => {
    const initial: ResumePresentation = {
      ...defaults,
      style_options: { style_revision: 'style-v2', font_family: 'source-sans', density: 'spacious' },
    }
    render(<Harness initial={initial} />)
    fireEvent.click(screen.getByRole('button', { name: 'Navy accent' }))
    expect(current()).toEqual({
      ...initial,
      style_options: { ...initial.style_options, accent_color: 'navy' },
    })
    expect(screen.getByLabelText('Font family')).toHaveValue('source-sans')
    expect(screen.getByRole('slider', { name: 'Spacing density' })).toHaveAttribute('aria-valuetext', 'Open')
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
    const original: ResumePresentation = {
      ...defaults,
      style_options: { style_revision: 'style-v2', font_family: null, contact_icons: false },
    }
    const next = updateResumeStyle(original, 'accent_color', 'navy')
    expect(next.style_options).toEqual({ style_revision: 'style-v2', contact_icons: false, accent_color: 'navy' })
    expect(original.style_options).toEqual({ style_revision: 'style-v2', font_family: null, contact_icons: false })
    expect(selectedResumeStyle(original, 'font_family')).toBeNull()
    expect(selectedResumeStyle(original, 'contact_icons')).toBe(false)
  })

  it('clears style_options back to an empty object when the last override is removed', () => {
    const singleOverride: ResumePresentation = {
      ...defaults,
      style_options: { style_revision: 'style-v2', accent_color: 'navy' },
    }
    expect(updateResumeStyle(singleOverride, 'accent_color', null)).toEqual({
      template_id: 'compact',
      style_options: {},
    })
  })

  it('normalizes and converts numeric and preset font sizes and margins cleanly', () => {
    expect(fontSizeToPt('small')).toBe(10)
    expect(fontSizeToPt('medium')).toBe(11)
    expect(fontSizeToPt('large')).toBe(12)
    expect(fontSizeToPt(9.5)).toBe(9.5)
    expect(fontSizeToPt(null, 'compact')).toBe(10)
    expect(fontSizeToPt(null, 'professional')).toBe(11)
    expect(normalizeFontSizeOverride(10)).toBe('small')
    expect(normalizeFontSizeOverride(11)).toBe('medium')
    expect(normalizeFontSizeOverride(12)).toBe('large')
    expect(normalizeFontSizeOverride(10.4)).toBe(10.5)
    expect(normalizeFontSizeOverride(7)).toBe(8.5)
    expect(normalizeFontSizeOverride(15)).toBe(13)

    expect(marginToInches('narrow')).toBe(0.48)
    expect(marginToInches('standard')).toBe(0.65)
    expect(marginToInches(0.55)).toBe(0.55)
    expect(marginToInches(null, 'compact')).toBe(0.48)
    expect(marginToInches(null, 'professional')).toBe(0.65)
    expect(normalizeMarginOverride(0.65)).toBe('standard')
    expect(normalizeMarginOverride(0.54)).toBe(0.55)
    expect(normalizeMarginOverride(0.2)).toBe(0.4)
    expect(normalizeMarginOverride(1.2)).toBe(0.85)
    expect(stepMarginInches(0.48, 0.05)).toBe(0.5)
    expect(stepMarginInches(0.48, -0.05)).toBe(0.45)
  })
})
