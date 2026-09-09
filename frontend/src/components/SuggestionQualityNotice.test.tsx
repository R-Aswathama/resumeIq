import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { SuggestionQualitySummary } from '../types'
import SuggestionQualityNotice from './SuggestionQualityNotice'

const quality: SuggestionQualitySummary = {
  status: 'partially_verified',
  evaluator: 'deterministic',
  evaluated_count: 1,
  verified_count: 0,
  needs_review_count: 1,
  rejected_count: 0,
  unverified_count: 0,
}

describe('SuggestionQualityNotice presentation', () => {
  it('keeps existing action styling for callers outside the report journey', () => {
    render(<SuggestionQualityNotice quality={quality} onReviewEvidence={() => {}} />)
    const action = screen.getByRole('button', { name: 'Review quality checks' })
    expect(action).toHaveClass('hover:text-amber-950')
    expect(action).not.toHaveClass('journey-btn-quiet')
  })

  it('supports opt-in report styling without changing the action or warning', () => {
    const onReview = vi.fn()
    render(<SuggestionQualityNotice quality={quality} onReviewEvidence={onReview} actionClassName="journey-btn-quiet" />)
    const action = screen.getByRole('button', { name: 'Review quality checks' })
    expect(action).toHaveClass('journey-btn-quiet')
    expect(action).not.toHaveClass('hover:text-amber-950')
    expect(screen.getByRole('note', { name: 'Recommendation verification status' })).toHaveTextContent('Some recommendations need review')
    fireEvent.click(action)
    expect(onReview).toHaveBeenCalledOnce()
  })
})
