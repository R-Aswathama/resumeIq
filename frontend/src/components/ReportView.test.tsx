import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnalysisResponse } from '../types'
import ReportView from './ReportView'

const mocks = vi.hoisted(() => ({
  signedIn: false,
  getReportShareLinks: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: mocks.signedIn ? { id: 'user-1', email: null, display_name: 'Jane Doe' } : null,
    status: { sign_in_available: true, enforcement_mode: 'observe', resume_editor_available: true },
  }),
}))

vi.mock('../api/client', () => ({
  getReportShareLinks: mocks.getReportShareLinks,
  createReportShareLink: vi.fn(),
  revokeReportShareLink: vi.fn(),
  submitSuggestionFeedback: vi.fn(),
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

const unverifiedReport: AnalysisResponse = {
  ...report,
  result: {
    ...report.result,
    evaluated_suggestions: [],
    suggestion_quality: {
      status: 'unverified',
      evaluator: 'unavailable',
      evaluated_count: 0,
      verified_count: 0,
      needs_review_count: 0,
      rejected_count: 0,
      unverified_count: 0,
    },
  },
}

describe('ReportView tabs', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/')
    sessionStorage.clear()
    mocks.signedIn = false
    mocks.getReportShareLinks.mockReset().mockResolvedValue([])
  })

  it('renders only the selected report section', () => {
    render(
      <MemoryRouter>
        <ReportView report={report} readOnly />
      </MemoryRouter>,
    )

    expect(screen.getByText('Overall match')).toBeInTheDocument()
    expect(screen.queryByRole('note', { name: 'Recommendation verification status' })).not.toBeInTheDocument()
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
      <MemoryRouter>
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

  it('shows source evidence and an explicit needs-review state for evaluated suggestions', () => {
    const qualityReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        evaluated_suggestions: [{
          suggestion: {
            id: 'missing-skill-1',
            category: 'missing_skill',
            text: 'Kubernetes appears in the job description. If you have hands-on experience with it, add one specific example; do not claim it otherwise.',
            reason: 'Kubernetes is a target-role requirement that is not clearly evidenced in this resume.',
            evidence: [{ source: 'job_description', locator: 'Job description', excerpt: 'Requirements: Python and Kubernetes.' }],
            priority: 'high',
            confidence: 0.55,
          },
          evaluation: {
            groundedness: 92,
            role_relevance: 96,
            actionability: 90,
            clarity: 84,
            hallucination_risk: 48,
            passed: true,
            flags: ['needs_source_review'],
            explanation: 'Check that this skill reflects real hands-on experience before using it.',
          },
          verification_status: 'needs_review',
        }],
        suggestion_quality: {
          status: 'partially_verified',
          evaluator: 'deterministic',
          evaluated_count: 1,
          verified_count: 0,
          needs_review_count: 1,
          rejected_count: 0,
          unverified_count: 0,
        },
      },
    }

    render(
      <MemoryRouter>
        <ReportView report={qualityReport} readOnly />
      </MemoryRouter>,
    )

    for (const tab of ['Overview', 'Fit & gaps', 'Improve resume']) {
      fireEvent.click(screen.getByRole('tab', { name: tab }))
      expect(screen.getByRole('note', { name: 'Recommendation verification status' })).toHaveTextContent('Some recommendations need review')
    }
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Review quality checks' }))
    expect(screen.getByRole('tab', { name: 'Quality checks' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: 'Recommendation quality' })).toBeInTheDocument()
    expect(screen.getByText('Review before using')).toBeInTheDocument()
    expect(screen.getByText('Requirements: Python and Kubernetes.')).toBeInTheDocument()
    expect(screen.getByText('Check that this skill reflects real hands-on experience before using it.')).toBeInTheDocument()
  })

  it('hides page configuration from job-description evidence', () => {
    const qualityReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        evaluated_suggestions: [{
          suggestion: {
            id: 'missing-skill-1', category: 'missing_skill', text: 'Verify scheduling experience.', reason: 'The role requests it.',
            evidence: [{ source: 'job_description', locator: 'Job description', excerpt: 'Microsoft Careers {"themeOptions":{"customTheme":{"button-secondary-hover-color":"#EBE7F3"}}}' }],
            priority: 'high', confidence: 0.55,
          },
          evaluation: { groundedness: 92, role_relevance: 96, actionability: 90, clarity: 84, hallucination_risk: 48, passed: true, flags: [], explanation: 'Check the job description.' },
          verification_status: 'needs_review',
        }],
        suggestion_quality: { status: 'partially_verified', evaluator: 'deterministic', evaluated_count: 1, verified_count: 0, needs_review_count: 1, rejected_count: 0, unverified_count: 0 },
      },
    }

    render(<MemoryRouter><ReportView report={qualityReport} readOnly /></MemoryRouter>)

    fireEvent.click(screen.getByRole('tab', { name: 'Quality checks' }))
    expect(screen.getByText('Job-description source found. Review the original posting for the exact requirement.')).toBeInTheDocument()
    expect(screen.queryByText(/themeOptions/)).not.toBeInTheDocument()
  })

  it('keeps advice visible with warnings even when evaluation fails before creating suggestion records', () => {
    render(<MemoryRouter><ReportView report={unverifiedReport} readOnly /></MemoryRouter>)

    expect(screen.queryByRole('tab', { name: 'Quality checks' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Review quality checks' })).not.toBeInTheDocument()
    for (const tab of ['Overview', 'Fit & gaps', 'Improve resume', 'Interview prep']) {
      fireEvent.click(screen.getByRole('tab', { name: tab }))
      expect(screen.getByRole('note', { name: 'Recommendation verification status' })).toHaveTextContent('Recommendations are unverified')
    }
    fireEvent.click(screen.getByRole('tab', { name: 'Improve resume' }))
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()
  })

  it('preserves verification metadata in the resume-editor handoff', async () => {
    mocks.signedIn = true
    const ownedReport = { ...unverifiedReport, id: 'report-1', persisted: true, is_owner: true }
    render(<MemoryRouter><ReportView report={ownedReport} /></MemoryRouter>)
    await waitFor(() => expect(mocks.getReportShareLinks).toHaveBeenCalledWith('report-1'))

    fireEvent.click(screen.getByRole('link', { name: 'Edit and improve resume' }))

    expect(JSON.parse(sessionStorage.getItem('resumeEditor_preloadedGuidance') ?? 'null')).toMatchObject({
      suggestion_quality: unverifiedReport.result.suggestion_quality,
      evaluated_suggestions: unverifiedReport.result.evaluated_suggestions,
      resume_additions: unverifiedReport.result.resume_additions,
    })
  })

  it('does not show an uncertainty warning for a verified report', () => {
    const verifiedReport: AnalysisResponse = {
      ...report,
      result: {
        ...report.result,
        suggestion_quality: {
          status: 'verified', evaluator: 'deterministic', evaluated_count: 1,
          verified_count: 1, needs_review_count: 0, rejected_count: 0, unverified_count: 0,
        },
      },
    }
    render(<MemoryRouter><ReportView report={verifiedReport} readOnly /></MemoryRouter>)

    expect(screen.queryByRole('note', { name: 'Recommendation verification status' })).not.toBeInTheDocument()
  })
})
