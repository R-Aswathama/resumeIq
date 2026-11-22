import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HomePage from './HomePage'

const auth = vi.hoisted(() => ({
  user: null as { id: string; display_name?: string | null } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
    cover_letter_available: false,
  },
}))
const api = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getOwnedReports: vi.fn(),
  getCareerVault: vi.fn(),
  scanVaultWeakMetrics: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../components/AnalyzeForm', () => ({ default: () => <div>Analyze form</div> }))
vi.mock('../api/client', () => api)

function renderPage() {
  return render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  )
}

describe('HomePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getManualResumes.mockResolvedValue([])
    api.getOwnedReports.mockResolvedValue([])
    api.getCareerVault.mockResolvedValue({ raw_content: '', updated_at: null })
    api.scanVaultWeakMetrics.mockResolvedValue({
      weak_bullets: [],
      total_bullets_scanned: 0,
      quantified_count: 0,
      summary: 'No weak bullets found.',
    })
    auth.user = null
    auth.status.resume_editor_available = true
    auth.status.cover_letter_available = false
  })

  it('shows signed-out visitors the guest resume builder', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Get past the ATS. Land the interview.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Build a Resume/ })).toHaveAttribute('href', '/resume-editor/guest')
    expect(screen.getByRole('link', { name: /Analyze Resume/ })).toHaveAttribute('href', '/analyze')
    expect(screen.getByRole('link', { name: /Write Cover Letter/ })).toHaveAttribute('href', '/cover-letter')
    expect(screen.getByRole('link', { name: /Recruiter Outreach/ })).toHaveAttribute('href', '/outreach')
  })

  it('keeps the signed-out homepage focused on its primary action pillars', () => {
    auth.user = null
    renderPage()

    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: /Review a resume/ })).not.toBeInTheDocument()
  })

  it('shows liquid shimmer loading state when clicking guest build resume action', () => {
    auth.user = null
    renderPage()

    const buildLink = screen.getByRole('link', { name: /Build a Resume/ })
    expect(screen.getByText('Start Building')).toBeInTheDocument()

    fireEvent.click(buildLink)

    expect(screen.getByText('Opening Resume Builder...')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(buildLink).toHaveAttribute('aria-busy', 'true')
    expect(buildLink).toHaveClass('pointer-events-none')
  })

  it('shows the Career Vault empty onboarding centerpiece for new signed-in users without duplicating toolkit', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Welcome back, Jane' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Career Vault' })).toBeInTheDocument()
    expect(screen.getByText('Empty')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Populate Career Vault/ })).toBeInTheDocument()
    expect(screen.getByText('Start with Step 1')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Analyze against a job' })).toHaveAttribute('href', '/analyze')
    expect(screen.getByRole('link', { name: 'Build a resume' })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.queryByRole('heading', { name: 'Your resume toolkit' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Get past the ATS. Land the interview.' })).not.toBeInTheDocument()
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalledOnce())
  })

  it('renders real Career Vault word count, parsed sections, metric status, and inline modal actions when populated', async () => {
    auth.user = { id: 'user-1', display_name: 'Rahul Sharma' }
    api.getCareerVault.mockResolvedValue({
      raw_content: [
        '## Acme Cloud, Backend Engineer',
        '- Built Redis caching layer cutting p99 latency by 45% across 2M daily queries.',
        '- Reduced annual cloud infrastructure spend by $110k.',
        '## Infrastructure Migrations',
        '- Led database migration for core reporting pipeline.',
      ].join('\n'),
      updated_at: '2026-11-22T10:00:00Z',
    })

    renderPage()

    expect(await screen.findByRole('heading', { name: 'Welcome back, Rahul' })).toBeInTheDocument()
    expect(screen.getByText('38 words saved')).toBeInTheDocument()
    expect(screen.getByText('Acme Cloud, Backend Engineer')).toBeInTheDocument()
    expect(screen.getByText('2 metrics')).toBeInTheDocument()
    expect(screen.getByText('Infrastructure Migrations')).toBeInTheDocument()
    expect(screen.getByText('Needs metrics')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Add missing metrics \(1\)/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Generate resume from Vault' })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.getByText('1 of 3 steps active')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Edit Career Vault' }))
    expect(await screen.findByText(/Career Vault: Master History & Brag Sheet/)).toBeInTheDocument()
  })

  it('supports clicking and keyboard arrow navigation across the Career Vault tool explorer tabs', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    auth.status.cover_letter_available = true

    renderPage()

    const builderTab = await screen.findByRole('tab', { name: /Resume Builder/ })
    const analyzerTab = screen.getByRole('tab', { name: /Job Analyzer/ })
    const coverTab = screen.getByRole('tab', { name: /Cover Letter/ })
    const outreachTab = screen.getByRole('tab', { name: /Outreach Kit/ })

    expect(builderTab).toHaveAttribute('aria-selected', 'true')
    expect(builderTab).not.toHaveAttribute('aria-controls')
    expect(screen.getByRole('tabpanel', { name: /Resume Builder/ })).toBeVisible()
    expect(screen.getByRole('link', { name: 'Open Resume Builder' })).toHaveAttribute('href', '/resume-editor/new')

    fireEvent.keyDown(builderTab, { key: 'ArrowRight' })
    expect(analyzerTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel', { name: /Job Analyzer/ })).toBeVisible()

    fireEvent.keyDown(analyzerTab, { key: 'End' })
    expect(outreachTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('link', { name: 'Draft outreach kit' })).toHaveAttribute('href', '/outreach')

    fireEvent.click(coverTab)
    expect(coverTab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('link', { name: 'Write a cover letter' })).toHaveAttribute('href', '/cover-letter')
  })

  it('shows recent resumes and reports side-by-side with honest semantic score tones and Improve links', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    api.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Doe', display_name: 'Java backend projects', updated_at: '2026-08-01T00:00:00Z' },
      { id: 'resume-2', full_name: 'Jane Doe', display_name: 'React frontend projects', updated_at: '2026-08-01T00:00:00Z' },
    ])
    api.getOwnedReports.mockResolvedValue([
      {
        id: 'report-1',
        created_at: '2026-08-01T00:00:00Z',
        candidate_name: 'Jane Doe',
        target_role: 'Backend Engineer',
        target_company: 'Stripe',
        overall_match: 82,
      },
      {
        id: 'report-2',
        created_at: '2026-08-01T00:00:00Z',
        candidate_name: 'Jane Doe',
        target_role: 'Critical Environment Technician',
        target_company: 'Microsoft',
        overall_match: 22,
      },
    ])

    renderPage()

    expect(await screen.findByRole('heading', { name: 'Java backend projects' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'React frontend projects' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Continue editing Java backend projects/ })).toHaveAttribute('href', '/resume/resume-1')
    expect(screen.getByRole('link', { name: /Continue editing React frontend projects/ })).toHaveAttribute('href', '/resume/resume-2')

    const highBadge = screen.getByText('82% match')
    const lowBadge = screen.getByText('22% match')
    expect(highBadge).toHaveClass('text-emerald-700')
    expect(lowBadge).toHaveClass('text-rose-700')

    expect(screen.getByRole('link', { name: 'Report for Backend Engineer' })).toHaveAttribute('href', '/report/report-1')
    expect(screen.getByRole('link', { name: 'Improve resume for Backend Engineer' })).toHaveAttribute('href', '/report/report-1/resume')
    expect(screen.getByRole('link', { name: 'Improve resume for Critical Environment Technician' })).toHaveAttribute('href', '/report/report-2/resume')
  })

  it('shows a recoverable workspace error', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    api.getManualResumes.mockRejectedValueOnce(new Error('Workspace unavailable.'))

    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Workspace unavailable.')
    api.getManualResumes.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(api.getManualResumes).toHaveBeenCalledTimes(2))
  })

  it('shows navigating state when clicking Analyze against a job for signed-in user', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    const analyzeLink = await screen.findByRole('link', { name: 'Analyze against a job' })
    fireEvent.click(analyzeLink)

    expect(screen.getByText('Opening Analyzer...')).toBeInTheDocument()
    expect(analyzeLink).toHaveAttribute('aria-busy', 'true')
  })
})
