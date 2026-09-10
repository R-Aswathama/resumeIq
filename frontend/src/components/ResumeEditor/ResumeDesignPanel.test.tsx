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
}: {
  initial?: ResumePresentation
  onChange?: (presentation: ResumePresentation) => void
  onSelect?: (id: ResumeTemplateId) => void
}) {
  const [presentation, setPresentation] = useState(initial)
  return (
    <ResumeDesignPanel
      presentation={presentation}
      stylePanelEnabled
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

  it('keeps appearance visible and advanced settings collapsed until requested', () => {
    render(<Harness />)
    expandDesign()
    const appearance = screen.getByRole('group', { name: 'Appearance' })
    expect(within(appearance).getByLabelText('Font family')).toBeVisible()
    expect(within(appearance).getByRole('button', { name: 'Navy accent' })).toBeVisible()
    expect(within(appearance).queryByLabelText('Spacing')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Spacing')).not.toBeVisible()
    expect(screen.getByLabelText('Section dividers')).not.toBeVisible()

    fireEvent.click(screen.getByText('Advanced layout settings'))
    expect(screen.getByLabelText('Spacing')).toBeVisible()
    expect(screen.getByLabelText('Section dividers')).toBeVisible()
    expect(screen.getByLabelText('Section dividers')).toHaveAccessibleDescription('Lines below section headings, not their font or boldness.')
    expect(screen.getByRole('option', { name: 'With divider' })).toHaveValue('ruled')
    expect(screen.getByRole('option', { name: 'Without divider' })).toHaveValue('clean')
  })

  it('uses clearer preset names while preserving the three existing template IDs', () => {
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

  it('signals active advanced overrides even while those controls are collapsed', () => {
    render(<Harness initial={{ ...defaultPresentation, style_options: { style_revision: 'style-v2', margin: 'narrow', contact_icons: false } }} />)
    expandDesign()
    expect(screen.getByText('2 custom settings active')).toBeVisible()
    expect(screen.getByLabelText('Margins')).not.toBeVisible()
    fireEvent.click(screen.getByText('Advanced layout settings'))
    expect(screen.getByLabelText('Margins')).toHaveValue('narrow')
    expect(screen.getByLabelText('Contact icons')).toHaveValue('hide')
    fireEvent.change(screen.getByLabelText('Margins'), { target: { value: 'default' } })
    expect(screen.getByText('1 custom setting active')).toBeVisible()
  })

  it('does not expose style controls when the style rollout is disabled', () => {
    render(<ResumeDesignPanel presentation={defaultPresentation} stylePanelEnabled={false} onChange={vi.fn()} onSelectLayout={vi.fn()} />)
    expandDesign()
    expect(screen.getByRole('group', { name: 'Layout preset' })).toBeVisible()
    expect(screen.queryByRole('group', { name: 'Appearance' })).not.toBeInTheDocument()
    expect(screen.queryByText('Advanced layout settings')).not.toBeInTheDocument()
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
})
