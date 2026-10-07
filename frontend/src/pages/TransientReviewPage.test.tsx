import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AnalysisResponse } from '../types'
import TransientReviewPage from './TransientReviewPage'

const authMock = {
  user: null as { id: string; email: string } | null,
  status: { sign_in_available: true, enforcement_mode: 'observe', resume_editor_available: true },
  signIn: vi.fn(),
}

vi.mock('../auth/AuthContext', () => ({
  useAuth: () => authMock,
}))

vi.mock('../components/ReportView', () => ({
  default: ({ report }: { report: AnalysisResponse }) => <div>{report.result.summary}</div>,
}))

const report: AnalysisResponse = {
  created_at: '2026-07-20T00:00:00Z',
  persisted: false,
  result: {
    resume_score: 70,
    ats_score: 68,
    experience_match: 66,
    overall_match: 67,
    interview_probability: 60,
    interview_risk: 'Medium',
    referral_ready: false,
    referral_recommendation: 'Not Yet',
    referral_reason: 'Close the remaining gaps.',
    strengths: ['Python'],
    missing_skills: ['Kubernetes'],
    missing_projects: [],
    bullet_improvements: [],
    resume_additions: [],
    roadmap: [],
    interview_questions: [],
    summary: 'Guest analysis summary',
  },
}

function renderPage(state?: { report: AnalysisResponse }) {
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: '/review', state }]}
    >
      <Routes><Route path="/review" element={<TransientReviewPage />} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => window.sessionStorage.clear())

describe('TransientReviewPage', () => {
  it('restores a guest review after the route state is lost', () => {
    const first = renderPage({ report })
    expect(screen.getByText('Guest analysis summary')).toBeInTheDocument()
    first.unmount()

    renderPage()

    expect(screen.getByText('Guest analysis summary')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Review unavailable' })).not.toBeInTheDocument()
    expect(JSON.parse(window.sessionStorage.getItem('resumeiq_transient_review_v1') ?? '{}')).toMatchObject({
      id: null,
      is_owner: false,
      persisted: false,
    })
  })

  it('shows a recovery action when no valid tab-scoped review exists', () => {
    window.sessionStorage.setItem('resumeiq_transient_review_v1', '{"persisted":false}')

    renderPage()

    expect(screen.getByRole('heading', { name: 'Review unavailable' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start a new analysis' })).toHaveAttribute('href', '/#analyze')
  })

  it('shows sign-in prompt in the banner when signed out', () => {
    authMock.user = null
    renderPage({ report })
    expect(screen.getByRole('button', { name: /Sign in, then run a private analysis/ })).toBeInTheDocument()
  })

  it('shows private analysis link instead of sign-in prompt when signed in', () => {
    authMock.user = { id: 'user-1', email: 'user@example.com' }
    renderPage({ report })
    expect(screen.queryByRole('button', { name: /Sign in, then run a private analysis/ })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Run a private analysis to save and track your reports.' })).toHaveAttribute('href', '/#analyze')
  })
})