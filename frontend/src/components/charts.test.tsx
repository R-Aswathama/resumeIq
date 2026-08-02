import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import type { AnalysisResult } from '../types'
import { CompanyRadar, MatchClimb, ScoreRadar, SkillsCoverage } from './charts'

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

vi.stubGlobal('ResizeObserver', ResizeObserverMock)

const result = {
  overall_match: 69,
  resume_score: 72,
  ats_score: 68,
  experience_match: 70,
  interview_probability: 64,
} as AnalysisResult

describe('report charts', () => {
  it('gives the readiness profile a complete text alternative', () => {
    render(<ScoreRadar result={result} />)

    expect(screen.getByRole('img', { name: /overall match 69 out of 100.*ATS alignment 68.*interview readiness 64/i })).toBeInTheDocument()
  })

  it('describes skills coverage without relying on chart color', () => {
    render(<SkillsCoverage matched={7} missing={3} />)

    expect(screen.getByRole('img', { name: 'Skills coverage: 7 matched and 3 missing out of 10 identified skills.' })).toBeInTheDocument()
  })

  it('describes roadmap projections and contributions', () => {
    render(<MatchClimb current={69} projected={79} roadmap={[{
      skill: 'Kubernetes',
      resource: 'Course',
      resource_url: null,
      hours: 8,
      match_gain: 10,
    }]} />)

    expect(screen.getByRole('img', { name: /69 now, 79 after the roadmap; Kubernetes adds 10 points/i })).toBeInTheDocument()
  })

  it('summarizes company dimensions in text', () => {
    render(<CompanyRadar dimensions={[
      { name: 'Cloud', score: 'Strong' },
      { name: 'Leadership', score: 'Medium' },
      { name: 'System design', score: 'Excellent' },
    ]} />)

    expect(screen.getByRole('img', { name: /Cloud Strong; Leadership Medium; System design Excellent/i })).toBeInTheDocument()
  })
})