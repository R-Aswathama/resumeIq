import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { ResumePresentation, ResumeTemplateId } from '../../types'
import ResumeDesignPanel from './ResumeDesignPanel'
import { DEFAULT_RESUME_STYLE_OPTIONS } from './resumeStyleState'

const defaultPresentation: ResumePresentation = {
  template_id: 'professional',
  style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS },
}

function Harness({
  initial = defaultPresentation,
  onChange = () => {},
  onSelect = () => {},
  pageCount = null,
}: {
  initial?: ResumePresentation
  onChange?: (presentation: ResumePresentation) => void
  onSelect?: (id: ResumeTemplateId) => void
  pageCount?: number | null
}) {
  const [presentation, setPresentation] = useState(initial)
  return (
    <ResumeDesignPanel
      presentation={presentation}
      stylePanelEnabled
      pageCount={pageCount}
      onChange={(next) => { onChange(next); setPresentation(next) }}
      onSelectLayout={(id) => {
        onSelect(id)
        setPresentation((current) => ({ ...current, template_id: id }))
      }}
    />
  )
}

function expandDesign() {
  fireEvent.click(screen.getByRole('button', { name: 'Change design settings' }))
}

describe('Resume design workflow clarity', () => {
  it('starts collapsed with a stable disclosure target and an accessible design summary', () => {
    render(<Harness />)
    const toggle = screen.getByRole('button', { name: 'Change design settings' })
    const target = toggle.getAttribute('aria-controls')
    if (!target) throw new Error('The design toggle must identify its settings panel.')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveAccessibleDescription('Classic \u00b7 Default styling')
    expect(document.getElementById(target)).toBeEmptyDOMElement()
    expect(screen.queryByRole('group', { name: 'Layout preset' })).not.toBeInTheDocument()
  })

  it('surfaces compact flat inspector rows upfront without card blocks or nested accordions', () => {
    render(<Harness />)
    expandDesign()
    expect(screen.getByLabelText('Font family')).toBeVisible()
    expect(screen.getByLabelText('Text size in pt')).toBeVisible()
    expect(screen.getByRole('button', { name: 'Navy accent' })).toBeVisible()
    expect(screen.getByRole('slider', { name: 'Spacing density' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Narrow margins' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Centered header' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Left-aligned header' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Section dividers' })).toBeVisible()
    expect(screen.getByRole('button', { name: 'Contact icons' })).toBeVisible()
  })

  it('uses clearer preset names while preserving the three existing template IDs and optional samples drawer', () => {
    const select = vi.fn()
    render(<Harness onSelect={select} />)
    expandDesign()
    const presets = screen.getByRole('group', { name: 'Layout preset' })
    expect(within(presets).getAllByRole('button')).toHaveLength(3)
    fireEvent.click(within(presets).getByRole('button', { name: 'Condensed layout preset' }))
    expect(select).toHaveBeenLastCalledWith('compact')
    expect(screen.getByText('Condensed \u00b7 Default styling')).toBeInTheDocument()
    fireEvent.click(within(presets).getByRole('button', { name: 'Open layout preset' }))
    expect(select).toHaveBeenLastCalledWith('student')
    expect(screen.getByText('Open \u00b7 Default styling')).toBeInTheDocument()
    fireEvent.click(within(presets).getByRole('button', { name: 'Classic layout preset' }))
    expect(select).toHaveBeenLastCalledWith('professional')
    expect(screen.queryByRole('button', { name: /Bold layout/ })).not.toBeInTheDocument()

    // Expanding Samples shows template preview images and sample PDF links
    fireEvent.click(screen.getByRole('button', { name: 'Samples' }))
    expect(screen.getAllByRole('img')).toHaveLength(3)
    expect(screen.getByRole('link', { name: 'View Classic sample PDF in a new tab' })).toBeVisible()
  })

  it('closes without saving or reverting changes and restores focus to the toggle', () => {
    const change = vi.fn()
    const select = vi.fn()
    render(<Harness onChange={change} onSelect={select} />)
    expandDesign()
    expect(screen.getByText('Changes update the preview. Save to account to keep them.')).toBeVisible()
    expect(screen.queryByRole('button', { name: 'Done' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Navy accent' }))
    expect(change).toHaveBeenCalledOnce()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    const toggle = screen.getByRole('button', { name: 'Change design settings' })
    expect(toggle).toHaveFocus()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(change).toHaveBeenCalledOnce()
    expect(select).not.toHaveBeenCalled()
    expandDesign()
    expect(screen.getByRole('button', { name: 'Navy accent' })).toHaveAttribute('aria-pressed', 'true')
    expect(change).toHaveBeenCalledOnce()
  })

  it('shows active custom styling states cleanly and allows resetting individual rows via modified dot', () => {
    render(<Harness initial={{ ...defaultPresentation, style_options: { style_revision: 'style-v2', margin: 'narrow', contact_icons: false } }} />)
    expandDesign()
    expect(screen.getByRole('button', { name: 'Narrow margins' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Contact icons' })).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(screen.getByRole('button', { name: 'Reset spacing and margins to layout default' }))
    expect(screen.queryByRole('button', { name: 'Reset spacing and margins to layout default' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Contact icons' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('does not expose style controls when the style rollout is disabled', () => {
    render(<ResumeDesignPanel presentation={defaultPresentation} stylePanelEnabled={false} onChange={vi.fn()} onSelectLayout={vi.fn()} />)
    expandDesign()
    expect(screen.getByRole('group', { name: 'Layout preset' })).toBeVisible()
    expect(screen.queryByLabelText('Font family')).not.toBeInTheDocument()
    expect(screen.queryByRole('slider', { name: 'Spacing density' })).not.toBeInTheDocument()
  })

  it('assigns independent disclosure targets when multiple panels are rendered', () => {
    render(<><Harness /><Harness /></>)
    const toggles = screen.getAllByRole('button', { name: 'Change design settings' })
    expect(toggles[0].getAttribute('aria-controls')).not.toBe(toggles[1].getAttribute('aria-controls'))
    fireEvent.click(toggles[0])
    expect(toggles[0]).toHaveAttribute('aria-expanded', 'true')
    expect(toggles[1]).toHaveAttribute('aria-expanded', 'false')
  })

  it('exposes the design-only undo action without changing save or close behavior', () => {
    const undo = vi.fn()
    const props = {
      presentation: defaultPresentation, stylePanelEnabled: true,
      onChange: vi.fn(), onSelectLayout: vi.fn(), onUndo: undo,
    }
    const view = render(<ResumeDesignPanel {...props} canUndo={false} />)
    expandDesign()
    const action = screen.getByRole('button', { name: 'Undo design change' })
    expect(action).toBeDisabled()
    view.rerender(<ResumeDesignPanel {...props} canUndo />)
    fireEvent.click(action)
    expect(undo).toHaveBeenCalledOnce()
    expect(props.onChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Close' })).toBeVisible()
  })

  it('offers one-click Fit to 1 page when the resume spans multiple pages', () => {
    const change = vi.fn()
    render(<Harness pageCount={2} onChange={change} />)
    expandDesign()
    expect(screen.getByText('Your resume spans 2 pages.')).toBeVisible()
    fireEvent.click(screen.getByRole('button', { name: 'Fit to 1 page' }))
    expect(change).toHaveBeenCalledWith({
      template_id: 'compact',
      style_options: {
        style_revision: 'style-v2',
        density: 'compact',
        margin: 'narrow',
      },
    })
  })

  it('applies curated one-click Quick recipes and marks the active recipe', () => {
    const change = vi.fn()
    render(<Harness onChange={change} />)
    expandDesign()
    const techBtn = screen.getByRole('button', { name: 'Tech Clean recipe' })
    fireEvent.click(techBtn)
    expect(change).toHaveBeenCalledWith({
      template_id: 'student',
      style_options: {
        style_revision: 'style-v2',
        font_family: 'source-sans',
        header_alignment: 'left',
        accent_color: 'navy',
        heading_style: 'clean',
      },
    })
    expect(techBtn).toHaveAttribute('aria-pressed', 'true')
  })
})
