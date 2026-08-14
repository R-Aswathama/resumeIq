import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ResumeReview } from '../../types'
import ResumeReviewModal from './ResumeReviewModal'

function review(): ResumeReview {
  return {
    strengths: ['You describe your work in clear bullet points.'],
    fixes: [{ section: 'Summary', add: 'Add a 1-2 line summary.', reason: 'Orients the reader.' }],
    bullet_improvements: [{
      original: 'Worked on backend.',
      improved: 'Built backend services handling <X> req/s.',
      reason: 'Quantify the impact.',
    }],
    placement_suggestions: [{
      source_section: 'Achievements',
      target_section: 'Experience',
      source_text: 'Completed a software engineering internship at Microsoft.',
      action: 'expand',
      recommendation: 'Create an Experience entry with role, dates, and bullets.',
      reason: 'An internship is work experience.',
    }],
    summary: 'Your resume is solid; tighten a few things.',
  }
}

describe('ResumeReviewModal', () => {
  it('shows strengths, structure suggestions, and fixes without a numeric score', () => {
    render(
      <ResumeReviewModal loading={false} review={review()} error={null} onReview={vi.fn()} onEditSection={vi.fn()} onClose={vi.fn()} />,
    )

    expect(screen.getByRole('heading', { name: 'Review my resume' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Structure suggestions' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Quality fixes' })).toBeInTheDocument()
    expect(screen.getByText('Your resume is solid; tighten a few things.')).toBeInTheDocument()
    expect(screen.queryByText('%')).not.toBeInTheDocument()
  })

  it('routes a structure suggestion to the target section', () => {
    const onEditSection = vi.fn()
    render(
      <ResumeReviewModal loading={false} review={review()} error={null} onReview={vi.fn()} onEditSection={onEditSection} onClose={vi.fn()} />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Review in Experience/ }))
    expect(onEditSection).toHaveBeenCalledWith('experience')
  })

  it('triggers a review from the primary button', () => {
    const onReview = vi.fn()
    render(
      <ResumeReviewModal loading={false} review={null} error={null} onReview={onReview} onEditSection={vi.fn()} onClose={vi.fn()} />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Review my resume' }))
    expect(onReview).toHaveBeenCalled()
  })
})
