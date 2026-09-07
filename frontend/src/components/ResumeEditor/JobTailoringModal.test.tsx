import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AnalysisResult } from '../../types'
import JobTailoringModal from './JobTailoringModal'

function guidanceWithPlacement(): AnalysisResult {
  return {
    resume_score: 70,
    ats_score: 72,
    experience_match: 70,
    overall_match: 70,
    interview_probability: 65,
    interview_risk: 'Low',
    referral_ready: true,
    referral_recommendation: 'Recommended',
    referral_reason: 'Good match.',
    strengths: [],
    missing_skills: [],
    missing_projects: [],
    bullet_improvements: [],
    resume_additions: [],
    roadmap: [],
    interview_questions: [],
    placement_suggestions: [{
      source_section: 'Achievements',
      target_section: 'Experience',
      source_text: 'Completed a software engineering internship at Microsoft.',
      action: 'expand',
      recommendation: 'Create an Experience entry with role, dates, and bullets.',
      reason: 'An internship is work experience.',
    }],
    target_role: 'Software Engineer',
    target_company: 'Microsoft',
    summary: 'Solid match.',
  }
}

function renderModal(guidance: AnalysisResult | null, onEditSection = vi.fn()) {
  render(
    <JobTailoringModal
      loading={false}
      guidance={guidance}
      sectionSuggestions={[]}
      onAnalyze={vi.fn()}
      onEditSection={onEditSection}
      onClose={vi.fn()}
    />,
  )
  return { onEditSection }
}

describe('JobTailoringModal placement suggestions', () => {
  it('shows a Structure suggestions card and routes Review to the target section', () => {
    const { onEditSection } = renderModal(guidanceWithPlacement())

    expect(screen.getByRole('heading', { name: 'Structure suggestions' })).toBeInTheDocument()
    expect(
      screen.getByText('Completed a software engineering internship at Microsoft.', { exact: false }),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Review in Experience/ }))
    expect(onEditSection).toHaveBeenCalledWith('experience')
  })

  it('hides Structure suggestions when there are none', () => {
    renderModal({ ...guidanceWithPlacement(), placement_suggestions: [] })

    expect(screen.queryByRole('heading', { name: 'Structure suggestions' })).not.toBeInTheDocument()
  })

  it('warns about unverified guidance without hiding the recommendations', () => {
    renderModal({
      ...guidanceWithPlacement(),
      suggestion_quality: {
        status: 'unverified', evaluator: 'unavailable', evaluated_count: 0,
        verified_count: 0, needs_review_count: 0, rejected_count: 0, unverified_count: 0,
      },
    })

    expect(screen.getByRole('note', { name: 'Recommendation verification status' })).toHaveTextContent('Recommendations are unverified')
    expect(screen.getByRole('heading', { name: 'Structure suggestions' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Review in Experience/ })).toBeEnabled()
  })
})
