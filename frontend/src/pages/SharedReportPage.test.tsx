import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import SharedReportPage from './SharedReportPage'
import type { AnalysisResponse } from '../types'

const mockReport: AnalysisResponse = {
  id: 'shared-report-1',
  created_at: '2026-07-20T00:00:00Z',
  persisted: true,
  is_owner: false,
  result: {
    candidate_name: 'Alex Developer',
    target_company: 'Acme Corp',
    target_role: 'Senior Platform Engineer',
    level_fit: 'Right-leveled',
    level_fit_note: 'Strong seniority match.',
    resume_score: 85,
    ats_score: 82,
    experience_match: 88,
    overall_match: 86,
    interview_probability: 80,
    interview_risk: 'Low',
    referral_ready: true,
    referral_recommendation: 'Highly Recommended',
    referral_reason: 'Excellent background and strong skill alignment.',
    strengths: ['Go', 'Kubernetes', 'Cloud Architecture'],
    missing_skills: ['Rust'],
    missing_projects: ['Distributed key-value store'],
    bullet_improvements: [
      {
        original: 'Maintained servers.',
        improved: 'Maintained 500+ production servers with 99.99% uptime.',
        reason: 'Quantify impact.',
      },
    ],
    resume_additions: [
      { section: 'Skills', add: 'Rust', reason: 'Requested by role' },
    ],
    roadmap: [],
    interview_questions: [
      { question: 'Explain Raft consensus.', category: 'Distributed Systems' },
    ],
    company_scoring: null,
    interview_prep: null,
    summary: 'Alex is an exceptional candidate for the Senior Platform Engineer role.',
  },
}

const mockGetSharedReport = vi.fn()

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    status: {
      sign_in_available: true,
      enforcement_mode: 'observe',
      resume_editor_available: true,
      cover_letter_available: true,
    },
    signIn: vi.fn(),
  }),
}))

vi.mock('../api/client', () => ({
  getSharedReport: (token: string) => mockGetSharedReport(token),
}))

describe('SharedReportPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    document.title = 'TryResumeIQ'
  })

  it('renders loading state initially', () => {
    mockGetSharedReport.mockReturnValue(new Promise(() => {}))
    render(
      <MemoryRouter initialEntries={['/showcase/token-123']}>
        <Routes>
          <Route path="/showcase/:token" element={<SharedReportPage />} />
          <Route path="/share/:token" element={<SharedReportPage />} />
        </Routes>
      </MemoryRouter>,
    )

    expect(screen.getByText('Loading shared report…')).toBeInTheDocument()
  })

  it('renders error state when token is invalid or report fetch fails', async () => {
    mockGetSharedReport.mockRejectedValue(new Error('This shared report was not found.'))
    render(
      <MemoryRouter initialEntries={['/showcase/expired-token']}>
        <Routes>
          <Route path="/showcase/:token" element={<SharedReportPage />} />
          <Route path="/share/:token" element={<SharedReportPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Shared report unavailable' })).toBeInTheDocument()
      expect(screen.getByText('This shared report was not found.')).toBeInTheDocument()
    })
    expect(screen.getByRole('link', { name: 'Explore TryResumeIQ' })).toHaveAttribute('href', '/')
  })

  it('clears the previous profile on navigation and ignores a late response from the old link', async () => {
    let resolveSlow!: (value: AnalysisResponse) => void
    mockGetSharedReport.mockImplementation((token: string) => {
      if (token === 'slow') return new Promise(resolve => { resolveSlow = resolve })
      if (token === 'revoked') return Promise.reject(new Error('This link is unavailable.'))
      return Promise.resolve(mockReport)
    })
    render(<MemoryRouter initialEntries={['/showcase/first']}>
      <Link to="/showcase/slow">Second link</Link>
      <Link to="/share/revoked">Third link</Link>
      <Routes>
        <Route path="/showcase/:token" element={<SharedReportPage />} />
        <Route path="/share/:token" element={<SharedReportPage />} />
      </Routes>
    </MemoryRouter>)
    await screen.findByText("Alex Developer’s role fit")
    fireEvent.click(screen.getByText('Second link'))
    expect(screen.queryByText("Alex Developer’s role fit")).not.toBeInTheDocument()
    expect(screen.getByText('Loading shared report…')).toBeInTheDocument()
    expect(document.title).not.toContain('Alex Developer')
    fireEvent.click(screen.getByText('Third link'))
    await screen.findByText('Shared report unavailable')
    await act(async () => resolveSlow(mockReport))
    expect(screen.getByText('Shared report unavailable')).toBeInTheDocument()
    expect(document.title).not.toContain('Alex Developer')
  })

  it('leads with a paired requirement and resume excerpt, excluding private and stale evidence', async () => {
    const passage = {
      source: 'resume', passage_id: 'resume-1', document_version: 'r1', start: 0, end: 23,
      line_start: 1, line_end: 1, locator: 'Projects', text: 'Deployed Python services.',
    }
    const item = {
      id: 'job-1', topic: 'Python', importance: 'required', match_status: 'potential_support',
      requirement: { ...passage, source: 'job_description', document_version: 'jd1', text: 'Build Python services.' },
      resume_evidence: [{ ...passage, document_version: 'old', text: 'Old version.' }, passage],
    }
    mockGetSharedReport.mockResolvedValue({
      ...mockReport,
      result: {
        ...mockReport.result,
        requirement_evidence: {
          resume_version: 'r1', job_description_version: 'jd1',
          requirements: [
            { ...item, match_status: 'needs_clarification', resume_evidence: [{ ...passage, text: 'Private coaching.' }] },
            item,
          ],
        },
      },
    })
    render(<MemoryRouter initialEntries={['/share/example']}><Routes>
      <Route path="/share/:token" element={<SharedReportPage />} />
    </Routes></MemoryRouter>)

    const excerpt = await screen.findByText('Deployed Python services.')
    expect(screen.getByText('Build Python services.')).toBeVisible()
    expect(excerpt.compareDocumentPosition(screen.getByText('Overall match')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText('Private coaching.')).not.toBeInTheDocument()
    expect(screen.queryByText('Old version.')).not.toBeInTheDocument()
  })

  it('renders candidate showcase report and excludes private coaching, rewrites, and interview prep', async () => {
    mockGetSharedReport.mockResolvedValue(mockReport)
    render(
      <MemoryRouter initialEntries={['/showcase/token-valid']}>
        <Routes>
          <Route path="/showcase/:token" element={<SharedReportPage />} />
          <Route path="/share/:token" element={<SharedReportPage />} />
        </Routes>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: "Alex Developer’s role fit" })).toBeInTheDocument()
    })

    // Document title updated
    expect(document.title).toBe('Alex Developer - Candidate Profile | TryResumeIQ')

    // Candidate scorecard and strengths are visible
    expect(screen.getByText(/Alex is an exceptional candidate/)).toBeInTheDocument()
    expect(screen.getByText('86%')).toBeInTheDocument()
    expect(screen.queryByText('✓ Referral ready')).not.toBeInTheDocument()
    expect(screen.queryByText('Interview risk: Low')).not.toBeInTheDocument()
    expect(screen.getByText('Demonstrated skills')).toBeInTheDocument()
    expect(screen.getByText('✓ Go')).toBeInTheDocument()
    expect(screen.getByText('✓ Kubernetes')).toBeInTheDocument()
    expect(screen.getByText('✓ Cloud Architecture')).toBeInTheDocument()

    // Showcase evaluation footer is visible with TryResumeIQ CTA
    expect(
      screen.getByRole('heading', {
        name: 'Evaluating Alex Developer for Senior Platform Engineer at Acme Corp?',
      }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Explore TryResumeIQ' })).toHaveAttribute('href', '/')

    // Navigation items contain only Overview and Strengths and role fit
    expect(screen.getByRole('tab', { name: 'Overview' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Strengths and role fit' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Improve resume/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Interview prep/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /Quality checks/i })).not.toBeInTheDocument()

    // Private coaching, rewrites, and gaps are NOT rendered
    expect(screen.queryByText(/Next high-impact improvements/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Maintained 500\+ production servers/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Explain Raft consensus/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Missing skills/i)).not.toBeInTheDocument()
    expect(screen.queryByText('✕ Rust')).not.toBeInTheDocument()
    expect(screen.queryByText(/Edit and improve resume/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Write tailored cover letter/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Create share link/i)).not.toBeInTheDocument()
  })
})
