import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ResumePresentation, StructuredResume } from '../../types'
import ResumePreview from './ResumePreview'

function previewDocument(): StructuredResume {
  return {
    schema_version: '2',
    contact: {
      full_name: 'Alex Morgan',
      email: 'alex@example.com',
      links: [],
    },
    summary: 'Backend engineer focused on reliability.',
    education: [],
    experience: [],
    projects: [],
    achievements: [],
    skills: [{ id: 's1', label: 'Core', skills: ['Python', 'SQL'] }],
    custom_sections: [],
    section_layout: [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
    ],
    section_order: ['summary', 'skills'],
  }
}

const previewPresentation: ResumePresentation = {
  template_id: 'professional',
  style_options: {
    style_revision: 'style-v2',
    accent_color: 'navy',
  },
}

describe('ResumePreview states', () => {
  it('clearly labels a failed update while retaining the last successful preview', () => {
    const retry = vi.fn()
    render(<ResumePreview url="blob:last-good" status="error" pageCount={1} warning={null} error="The preview could not update." onRetry={retry} />)

    expect(screen.getByRole('status')).toHaveTextContent('Preview out of date')
    expect(screen.queryByText('Waiting for preview')).not.toBeInTheDocument()
    expect(screen.getByTitle('Resume PDF preview')).toHaveAttribute('src', 'blob:last-good#toolbar=0&navpanes=0')
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('distinguishes an unavailable first preview from normal waiting', () => {
    render(<ResumePreview url={null} status="error" pageCount={null} warning={null} error="The renderer is unavailable." onRetry={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent('Preview unavailable')
    expect(screen.queryByTitle('Resume PDF preview')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('The renderer is unavailable.')
  })

  it('keeps current preview and page-count information available', () => {
    render(<ResumePreview url="blob:current" status="current" pageCount={2} warning="two_pages" error={null} onRetry={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent('Preview current')
    expect(screen.getByText('2 pages')).toBeInTheDocument()
    expect(screen.getByText(/One page is preferred/)).toBeInTheDocument()
  })

  it('defaults to the Interactive canvas when document is provided and toggles cleanly to Exact PDF', () => {
    render(
      <ResumePreview
        url="blob:compiled"
        status="current"
        pageCount={1}
        warning={null}
        error={null}
        onRetry={() => {}}
        document={previewDocument()}
        presentation={previewPresentation}
      />,
    )

    const interactiveBtn = screen.getByRole('button', { name: 'Interactive' })
    const exactPdfBtn = screen.getByRole('button', { name: 'Exact PDF' })
    expect(interactiveBtn).toHaveAttribute('aria-pressed', 'true')
    expect(exactPdfBtn).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByTestId('interactive-resume-canvas')).toBeInTheDocument()
    expect(screen.getByTestId('interactive-resume-canvas')).toHaveAttribute('data-accent-color', 'navy')
    expect(screen.getByText('Alex Morgan')).toBeInTheDocument()
    expect(screen.queryByTitle('Resume PDF preview')).not.toBeInTheDocument()
    expect(screen.getByText('1 page')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Open preview in a new tab' })).toHaveAttribute('href', 'blob:compiled')

    fireEvent.click(exactPdfBtn)
    expect(interactiveBtn).toHaveAttribute('aria-pressed', 'false')
    expect(exactPdfBtn).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByTestId('interactive-resume-canvas')).not.toBeInTheDocument()
    expect(screen.getByTitle('Resume PDF preview')).toHaveAttribute('src', 'blob:compiled#toolbar=0&navpanes=0')

    fireEvent.click(interactiveBtn)
    expect(screen.getByTestId('interactive-resume-canvas')).toBeInTheDocument()
  })
})
