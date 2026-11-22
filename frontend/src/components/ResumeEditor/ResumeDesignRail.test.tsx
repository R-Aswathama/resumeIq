import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ResumePresentation } from '../../types'
import ResumeDesignRail from './ResumeDesignRail'
import { DEFAULT_RESUME_STYLE_OPTIONS } from './resumeStyleState'

const initialPresentation: ResumePresentation = {
  template_id: 'professional',
  style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS },
}

function RailHarness({
  initial = initialPresentation,
  pageCount = 1,
  stylePanelEnabled = true,
  onUndo,
  canUndo = false,
}: {
  initial?: ResumePresentation
  pageCount?: number | null
  stylePanelEnabled?: boolean
  onUndo?: () => void
  canUndo?: boolean
}) {
  const [presentation, setPresentation] = useState(initial)
  return (
    <div>
      <button type="button">Outside target</button>
      <ResumeDesignRail
        presentation={presentation}
        stylePanelEnabled={stylePanelEnabled}
        pageCount={pageCount}
        canUndo={canUndo}
        onUndo={onUndo}
        onSelectLayout={(template_id) =>
          setPresentation((current) => ({ ...current, template_id }))
        }
        onChange={setPresentation}
      />
      <output aria-label="Rail presentation">{JSON.stringify(presentation)}</output>
    </div>
  )
}

function readPresentation(): ResumePresentation {
  return JSON.parse(screen.getByLabelText('Rail presentation').textContent ?? '{}')
}

afterEach(() => {
  vi.useRealTimers()
})

describe('ResumeDesignRail', () => {
  it('opens flyouts on click and applies Layout, Type (custom pt), Color, Space, and Details live', () => {
    render(<RailHarness />)

    // Layout flyout
    const layoutTrigger = screen.getByRole('button', { name: 'Layout and recipes' })
    expect(layoutTrigger).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(layoutTrigger)
    expect(layoutTrigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByTestId('design-rail-flyout-layout')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Condensed template' }))
    expect(readPresentation().template_id).toBe('compact')

    // Type flyout with custom 9.5pt text size + font
    fireEvent.click(screen.getByRole('button', { name: 'Typography and text size' }))
    expect(screen.getByTestId('design-rail-flyout-type')).toBeVisible()
    fireEvent.change(screen.getByLabelText('Rail font family'), { target: { value: 'source-sans' } })
    fireEvent.change(screen.getByLabelText('Rail text size in pt'), { target: { value: '9.5' } })
    expect(readPresentation().style_options).toEqual({
      style_revision: 'style-v2',
      font_family: 'source-sans',
      font_size: 9.5,
    })
    // Rail badge shows live 9.5pt readout
    expect(screen.getByRole('button', { name: 'Typography and text size' })).toHaveTextContent('9.5pt')

    // Color flyout
    fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail Navy accent' }))
    expect(readPresentation().style_options.accent_color).toBe('navy')

    // Space flyout (spacing slider + numeric margin stepper)
    fireEvent.click(screen.getByRole('button', { name: 'Spacing and margins' }))
    fireEvent.change(screen.getByRole('slider', { name: 'Rail spacing density' }), { target: { value: '2' } })
    const marginInput = screen.getByLabelText('Rail margin in inches')
    fireEvent.change(marginInput, { target: { value: '0.55' } })
    expect(readPresentation().style_options.density).toBe('spacious')
    expect(readPresentation().style_options.margin).toBe(0.55)
    fireEvent.click(screen.getByRole('button', { name: 'Decrease rail margin' }))
    expect(readPresentation().style_options.margin).toBe(0.5)

    // Details flyout
    fireEvent.click(screen.getByRole('button', { name: 'Header and line details' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail left header' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail section dividers' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rail contact icons' }))
    expect(readPresentation().style_options).toMatchObject({
      header_alignment: 'left',
      heading_style: 'clean',
      contact_icons: false,
    })

    // Clicking the active pinned tab toggles it closed
    fireEvent.click(screen.getByRole('button', { name: 'Header and line details' }))
    expect(screen.queryByTestId('design-rail-flyout-details')).not.toBeInTheDocument()
  })

  it('supports gentle hover preview and auto-pins when interacting inside the flyout', () => {
    vi.useFakeTimers()
    render(<RailHarness />)

    const colorBtn = screen.getByRole('button', { name: 'Accent color' })
    const typeBtn = screen.getByRole('button', { name: 'Typography and text size' })

    // Hover opens gently after delay
    fireEvent.mouseEnter(colorBtn)
    expect(screen.queryByTestId('design-rail-flyout-color')).not.toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(150)
    })
    expect(screen.getByTestId('design-rail-flyout-color')).toBeVisible()

    // Sliding to another rail icon switches immediately without waiting
    fireEvent.mouseEnter(typeBtn)
    expect(screen.getByTestId('design-rail-flyout-type')).toBeVisible()

    // Interacting with an input inside the hovered flyout auto-pins it so mouseLeave will not close it
    fireEvent.focus(screen.getByLabelText('Rail text size in pt'))
    fireEvent.mouseLeave(screen.getByTestId('design-icon-rail'))
    act(() => {
      vi.advanceTimersByTime(300)
    })
    expect(screen.getByTestId('design-rail-flyout-type')).toBeVisible()

    // Escape closes the flyout and returns focus to its trigger
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('design-rail-flyout-type')).not.toBeInTheDocument()
    expect(typeBtn).toHaveFocus()
  })

  it('closes unpinned hover preview after leave grace period and closes pinned flyout on outside click', () => {
    vi.useFakeTimers()
    render(<RailHarness />)

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Accent color' }))
    act(() => {
      vi.advanceTimersByTime(150)
    })
    expect(screen.getByTestId('design-rail-flyout-color')).toBeVisible()

    fireEvent.mouseLeave(screen.getByTestId('design-icon-rail'))
    act(() => {
      vi.advanceTimersByTime(250)
    })
    expect(screen.queryByTestId('design-rail-flyout-color')).not.toBeInTheDocument()

    // Pinned click closes on outside pointerdown
    fireEvent.click(screen.getByRole('button', { name: 'Accent color' }))
    expect(screen.getByTestId('design-rail-flyout-color')).toBeVisible()
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside target' }))
    expect(screen.queryByTestId('design-rail-flyout-color')).not.toBeInTheDocument()
  })

  it('supports vertical toolbar arrow-key roving focus including aria-disabled Undo and Reset buttons', () => {
    const onUndo = vi.fn()
    render(<RailHarness onUndo={onUndo} canUndo={false} />)

    const toolbar = screen.getByRole('toolbar', { name: 'Quick design rail' })
    expect(toolbar).toHaveAttribute('aria-orientation', 'vertical')

    const layoutBtn = screen.getByRole('button', { name: 'Layout and recipes' })
    const typeBtn = screen.getByRole('button', { name: 'Typography and text size' })
    const undoBtn = screen.getByRole('button', { name: 'Undo design change from rail' })
    const resetBtn = screen.getByRole('button', { name: 'Reset all style overrides' })

    expect(undoBtn).toHaveAttribute('aria-disabled', 'true')
    expect(resetBtn).toHaveAttribute('aria-disabled', 'true')

    layoutBtn.focus()
    fireEvent.keyDown(layoutBtn, { key: 'ArrowDown' })
    expect(typeBtn).toHaveFocus()

    fireEvent.keyDown(typeBtn, { key: 'End' })
    expect(resetBtn).toHaveFocus()

    fireEvent.keyDown(resetBtn, { key: 'ArrowUp' })
    expect(undoBtn).toHaveFocus()

    // Clicking aria-disabled Undo ignores the click
    fireEvent.click(undoBtn)
    expect(onUndo).not.toHaveBeenCalled()

    fireEvent.keyDown(undoBtn, { key: 'Home' })
    expect(layoutBtn).toHaveFocus()
  })

  it('offers Fit to 1 page inside Space when multi-page and supports Reset from the rail', () => {
    render(<RailHarness pageCount={2} />)

    fireEvent.click(screen.getByRole('button', { name: 'Spacing and margins' }))
    fireEvent.click(screen.getByRole('button', { name: 'Fit to 1 page' }))
    expect(readPresentation()).toEqual({
      template_id: 'compact',
      style_options: {
        style_revision: 'style-v2',
        density: 'compact',
        font_size: 9.5,
        margin: 0.4,
      },
    })

    const resetBtn = screen.getByRole('button', { name: 'Reset all style overrides' })
    expect(resetBtn).toHaveAttribute('aria-disabled', 'false')
    fireEvent.click(resetBtn)
    expect(readPresentation().style_options).toEqual({})
  })

  it('transitions from Fit to 1 page to AI trim bullets inside Space when minimum layout still spans 2 pages', () => {
    const onAiTrimOnePage = vi.fn()
    function AdaptiveRailHarness() {
      const [presentation, setPresentation] = useState<ResumePresentation>({
        template_id: 'professional',
        style_options: {},
      })
      return (
        <ResumeDesignRail
          presentation={presentation}
          stylePanelEnabled
          onSelectLayout={(template_id) => setPresentation((curr) => ({ ...curr, template_id }))}
          onChange={setPresentation}
          pageCount={2}
          onAiTrimOnePage={onAiTrimOnePage}
        />
      )
    }

    render(<AdaptiveRailHarness />)

    fireEvent.click(screen.getByRole('button', { name: 'Spacing and margins' }))
    expect(screen.queryByRole('button', { name: 'AI trim bullets' })).not.toBeInTheDocument()

    // Click 1: apply minimum layout
    fireEvent.click(screen.getByRole('button', { name: 'Fit to 1 page' }))
    expect(onAiTrimOnePage).not.toHaveBeenCalled()

    // Click 2: still 2 pages -> button transforms into AI trim bullets
    const trimBtn = screen.getByRole('button', { name: 'AI trim bullets' })
    expect(trimBtn).toBeEnabled()
    fireEvent.click(trimBtn)
    expect(onAiTrimOnePage).toHaveBeenCalledOnce()
  })
})
