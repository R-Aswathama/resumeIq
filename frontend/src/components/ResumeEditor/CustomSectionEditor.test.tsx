import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { StructuredResume } from '../../types'
import CustomSectionEditor from './CustomSectionEditor'
import type { HighlightTarget } from './ResumeSectionEditor'

function sampleDocument(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Jane Doe', links: [] },
    summary: 'Software engineer.',
    education: [],
    experience: [],
    projects: [],
    achievements: [],
    skills: [],
    custom_sections: [
      {
        id: 'custom-1',
        entries: [
          {
            id: 'entry-1',
            heading: 'Cert Organization',
            subheading: 'Specialist',
            location: 'Remote',
            start_date: '2024',
            description: 'Cloud track',
            bullets: [{ id: 'b-1', text: 'Scored 95%' }],
            links: [],
          },
        ],
      },
    ],
    section_layout: [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'custom-1', section_type: 'custom', title: 'Certifications', visible: true },
    ],
    section_order: ['summary'],
  }
}

function Harness({
  initialDoc = sampleDocument(),
  onDelete = vi.fn(),
}: {
  initialDoc?: StructuredResume
  onDelete?: (id: string) => void
}) {
  const [doc, setDoc] = useState(initialDoc)
  return (
    <>
      <CustomSectionEditor
        sectionId="custom-1"
        document={doc}
        onChange={setDoc}
        onDelete={onDelete}
      />
      <pre data-testid="document-state">{JSON.stringify(doc)}</pre>
    </>
  )
}

function state(): StructuredResume {
  return JSON.parse(screen.getByTestId('document-state').textContent ?? '{}') as StructuredResume
}

describe('CustomSectionEditor', () => {
  it('renders section heading and entries with current values', () => {
    render(<Harness />)

    expect(screen.getByLabelText('Section heading in PDF')).toHaveValue('Certifications')
    expect(screen.getByLabelText('Certifications entry 1 heading')).toHaveValue('Cert Organization')
    expect(screen.getByLabelText('Certifications entry 1 bullet 1')).toHaveValue('Scored 95%')
  })

  it('updates section heading in PDF and reflects in document state and entry labels', () => {
    render(<Harness />)

    fireEvent.change(screen.getByLabelText('Section heading in PDF'), {
      target: { value: 'Licenses' },
    })

    expect(state().section_layout?.find((s) => s.section_id === 'custom-1')?.title).toBe('Licenses')
    expect(screen.getByLabelText('Licenses entry 1 heading')).toBeInTheDocument()
  })

  it('allows hiding heading & line and restoring default', () => {
    render(<Harness />)

    // Initially "Certifications" is customized (default is "Custom section")
    expect(screen.getByRole('button', { name: /Reset to default/i })).toBeInTheDocument()

    // Reset to default
    fireEvent.click(screen.getByRole('button', { name: /Reset to default/i }))
    expect(state().section_layout?.find((s) => s.section_id === 'custom-1')?.title).toBe('Custom section')

    // Now button should be "Hide heading & line"
    const hideBtn = screen.getByRole('button', { name: /Hide heading & line/i })
    fireEvent.click(hideBtn)
    expect(state().section_layout?.find((s) => s.section_id === 'custom-1')?.title).toBe('')

    // Now button should be "Restore heading"
    const restoreBtn = screen.getByRole('button', { name: /Restore heading/i })
    fireEvent.click(restoreBtn)
    expect(state().section_layout?.find((s) => s.section_id === 'custom-1')?.title).toBe('Custom section')
  })

  it('triggers onDelete when Delete section button is clicked', () => {
    const onDelete = vi.fn()
    render(<Harness onDelete={onDelete} />)

    fireEvent.click(screen.getByRole('button', { name: /Delete section/i }))
    expect(onDelete).toHaveBeenCalledWith('custom-1')
  })

  it('adds and edits entries and bullets within the custom section', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    expect(state().custom_sections?.[0].entries).toHaveLength(2)

    fireEvent.change(screen.getByLabelText('Certifications entry 2 heading'), {
      target: { value: 'Kubernetes Admin' },
    })
    expect(state().custom_sections?.[0].entries[1].heading).toBe('Kubernetes Admin')

    fireEvent.click(screen.getAllByRole('button', { name: 'Add bullet' })[0])
    fireEvent.change(screen.getByLabelText('Certifications entry 1 bullet 2'), {
      target: { value: 'Production clusters' },
    })
    expect(state().custom_sections?.[0].entries[0].bullets[1].text).toBe('Production clusters')
  })

  it('displays not found message when sectionId does not exist', () => {
    render(
      <CustomSectionEditor
        sectionId="missing-id"
        document={sampleDocument()}
        onChange={vi.fn()}
        onDelete={vi.fn()}
      />,
    )

    expect(screen.getByText('This custom section was not found.')).toBeInTheDocument()
  })

  it('renders visual bullet marker and XYZ placeholder for custom section bullets', () => {
    render(<Harness />)

    const markers = screen.getAllByTestId('bullet-marker')
    expect(markers.length).toBeGreaterThan(0)

    expect(screen.getByText('(XYZ formula: Accomplished [X], measured by [Y], by doing [Z])')).toBeInTheDocument()

    const addBulletButton = screen.getAllByRole('button', { name: 'Add bullet' })[0]
    fireEvent.click(addBulletButton)

    const newBullet = screen.getByLabelText('Certifications entry 1 bullet 2')
    expect(newBullet).toHaveAttribute('placeholder', 'Accomplished [X] as measured by [Y], by doing [Z]...')
  })

  it('supports collapsible custom entries, Collapse all / Expand all, canvas highlight auto-expand, and bold/italic formatting', () => {
    function MultiCustomHarness() {
      const [doc, setDoc] = useState<StructuredResume>(() => {
        const base = sampleDocument()
        base.custom_sections![0].entries.push({
          id: 'entry-2',
          heading: 'AWS Certified Architect',
          subheading: 'Professional',
          start_date: '2025',
          bullets: [{ id: 'b-2', text: 'Designed multi-region failover.' }],
          links: [],
        })
        return base
      })
      const [highlight, setHighlight] = useState<HighlightTarget | null>(null)
      return (
        <>
          <button
            type="button"
            onClick={() =>
              setHighlight({ section: 'custom-1', bulletId: 'b-2', focusField: true, tone: 'edit', nonce: 1 })
            }
          >
            Jump to AWS bullet
          </button>
          <CustomSectionEditor
            sectionId="custom-1"
            document={doc}
            onChange={setDoc}
            onDelete={vi.fn()}
            highlightTarget={highlight}
          />
        </>
      )
    }

    render(<MultiCustomHarness />)

    expect(screen.getByText('Specialist · 2024 · 1 bullet')).toBeInTheDocument()
    const collapseAll = screen.getByRole('button', { name: 'Collapse all' })
    fireEvent.click(collapseAll)

    const certToggle = () => within(screen.getByRole('heading', { name: /Cert Organization/ })).getByRole('button')
    const awsToggle = () => within(screen.getByRole('heading', { name: /AWS Certified Architect/ })).getByRole('button')
    expect(certToggle()).toHaveAttribute('aria-expanded', 'false')
    expect(awsToggle()).toHaveAttribute('aria-expanded', 'false')

    // Auto-expands on canvas highlight
    fireEvent.click(screen.getByRole('button', { name: 'Jump to AWS bullet' }))
    expect(awsToggle()).toHaveAttribute('aria-expanded', 'true')

    // Bold button wraps selection in custom bullet
    const awsBullet = screen.getByLabelText('Certifications entry 2 bullet 1') as HTMLTextAreaElement
    fireEvent.focus(awsBullet)
    awsBullet.setSelectionRange(9, 21)
    fireEvent.click(screen.getByRole('button', { name: 'Bold Certifications entry 2 bullets' }))
    expect(awsBullet).toHaveValue('Designed **multi-region** failover.')
  })

  it('scrolls to, focuses, and highlights newly added custom bullets without stacking empty boxes', () => {
    const scrollIntoViewSpy = vi.fn()
    const origScrollIntoView = HTMLElement.prototype.scrollIntoView
    HTMLElement.prototype.scrollIntoView = scrollIntoViewSpy

    try {
      render(<Harness />)

      // Entry 1 starts with 1 bullet, so no bottom button yet
      expect(screen.queryByRole('button', { name: 'Add another bullet' })).not.toBeInTheDocument()

      // Clicking Add bullet creates bullet 2, scrolls, focuses, highlights, and shows bottom button
      fireEvent.click(screen.getAllByRole('button', { name: 'Add bullet' })[0])
      const secondBullet = screen.getByLabelText('Certifications entry 1 bullet 2')
      expect(secondBullet).toHaveFocus()
      expect(secondBullet.closest('[data-bullet-id]')).toHaveAttribute('data-highlighted', 'true')
      expect(scrollIntoViewSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'center' })

      const bottomButton = screen.getByRole('button', { name: 'Add another bullet' })
      scrollIntoViewSpy.mockClear()
      fireEvent.click(bottomButton)
      expect(screen.queryByLabelText('Certifications entry 1 bullet 3')).not.toBeInTheDocument()
      expect(secondBullet).toHaveFocus()
      expect(scrollIntoViewSpy).toHaveBeenCalledTimes(1)
    } finally {
      HTMLElement.prototype.scrollIntoView = origScrollIntoView
    }
  })
})

