import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnalysisResponse } from '../types'
import ReportView from './ReportView'

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    status: { sign_in_available: true, enforcement_mode: 'observe', resume_editor_available: true },
  }),
}))

vi.mock('./charts', () => ({
  CompanyRadar: () => <div>Company radar</div>,
  MatchClimb: () => <div>Match climb</div>,
  ScoreRadar: () => <div>Score radar</div>,
  SkillsCoverage: () => <div>Skills coverage</div>,
}))

const report: AnalysisResponse = {
  created_at: '2026-07-20T00:00:00Z',
  persisted: false,
  is_owner: false,
  result: {
    candidate_name: 'Jane Doe',
    target_company: 'Example Corp',
    target_role: 'Backend Engineer',
    resume_score: 72,
    ats_score: 68,
    experience_match: 70,
    overall_match: 69,
    interview_probability: 64,
    interview_risk: 'Medium',
    referral_ready: false,
    referral_recommendation: 'Not Yet',
    referral_reason: 'Close the remaining role gaps.',
    strengths: ['Python'],
    missing_skills: ['Kubernetes'],
    missing_projects: [],
    bullet_improvements: [],
    resume_additions: [{ section: 'Skills', add: 'Add Kubernetes only if truthful.', reason: 'The role requests it.' }],
    roadmap: [],
    interview_questions: [{ question: 'Describe your API design.', category: 'System Design', based_on: 'Backend work' }],
    company_scoring: null,
    interview_prep: null,
    summary: 'The resume partially matches this role.',
  },
}

describe('ReportView tabs', () => {
  beforeEach(() => window.history.replaceState(null, '', '/'))

  it('renders only the selected report section', () => {
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ReportView report={report} readOnly />
      </MemoryRouter>,
    )

    expect(screen.getByText('Overall match')).toBeInTheDocument()
    expect(screen.getByText('Interview readiness')).toBeInTheDocument()
    expect(screen.getByText('ATS alignment')).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'How this score works' }))
    expect(screen.getByRole('dialog', { name: 'How ATS alignment works' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Reduce layout risk with Resume Builder' })).toBeInTheDocument()
    expect(screen.queryByText('Interview probability')).not.toBeInTheDocument()
    expect(screen.queryByText(/interview chance/i)).not.toBeInTheDocument()
    expect(screen.queryByText('Readiness gauge')).not.toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('No ATS number guarantees an interview')
    fireEvent.click(screen.getByRole('button', { name: 'Close ATS score guide' }))
    expect(screen.queryByRole('heading', { name: 'Strengths' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New analysis' })).toHaveAttribute('href', '/#analyze')

    fireEvent.click(screen.getByRole('tab', { name: 'Fit & gaps' }))

    expect(screen.getByRole('heading', { name: 'Strengths' })).toBeInTheDocument()
    expect(screen.queryByText('Overall match')).not.toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Fit & gaps' })).toHaveAttribute('aria-selected', 'true')
    expect(window.location.hash).toBe('#fit-and-gaps')

    fireEvent.click(screen.getByRole('tab', { name: 'Improve resume' }))

    expect(screen.getByRole('heading', { name: 'What to add to your resume' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Strengths' })).not.toBeInTheDocument()
  })

  it('supports hash deep links and arrow-key tab navigation', async () => {
    window.history.replaceState(null, '', '/review#fit-and-gaps')
    render(
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ReportView report={report} readOnly />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Strengths' })).toBeInTheDocument()
    const fitTab = screen.getByRole('tab', { name: 'Fit & gaps' })
    fitTab.focus()
    fireEvent.keyDown(fitTab, { key: 'ArrowRight' })

    const improveTab = screen.getByRole('tab', { name: 'Improve resume' })
    await waitFor(() => expect(improveTab).toHaveFocus())
    expect(improveTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: 'What to add to your resume' })).toBeInTheDocument()
  })
})