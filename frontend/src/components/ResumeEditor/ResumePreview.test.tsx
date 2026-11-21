import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AnalysisResult, ResumePresentation, StructuredResume } from '../../types'
import { buildCanvasAiHighlights } from './canvasAiHighlights'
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
    const badge = screen.getByText('2 pages')
    expect(badge).toBeInTheDocument()
    expect(badge).toHaveAttribute('title', 'One page is preferred, but two pages are allowed.')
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

  it('shows and toggles the AI tips control in Interactive mode when actionable highlights exist', () => {
    const doc = previewDocument()
    const guidance: AnalysisResult = {
      resume_score: 70,
      ats_score: 68,
      experience_match: 70,
      overall_match: 69,
      interview_probability: 62,
      interview_risk: 'Medium',
      referral_ready: false,
      referral_recommendation: 'Not Yet',
      referral_reason: 'Add Docker.',
      strengths: ['Python'],
      missing_skills: ['Docker'],
      missing_projects: [],
      bullet_improvements: [],
      resume_additions: [],
      roadmap: [],
      interview_questions: [],
      company_scoring: null,
      interview_prep: null,
      summary: 'Good.',
    }
    const highlights = buildCanvasAiHighlights(doc, guidance, null)

    render(
      <ResumePreview
        url="blob:compiled"
        status="current"
        pageCount={1}
        warning={null}
        error={null}
        onRetry={() => {}}
        document={doc}
        presentation={previewPresentation}
        canvasActions={{
          onEditBlock: vi.fn(),
          onMoveSection: vi.fn(),
          onAddMissingSkill: vi.fn(),
        }}
        aiHighlights={highlights}
      />,
    )

    const aiToggle = screen.getByRole('button', { name: 'Toggle AI highlights' })
    expect(aiToggle).toHaveTextContent('AI tips (1)')
    expect(aiToggle).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: /\+ 1 suggested skill/ })).toBeInTheDocument()

    // Turning AI highlights off hides the canvas chips
    fireEvent.click(aiToggle)
    expect(aiToggle).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByRole('button', { name: /\+ 1 suggested skill/ })).not.toBeInTheDocument()

    // Switching to Exact PDF hides the interactive AI tips toggle
    fireEvent.click(screen.getByRole('button', { name: 'Exact PDF' }))
    expect(screen.queryByRole('button', { name: 'Toggle AI highlights' })).not.toBeInTheDocument()
  })

  it('adapts the 2-page action from Fit to 1 page to AI trim bullets once minimum layout is applied', () => {
    const onAiTrimOnePage = vi.fn()
    const onChange = vi.fn()
    const compactPresentation = {
      template_id: 'compact' as const,
      style_options: {
        style_revision: 'style-v2' as const,
        accent_color: 'navy' as const,
        density: 'compact' as const,
        font_size: 9.5,
        margin: 0.4,
      },
    }

    const { rerender } = render(
      <ResumePreview
        url="blob:compiled"
        status="current"
        pageCount={2}
        warning="two_pages"
        error={null}
        onRetry={() => {}}
        document={previewDocument()}
        presentation={previewPresentation}
        designRail={{
          presentation: previewPresentation,
          stylePanelEnabled: true,
          onSelectLayout: vi.fn(),
          onChange,
          pageCount: 2,
          onAiTrimOnePage,
        }}
        onAiTrimOnePage={onAiTrimOnePage}
      />,
    )

    expect(screen.getByText('2 pages')).toBeInTheDocument()
    // Before minimum layout is applied: shows Fit to 1 page (not AI trim yet)
    const fitButtons = screen.getAllByRole('button', { name: 'Fit to 1 page' })
    expect(screen.queryByRole('button', { name: 'AI trim bullets' })).not.toBeInTheDocument()
    fireEvent.click(fitButtons[0])
    expect(onChange).toHaveBeenCalledWith(compactPresentation)
    expect(onAiTrimOnePage).not.toHaveBeenCalled()

    // While PDF is re-checking right after compact layout is applied: shows Checking fit...
    rerender(
      <ResumePreview
        url="blob:compiled"
        status="updating"
        pageCount={2}
        warning="two_pages"
        error={null}
        onRetry={() => {}}
        document={previewDocument()}
        presentation={compactPresentation}
        designRail={{
          presentation: compactPresentation,
          stylePanelEnabled: true,
          onSelectLayout: vi.fn(),
          onChange,
          pageCount: 2,
          onAiTrimOnePage,
        }}
        onAiTrimOnePage={onAiTrimOnePage}
      />,
    )
    expect(screen.getAllByRole('button', { name: 'Checking fit...' }).length).toBeGreaterThanOrEqual(1)
    expect(screen.queryByRole('button', { name: 'AI trim bullets' })).not.toBeInTheDocument()

    // Once PDF confirms it is still 2 pages: same button becomes AI trim bullets
    rerender(
      <ResumePreview
        url="blob:compiled"
        status="current"
        pageCount={2}
        warning="two_pages"
        error={null}
        onRetry={() => {}}
        document={previewDocument()}
        presentation={compactPresentation}
        designRail={{
          presentation: compactPresentation,
          stylePanelEnabled: true,
          onSelectLayout: vi.fn(),
          onChange,
          pageCount: 2,
          onAiTrimOnePage,
        }}
        onAiTrimOnePage={onAiTrimOnePage}
      />,
    )

    expect(screen.queryByRole('button', { name: 'Fit to 1 page' })).not.toBeInTheDocument()
    const trimButtons = screen.getAllByRole('button', { name: 'AI trim bullets' })
    expect(trimButtons.length).toBeGreaterThanOrEqual(1)
    fireEvent.click(trimButtons[0])
    expect(onAiTrimOnePage).toHaveBeenCalledOnce()
  })
})
