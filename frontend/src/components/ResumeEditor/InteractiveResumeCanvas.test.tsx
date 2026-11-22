import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AnalysisResult, ResumePresentation, StructuredResume } from '../../types'
import { buildCanvasAiHighlights } from './canvasAiHighlights'
import type { InteractiveCanvasActions } from './CanvasFloatingToolbar'
import InteractiveResumeCanvas from './InteractiveResumeCanvas'

function sampleDocument(overrides: Partial<StructuredResume> = {}): StructuredResume {
  return {
    schema_version: '2',
    contact: {
      full_name: 'Alex Morgan',
      email: 'alex@example.com',
      phone: '555-0100',
      location: 'Austin, TX',
      links: [
        { id: 'link-1', label: 'GitHub', url: 'https://github.com/alexmorgan' },
        { id: 'link-2', label: 'LinkedIn', url: 'https://linkedin.com/in/alexmorgan' },
      ],
    },
    summary: 'Built **fast** and *reliable* systems with ***zero*** downtime.',
    education: [
      {
        id: 'edu-1',
        institution: 'State University',
        credential: 'B.S. Computer Science',
        location: 'Austin, TX',
        start_date: 'Aug 2019',
        end_date: 'May 2023',
        gpa: '3.9/4.0',
        honors: ["Dean's List"],
        coursework: ['Algorithms', 'Operating Systems'],
        links: [],
        details: [{ id: 'edu-d-1', text: 'Teaching Assistant for Systems' }],
      },
    ],
    experience: [
      {
        id: 'exp-1',
        organization: 'Acme Corp',
        title: 'Software Engineer',
        title_bold: true,
        location: 'Remote',
        start_date: 'Jun 2023',
        end_date: 'Present',
        bullets: [{ id: 'exp-b-1', text: 'Reduced latency by **42%** across API services.' }],
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'ResumeIQ',
        subtitle: 'Interactive resume builder',
        location: null,
        start_date: '2025',
        end_date: 'Present',
        summary: 'Live canvas preview.',
        links: [{ id: 'proj-link-1', label: 'Live', url: 'https://tryresumeiq.com' }],
        technologies: ['React', 'TypeScript', 'FastAPI'],
        bullets: [{ id: 'proj-b-1', text: 'Shipped instant preview toggle.' }],
      },
    ],
    achievements: [
      { id: 'ach-1', text: 'First Place Hackathon Winner', url: 'https://example.com/award' },
    ],
    skills: [
      { id: 'skill-1', label: 'Languages', skills: ['TypeScript', 'Python', 'SQL'] },
    ],
    custom_sections: [
      {
        id: 'custom-certs',
        entries: [
          {
            id: 'cert-1',
            heading: 'AWS Solutions Architect',
            subheading: 'Associate',
            location: null,
            start_date: '2025',
            end_date: null,
            description: 'Validated cloud architecture skills.',
            links: [],
            bullets: [],
          },
        ],
      },
    ],
    section_layout: [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
      { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
      { section_id: 'custom-certs', section_type: 'custom', title: 'Certifications', visible: true },
      { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
      { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: false },
      { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
    ],
    section_order: ['summary', 'experience', 'projects', 'education', 'achievements', 'skills'],
    ...overrides,
  }
}

describe('InteractiveResumeCanvas', () => {
  it('renders header, visible v2 sections in order, custom sections, and inline markdown safely', () => {
    render(<InteractiveResumeCanvas document={sampleDocument()} />)

    const canvas = screen.getByTestId('interactive-resume-canvas')
    const header = canvas.querySelector('[data-canvas-block="header"]') as HTMLElement
    expect(header.querySelector('[data-canvas-name="true"]')).toHaveTextContent('Alex Morgan')
    expect(within(header).getByText('alex@example.com')).toBeInTheDocument()
    expect(within(header).getByText('555-0100')).toBeInTheDocument()
    expect(within(header).getByText('Austin, TX')).toBeInTheDocument()
    expect(within(header).getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/alexmorgan')

    const renderedSectionIds = Array.from(canvas.querySelectorAll('[data-canvas-section]')).map((el) =>
      el.getAttribute('data-canvas-section'),
    )
    expect(renderedSectionIds).toEqual([
      'summary',
      'experience',
      'projects',
      'custom-certs',
      'education',
      'skills',
    ])
    expect(within(canvas).queryByText('First Place Hackathon Winner')).not.toBeInTheDocument()

    expect(within(canvas).getByText('AWS Solutions Architect')).toBeInTheDocument()
    expect(within(canvas).getByText('Tech Stack: React, TypeScript, FastAPI')).toBeInTheDocument()
    expect(within(canvas).getByText('GPA: 3.9/4.0')).toBeInTheDocument()
    expect(within(canvas).getByText('TypeScript, Python, SQL.')).toBeInTheDocument()

    // Inline markdown rendered via React strong/em tags
    expect(within(canvas).getByText('42%').tagName).toBe('STRONG')
    expect(within(canvas).getByText('fast').tagName).toBe('STRONG')
    expect(within(canvas).getByText('reliable').tagName).toBe('EM')
    expect(within(canvas).getByText('zero').tagName).toBe('EM')
    expect(within(canvas).getByText('zero').parentElement?.tagName).toBe('STRONG')
  })

  it('omits section heading when title is empty (untitled executive summary)', () => {
    const doc = sampleDocument({
      section_layout: [
        { section_id: 'summary', section_type: 'summary', title: '', visible: true },
      ],
    })
    render(<InteractiveResumeCanvas document={doc} />)

    const section = document.querySelector('[data-canvas-section="summary"]')
    expect(section).toBeInTheDocument()
    expect(section?.querySelector('[data-canvas-heading="true"]')).toBeNull()
    expect(screen.getByText(/Built/)).toBeInTheDocument()
  })

  it('applies layout preset defaults and style-v2 overrides live', () => {
    const compactDefaults: ResumePresentation = {
      template_id: 'compact',
      style_options: {
        font_family: 'lato',
        density: 'balanced',
        margin: 'standard',
        heading_style: 'ruled',
        accent_color: 'black',
        contact_icons: true,
      },
    }
    const { rerender } = render(
      <InteractiveResumeCanvas document={sampleDocument()} presentation={compactDefaults} />,
    )

    let canvas = screen.getByTestId('interactive-resume-canvas')
    expect(canvas).toHaveAttribute('data-template-id', 'compact')
    expect(canvas).toHaveAttribute('data-font-size', 'small')
    expect(canvas).toHaveAttribute('data-density', 'compact')
    expect(canvas).toHaveAttribute('data-margin', 'narrow')
    expect(canvas).toHaveAttribute('data-header-alignment', 'center')
    expect(canvas).toHaveAttribute('data-contact-icons', 'true')
    expect(canvas.querySelectorAll('[data-canvas-block="header"] [data-canvas-icon="true"]').length).toBeGreaterThan(0)

    const customOverrides: ResumePresentation = {
      template_id: 'student',
      style_options: {
        style_revision: 'style-v2',
        font_family: 'source-sans',
        font_size: 'large',
        density: 'spacious',
        margin: 'standard',
        heading_style: 'clean',
        accent_color: 'forest',
        header_alignment: 'left',
        contact_icons: false,
      },
    }
    rerender(<InteractiveResumeCanvas document={sampleDocument()} presentation={customOverrides} />)

    canvas = screen.getByTestId('interactive-resume-canvas')
    expect(canvas).toHaveAttribute('data-template-id', 'student')
    expect(canvas).toHaveAttribute('data-font-family', 'source-sans')
    expect(canvas).toHaveAttribute('data-font-size', 'large')
    expect(canvas).toHaveAttribute('data-density', 'spacious')
    expect(canvas).toHaveAttribute('data-heading-style', 'clean')
    expect(canvas).toHaveAttribute('data-accent-color', 'forest')
    expect(canvas).toHaveAttribute('data-header-alignment', 'left')
    expect(canvas).toHaveAttribute('data-contact-icons', 'false')
    expect(canvas.querySelector('[data-canvas-block="header"]')).toHaveClass('text-left')
    expect(canvas.querySelectorAll('[data-canvas-block="header"] [data-canvas-icon="true"]')).toHaveLength(0)

    const heading = canvas.querySelector('[data-canvas-heading="true"]') as HTMLElement
    expect(heading.style.borderBottomStyle).toBe('none')
    expect(heading.style.color).toBe('rgb(27, 89, 58)')

    rerender(
      <InteractiveResumeCanvas
        document={sampleDocument()}
        presentation={{
          template_id: 'professional',
          style_options: { style_revision: 'style-v2', font_size: 9.5, margin: 0.55 },
        }}
      />,
    )
    canvas = screen.getByTestId('interactive-resume-canvas')
    expect(canvas).toHaveAttribute('data-font-size', '9.5')
    expect(canvas).toHaveAttribute('data-font-size-pt', '9.5')
    expect(canvas.style.getPropertyValue('--paper-font-scale')).toBe('0.8636')
    expect(canvas).toHaveAttribute('data-margin', '0.55')
    expect(canvas).toHaveAttribute('data-margin-in', '0.55')
    expect(canvas.style.getPropertyValue('--paper-margin-scale')).toBe('0.8462')
  })

  it('shows the End of Page 1 dashed cutoff guide with 1-click Fit to 1 page when multi-page', () => {
    const onAutoFit = vi.fn()
    const { rerender } = render(
      <InteractiveResumeCanvas
        document={sampleDocument()}
        pageCount={1}
        onAutoFitOnePage={onAutoFit}
      />,
    )
    expect(screen.queryByTestId('canvas-page-break-guide')).not.toBeInTheDocument()

    rerender(
      <InteractiveResumeCanvas
        document={sampleDocument()}
        pageCount={2}
        onAutoFitOnePage={onAutoFit}
      />,
    )
    const guide = screen.getByTestId('canvas-page-break-guide')
    expect(guide).toHaveTextContent('End of Page 1')
    fireEvent.click(within(guide).getByRole('button', { name: 'Fit to 1 page' }))
    expect(onAutoFit).toHaveBeenCalledOnce()

    // Once compact fit is active and still 2 pages, the same button becomes AI trim bullets
    const onAiTrim = vi.fn()
    rerender(
      <InteractiveResumeCanvas
        document={sampleDocument()}
        pageCount={2}
        compactFitApplied
        onAutoFitOnePage={onAutoFit}
        onAiTrimOnePage={onAiTrim}
      />,
    )
    const updatedGuide = screen.getByTestId('canvas-page-break-guide')
    expect(within(updatedGuide).queryByRole('button', { name: 'Fit to 1 page' })).not.toBeInTheDocument()
    fireEvent.click(within(updatedGuide).getByRole('button', { name: 'AI trim bullets' }))
    expect(onAiTrim).toHaveBeenCalledOnce()

    // Strictly (pageCount - 1) divider lines: 2 pages -> 1 line, 3 pages -> 2 lines
    expect(screen.queryByTestId('canvas-page-break-guide-2')).not.toBeInTheDocument()
    rerender(
      <InteractiveResumeCanvas
        document={sampleDocument()}
        pageCount={3}
        onAutoFitOnePage={onAutoFit}
      />,
    )
    expect(screen.getByTestId('canvas-page-break-guide')).toHaveTextContent('End of Page 1')
    expect(screen.getByTestId('canvas-page-break-guide-2')).toHaveTextContent('End of Page 2')
    expect(screen.queryByTestId('canvas-page-break-guide-3')).not.toBeInTheDocument()
  })

  it('blocks unsafe javascript URLs and derives section order when section_layout is omitted', () => {
    const docWithoutLayout = sampleDocument({
      schema_version: '2',
      section_layout: undefined,
      contact: {
        full_name: 'Jordan Lee',
        links: [{ id: 'unsafe-1', label: 'Unsafe', url: 'javascript:alert(1)' }],
      },
      section_order: ['skills', 'experience'],
    })
    render(<InteractiveResumeCanvas document={docWithoutLayout} />)

    const canvas = screen.getByTestId('interactive-resume-canvas')
    expect(within(canvas).queryByRole('link', { name: 'Unsafe' })).not.toBeInTheDocument()
    expect(within(canvas).getByText('Unsafe')).toBeInTheDocument()

    const renderedSectionIds = Array.from(canvas.querySelectorAll('[data-canvas-section]')).map((el) =>
      el.getAttribute('data-canvas-section'),
    )
    expect(renderedSectionIds.slice(0, 2)).toEqual(['skills', 'experience'])
  })

  it('shows a helpful placeholder when the resume draft is completely empty', () => {
    const emptyDoc: StructuredResume = {
      schema_version: '2',
      contact: { full_name: '', links: [] },
      summary: null,
      education: [],
      experience: [],
      projects: [],
      achievements: [],
      skills: [],
      custom_sections: [],
      section_layout: [],
      section_order: ['summary', 'experience'],
    }
    render(<InteractiveResumeCanvas document={emptyDoc} />)
    expect(screen.getByText(/Enter your full name or add resume details/i)).toBeInTheDocument()
  })

  it('pins header and section toolbars on click, supports keyboard navigation, and dispatches direct actions', () => {
    const actions: InteractiveCanvasActions = {
      onEditBlock: vi.fn(),
      onSelectSection: vi.fn(),
      onMoveSection: vi.fn(),
      onToggleSectionVisible: vi.fn(),
      onToggleSectionTitle: vi.fn(),
      onUpdateStyle: vi.fn(),
      canEditExtendedStyle: true,
    }
    render(<InteractiveResumeCanvas document={sampleDocument()} actions={actions} />)

    const canvas = screen.getByTestId('interactive-resume-canvas')
    const header = canvas.querySelector('[data-canvas-block="header"]') as HTMLElement
    expect(header).toHaveAttribute('data-pinned', 'false')

    // Click header to pin and sync right editor tab to 'contact'
    fireEvent.click(header)
    expect(header).toHaveAttribute('data-pinned', 'true')
    expect(actions.onSelectSection).toHaveBeenCalledWith('contact')

    // Click Experience section to pin and sync right editor tab to 'experience'
    const expSection = canvas.querySelector('[data-canvas-section="experience"]') as HTMLElement
    fireEvent.click(expSection)
    expect(actions.onSelectSection).toHaveBeenCalledWith('experience')
    fireEvent.click(header)

    const headerToolbar = screen.getByRole('toolbar', { name: 'Header quick actions' })
    fireEvent.click(within(headerToolbar).getByRole('button', { name: 'Align header left' }))
    expect(actions.onUpdateStyle).toHaveBeenCalledWith('header_alignment', 'left')
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent('Header aligned left')

    fireEvent.click(within(headerToolbar).getByRole('button', { name: 'Toggle contact icons' }))
    expect(actions.onUpdateStyle).toHaveBeenCalledWith('contact_icons', false)

    fireEvent.click(within(headerToolbar).getByRole('button', { name: 'Set accent color to Navy' }))
    expect(actions.onUpdateStyle).toHaveBeenCalledWith('accent_color', 'navy')

    fireEvent.click(within(headerToolbar).getByRole('button', { name: 'Edit contact details' }))
    expect(actions.onEditBlock).toHaveBeenCalledWith('contact')

    // Escape unpins the header
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(header).toHaveAttribute('data-pinned', 'false')

    // Section toolbar: Summary is first (Move up disabled via aria-disabled), Experience can move both ways
    const summaryToolbar = screen.getByRole('toolbar', { name: 'Summary section actions' })
    const summaryMoveUp = within(summaryToolbar).getByRole('button', { name: 'Move Summary up' })
    expect(summaryMoveUp).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(summaryMoveUp)
    expect(actions.onMoveSection).not.toHaveBeenCalled()

    // Roving keyboard navigation across toolbar buttons
    summaryMoveUp.focus()
    fireEvent.keyDown(summaryToolbar, { key: 'ArrowRight' })
    const summaryMoveDown = within(summaryToolbar).getByRole('button', { name: 'Move Summary down' })
    expect(document.activeElement).toBe(summaryMoveDown)
    fireEvent.keyDown(summaryToolbar, { key: 'End' })
    expect(document.activeElement).toBe(within(summaryToolbar).getByRole('button', { name: 'Edit Summary' }))
    fireEvent.keyDown(summaryToolbar, { key: 'Home' })
    expect(document.activeElement).toBe(summaryMoveUp)

    fireEvent.click(summaryMoveDown)
    expect(actions.onMoveSection).toHaveBeenCalledWith('summary', 1, 'experience')

    fireEvent.click(within(summaryToolbar).getByRole('button', { name: 'Toggle Summary heading' }))
    expect(actions.onToggleSectionTitle).toHaveBeenCalledWith('summary')

    const expToolbar = screen.getByRole('toolbar', { name: 'Experience section actions' })
    fireEvent.click(within(expToolbar).getByRole('button', { name: 'Toggle section dividers' }))
    expect(actions.onUpdateStyle).toHaveBeenCalledWith('heading_style', 'clean')

    fireEvent.click(within(expToolbar).getByRole('button', { name: 'Hide Experience section' }))
    expect(actions.onToggleSectionVisible).toHaveBeenCalledWith('experience', false)
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent('Hidden Experience section')

    // Hidden sections recovery bar restores Achievements (which starts hidden in sampleDocument)
    const hiddenTray = screen.getByRole('region', { name: 'Hidden resume sections' })
    fireEvent.click(within(hiddenTray).getByRole('button', { name: 'Show Achievements section' }))
    expect(actions.onToggleSectionVisible).toHaveBeenCalledWith('achievements', true)
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent('Restored Achievements section')
  })

  it('supports click-to-edit entries, bullets, header, summary, and custom entries directly from the canvas', () => {
    const actions: InteractiveCanvasActions = {
      onEditBlock: vi.fn(),
      onMoveSection: vi.fn(),
    }
    render(<InteractiveResumeCanvas document={sampleDocument()} actions={actions} />)

    const canvas = screen.getByTestId('interactive-resume-canvas')

    // Click inline Edit pill on Experience entry
    fireEvent.click(within(canvas).getByRole('button', { name: 'Edit Acme Corp entry' }))
    expect(actions.onEditBlock).toHaveBeenLastCalledWith('experience', { entryId: 'exp-1' })

    // Double-click specific Experience bullet
    const expBullet = canvas.querySelector('[data-canvas-bullet="exp-b-1"]') as HTMLElement
    fireEvent.doubleClick(expBullet)
    expect(actions.onEditBlock).toHaveBeenLastCalledWith('experience', { entryId: 'exp-1', bulletId: 'exp-b-1' })

    // Double-click Summary paragraph
    const summaryBody = canvas.querySelector('[data-canvas-entry="summary-body"]') as HTMLElement
    fireEvent.doubleClick(summaryBody)
    expect(actions.onEditBlock).toHaveBeenLastCalledWith('summary', { entryId: 'summary-body', field: 'summary' })

    // Double-click Header
    const header = canvas.querySelector('[data-canvas-block="header"]') as HTMLElement
    fireEvent.doubleClick(header)
    expect(actions.onEditBlock).toHaveBeenLastCalledWith('contact', { field: 'contact' })

    // Double-click Custom section entry
    const customEntry = canvas.querySelector('[data-canvas-entry="cert-1"]') as HTMLElement
    fireEvent.doubleClick(customEntry)
    expect(actions.onEditBlock).toHaveBeenLastCalledWith('custom-certs', { entryId: 'cert-1' })
  })

  it('renames section headings inline on the canvas with IME-safe Enter handling and Escape cancel', () => {
    const actions: InteractiveCanvasActions = {
      onEditBlock: vi.fn(),
      onMoveSection: vi.fn(),
      onRenameSection: vi.fn(),
    }
    render(<InteractiveResumeCanvas document={sampleDocument()} actions={actions} />)

    const canvas = screen.getByTestId('interactive-resume-canvas')
    const expSection = canvas.querySelector('[data-canvas-section="experience"]') as HTMLElement
    const heading = expSection.querySelector('[data-canvas-heading="true"]') as HTMLElement

    // Double-click heading to open inline rename form
    fireEvent.doubleClick(heading)
    const input = screen.getByLabelText('Rename Experience heading')
    expect(input).toHaveValue('Experience')

    fireEvent.change(input, { target: { value: 'Work History' } })

    // IME composition Enter (isComposing or Safari keyCode 229) must NOT commit prematurely
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229 })
    expect(actions.onRenameSection).not.toHaveBeenCalled()

    // Regular Enter commits the rename
    fireEvent.keyDown(input, { key: 'Enter' })
    expect(actions.onRenameSection).toHaveBeenCalledWith('experience', 'Work History')
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent('Renamed section to Work History')

    // Rename button + Escape cancels without calling onRenameSection again
    fireEvent.click(within(canvas).getByRole('button', { name: 'Rename Education heading' }))
    const eduInput = screen.getByLabelText('Rename Education heading')
    fireEvent.change(eduInput, { target: { value: 'Academic Background' } })
    fireEvent.keyDown(eduInput, { key: 'Escape' })
    expect(actions.onRenameSection).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent('Cancelled renaming Education')
  })

  it('reorders sections via pointer drag-and-drop with layout midpoints, drop marker, no-op guard, and Escape cancel', () => {
    const actions: InteractiveCanvasActions = {
      onEditBlock: vi.fn(),
      onMoveSection: vi.fn(),
      onReorderSection: vi.fn(),
    }
    render(<InteractiveResumeCanvas document={sampleDocument()} actions={actions} />)

    const canvas = screen.getByTestId('interactive-resume-canvas')
    const list = canvas.querySelector('.canvas-sections-list') as HTMLElement
    const sectionNodes = Array.from(list.querySelectorAll<HTMLElement>(':scope > [data-canvas-section]'))
    expect(sectionNodes.map((n) => n.getAttribute('data-canvas-section'))).toEqual([
      'summary',
      'experience',
      'projects',
      'custom-certs',
      'education',
      'skills',
    ])

    // Mock deterministic vertical layout boxes (height 80, gap 20)
    vi.spyOn(list, 'getBoundingClientRect').mockReturnValue({
      top: 0,
      left: 0,
      right: 600,
      bottom: 600,
      width: 600,
      height: 600,
      x: 0,
      y: 0,
      toJSON: () => {},
    })
    sectionNodes.forEach((node, idx) => {
      const top = idx * 100
      vi.spyOn(node, 'getBoundingClientRect').mockReturnValue({
        top,
        left: 0,
        right: 600,
        bottom: top + 80,
        width: 600,
        height: 80,
        x: 0,
        y: top,
        toJSON: () => {},
      })
    })

    const summaryHandle = within(canvas).getByRole('button', { name: 'Drag to reorder Summary' })

    // Start dragging Summary (index 0)
    fireEvent.pointerDown(summaryHandle, { pointerId: 1, button: 0, isPrimary: true, clientY: 40 })
    expect(sectionNodes[0]).toHaveAttribute('data-dragging', 'true')
    expect(document.documentElement).toHaveClass('canvas-dragging-sections')

    // Ignore events from a second pointer
    fireEvent.pointerMove(document, { pointerId: 2, clientY: 500 })
    expect(list).not.toHaveAttribute('data-drop')

    // Move below Education midpoint (240) into gap before Projects (300)
    fireEvent.pointerMove(document, { pointerId: 1, clientY: 260 })
    expect(list).toHaveAttribute('data-drop', 'true')
    expect(list.style.getPropertyValue('--drop-y')).toBe('290px')

    // Release to drop Summary after Projects (index 2 in new order)
    fireEvent.pointerUp(document, { pointerId: 1, clientY: 260 })
    expect(list).not.toHaveAttribute('data-drop')
    expect(document.documentElement).not.toHaveClass('canvas-dragging-sections')
    expect(actions.onReorderSection).toHaveBeenCalledWith('summary', 2, [
      'experience',
      'projects',
      'summary',
      'custom-certs',
      'education',
      'skills',
    ])
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent(
      'Moved Summary to position 3 of 6',
    )

    // No-op drop inside own slot does not reorder or announce
    ;(actions.onReorderSection as ReturnType<typeof vi.fn>).mockClear()
    fireEvent.pointerDown(summaryHandle, { pointerId: 3, button: 0, isPrimary: true, clientY: 40 })
    fireEvent.pointerMove(document, { pointerId: 3, clientY: 50 })
    expect(list).not.toHaveAttribute('data-drop')
    fireEvent.pointerUp(document, { pointerId: 3, clientY: 50 })
    expect(actions.onReorderSection).not.toHaveBeenCalled()

    // Escape cancels active pointer drag without reordering
    fireEvent.pointerDown(summaryHandle, { pointerId: 4, button: 0, isPrimary: true, clientY: 40 })
    fireEvent.pointerMove(document, { pointerId: 4, clientY: 260 })
    expect(list).toHaveAttribute('data-drop', 'true')
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(list).not.toHaveAttribute('data-drop')
    expect(sectionNodes[0]).not.toHaveAttribute('data-dragging')
    expect(actions.onReorderSection).not.toHaveBeenCalled()
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent(
      'Cancelled reordering Summary',
    )
  })

  it('supports keyboard grab-move-drop reordering on the section drag handle', () => {
    const actions: InteractiveCanvasActions = {
      onEditBlock: vi.fn(),
      onMoveSection: vi.fn(),
      onReorderSection: vi.fn(),
    }
    render(<InteractiveResumeCanvas document={sampleDocument()} actions={actions} />)

    const canvas = screen.getByTestId('interactive-resume-canvas')
    const expHandle = within(canvas).getByRole('button', { name: 'Drag to reorder Experience' })
    const expSection = canvas.querySelector('[data-canvas-section="experience"]') as HTMLElement

    // Space picks up Experience (index 1)
    expHandle.focus()
    fireEvent.keyDown(expHandle, { key: ' ' })
    expect(expHandle).toHaveAttribute('aria-pressed', 'true')
    expect(expSection).toHaveAttribute('data-grabbed', 'true')
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent(/Picked up Experience/)

    // ArrowDown moves it down one slot
    fireEvent.keyDown(expHandle, { key: 'ArrowDown' })
    expect(actions.onReorderSection).toHaveBeenCalledWith('experience', 2, [
      'summary',
      'projects',
      'experience',
      'custom-certs',
      'education',
      'skills',
    ])
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent(
      'Moved Experience to position 3 of 6',
    )

    // Space drops it cleanly
    fireEvent.keyDown(expHandle, { key: ' ' })
    expect(expHandle).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent(/Dropped Experience/)
  })

  it('renders inline AI bullet highlights, scoped before/after cards, missing skill chips, and hides them when toggled off', () => {
    const doc = sampleDocument()
    const guidance: AnalysisResult = {
      resume_score: 74,
      ats_score: 70,
      experience_match: 72,
      overall_match: 71,
      interview_probability: 66,
      interview_risk: 'Medium',
      referral_ready: false,
      referral_recommendation: 'Not Yet',
      referral_reason: 'Add scale metrics.',
      strengths: ['TypeScript'],
      missing_skills: ['Docker', 'Kubernetes'],
      missing_projects: [],
      bullet_improvements: [
        {
          original: 'Reduced latency by **42%** across API services.',
          improved: 'Cut p99 API latency by **42%** across 12 microservices serving 1.5M daily requests.',
          reason: 'Adds service scope and request volume.',
        },
      ],
      resume_additions: [],
      roadmap: [],
      interview_questions: [],
      company_scoring: null,
      interview_prep: null,
      summary: 'Strong base.',
    }
    const aiHighlights = buildCanvasAiHighlights(doc, guidance, null)
    const actions: InteractiveCanvasActions = {
      onEditBlock: vi.fn(),
      onMoveSection: vi.fn(),
      onApplyBulletSuggestion: vi.fn(),
      onAddMissingSkill: vi.fn(),
      onDismissAiSuggestion: vi.fn(),
      onUndoAiEdit: vi.fn(),
      aiUndoLabel: 'Applied AI bullet rewrite',
    }

    const { rerender } = render(
      <InteractiveResumeCanvas
        document={doc}
        actions={actions}
        aiHighlights={aiHighlights}
        showAiHighlights
      />,
    )

    const canvas = screen.getByTestId('interactive-resume-canvas')
    expect(within(canvas).getByRole('button', { name: '1 AI suggestion for Experience' })).toBeInTheDocument()
    expect(within(canvas).getByRole('button', { name: '2 AI suggestions for Skills' })).toBeInTheDocument()

    // Open inline before/after suggestion card
    const improveBtn = within(canvas).getByRole('button', { name: 'Review AI suggestion for bullet' })
    fireEvent.click(improveBtn)
    const card = screen.getByRole('region', { name: 'AI bullet suggestion' })
    expect(within(card).getByText(/Adds service scope and request volume/)).toBeInTheDocument()

    // Escape closes the card
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('region', { name: 'AI bullet suggestion' })).not.toBeInTheDocument()

    // Reopen and click Apply rewrite
    fireEvent.click(improveBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Apply rewrite' }))
    expect(actions.onApplyBulletSuggestion).toHaveBeenCalledWith(aiHighlights.byBulletId.get('exp-b-1'))
    expect(screen.getByRole('status', { name: 'Canvas action status' })).toHaveTextContent('Applied AI bullet rewrite')

    // Reopen and test Edit in form & Dismiss
    fireEvent.click(improveBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Edit in form' }))
    expect(actions.onEditBlock).toHaveBeenCalledWith('experience', { entryId: 'exp-1', bulletId: 'exp-b-1' })

    fireEvent.click(improveBtn)
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(actions.onDismissAiSuggestion).toHaveBeenCalledWith(aiHighlights.byBulletId.get('exp-b-1')!.key)

    // Expand missing skills tray on demand and add Docker
    fireEvent.click(within(canvas).getByRole('button', { name: /\+ 2 suggested skills/ }))
    fireEvent.click(within(canvas).getByRole('button', { name: 'Add Docker to Skills' }))
    expect(actions.onAddMissingSkill).toHaveBeenCalledWith('Docker')

    // Undo bar triggers onUndoAiEdit
    fireEvent.click(screen.getByRole('button', { name: 'Undo last AI edit' }))
    expect(actions.onUndoAiEdit).toHaveBeenCalledOnce()

    // Turning showAiHighlights off removes all inline AI triggers and badges
    rerender(
      <InteractiveResumeCanvas
        document={doc}
        actions={actions}
        aiHighlights={aiHighlights}
        showAiHighlights={false}
      />,
    )
    expect(within(canvas).queryByRole('button', { name: 'Review AI suggestion for bullet' })).not.toBeInTheDocument()
    expect(within(canvas).queryByRole('button', { name: /AI suggestion/ })).not.toBeInTheDocument()
  })

  it('exposes Show heading toggle on the toolbar when a non-Summary section has a blank heading', () => {
    const doc = sampleDocument()
    const expLayout = doc.section_layout!.find((item) => item.section_id === 'experience')!
    expLayout.title = ''
    const actions: InteractiveCanvasActions = {
      onEditBlock: vi.fn(),
      onMoveSection: vi.fn(),
      onToggleSectionTitle: vi.fn(),
    }

    render(<InteractiveResumeCanvas document={doc} actions={actions} />)

    const expToolbar = screen.getByRole('toolbar', { name: 'Experience section actions' })
    const showHeadingBtn = within(expToolbar).getByRole('button', { name: 'Show Experience heading' })
    fireEvent.click(showHeadingBtn)
    expect(actions.onToggleSectionTitle).toHaveBeenCalledWith('experience')
  })
})
