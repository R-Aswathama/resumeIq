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

describe('HomePage resume editor discovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getManualResumes.mockResolvedValue([])
    api.getOwnedReports.mockResolvedValue([])
    auth.user = null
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

  it('gives signed-in users a direct new-resume action', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(await screen.findByRole('heading', { name: /Resume Builder|Build a Resume/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Build a Resume/ })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.getByRole('link', { name: /Analyze Resume/ })).toHaveAttribute('href', '/analyze')
    expect(screen.getByRole('link', { name: /Recruiter Outreach/ })).toHaveAttribute('href', '/outreach')
    expect(screen.queryByRole('heading', { name: 'Get past the ATS. Land the interview.' })).not.toBeInTheDocument()
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalledOnce())
  })

  it('shows scannable recent work without decorative ranking numbers', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    api.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Doe', display_name: "Jane Doe's resume", updated_at: '2026-08-01T00:00:00Z' },
    ])
    api.getOwnedReports.mockResolvedValue([
      {
        id: 'report-1',
        created_at: '2026-08-01T00:00:00Z',
        candidate_name: 'Jane Doe',
        target_role: 'Backend Engineer',
        target_company: 'Example Corp',
        overall_match: 82,
      },
    ])

    renderPage()

    expect(await screen.findByRole('heading', { name: "Jane Doe's resume" })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Backend Engineer' })).toBeInTheDocument()
    expect(screen.getByText('82% match')).toBeInTheDocument()
    expect(screen.getByText('Continue editing')).toBeInTheDocument()
    expect(screen.getByText('Open report')).toBeInTheDocument()
    expect(screen.queryByText('4')).not.toBeInTheDocument()
  })

  it('distinguishes recent resumes by their saved names rather than the candidate name', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    api.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Doe', display_name: 'Java backend projects', updated_at: '2026-08-01T00:00:00Z' },
      { id: 'resume-2', full_name: 'Jane Doe', display_name: 'React frontend projects', updated_at: '2026-08-01T00:00:00Z' },
    ])

    renderPage()

    expect(await screen.findByRole('heading', { name: 'Java backend projects' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'React frontend projects' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: "Jane Doe's resume" })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Java backend projects/ })).toHaveAttribute('href', '/resume/resume-1')
    expect(screen.getByRole('link', { name: /React frontend projects/ })).toHaveAttribute('href', '/resume/resume-2')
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

  it('keeps the signed-out homepage focused on its primary action pillars', () => {
    auth.user = null
    renderPage()

    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.getByRole('link', { name: /Build a Resume/ })).toHaveAttribute('href', '/resume-editor/guest')
    expect(screen.getByRole('link', { name: /Analyze Resume/ })).toHaveAttribute('href', '/analyze')
    expect(screen.getByRole('link', { name: /Write Cover Letter/ })).toHaveAttribute('href', '/cover-letter')
    expect(screen.getByRole('link', { name: /Recruiter Outreach/ })).toHaveAttribute('href', '/outreach')
  })

  it('does not add secondary tools to the focused signed-out homepage', () => {
    auth.user = null
    renderPage()
    expect(screen.getAllByRole('link')).toHaveLength(4)
    expect(screen.queryByRole('link', { name: /Review a resume/ })).not.toBeInTheDocument()
  })

  it('shows signed-in users the toolkit with direct tool links', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(screen.getByRole('heading', { name: 'Your resume toolkit' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Start building/ })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.getByRole('link', { name: /Review a resume/ })).toHaveAttribute('href', '/resume-editor')
    expect(screen.getByRole('link', { name: /Draft outreach kit/ })).toHaveAttribute('href', '/outreach')
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalled())
  })

  it('shows signed-in users the 4 primary action pillars when cover letter is available', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    auth.status.cover_letter_available = true
    api.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Doe', display_name: "Jane's resume", updated_at: '2026-08-01T00:00:00Z' },
    ])
    try {
      renderPage()
      expect(await screen.findByRole('heading', { name: /Resume Builder|Build a Resume/ })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: /Resume Analysis|Analyze Resume/ })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: /Cover Letter|Write a Cover Letter/ })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Recruiter Outreach' })).toBeInTheDocument()
      expect(screen.getByRole('link', { name: /Cover Letter|Write a Cover Letter/ })).toHaveAttribute('href', '/cover-letter')
      expect(screen.getByRole('link', { name: /Recruiter Outreach/ })).toHaveAttribute('href', '/outreach')
    } finally {
      auth.status.cover_letter_available = false
    }
  })

  it('shows liquid shimmer loading state when clicking guest build resume action', () => {
    auth.user = null
    renderPage()

    const buildLink = screen.getByRole('link', { name: /Resume Builder|Build a Resume/ })
    expect(screen.getByText('Build Resume')).toBeInTheDocument()

    fireEvent.click(buildLink)

    expect(screen.getByText('Opening Resume Builder...')).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(buildLink).toHaveAttribute('aria-busy', 'true')
    expect(buildLink).toHaveClass('pointer-events-none')
  })

  it('shows liquid shimmer loading state when clicking analyze resume action for signed-in user', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    const analyzeLink = await screen.findByRole('link', { name: /Resume Analysis|Analyze Resume/ })
    expect(screen.getByText('Analyze Resume')).toBeInTheDocument()

    fireEvent.click(analyzeLink)

    expect(screen.getByText('Opening Analyzer...')).toBeInTheDocument()
    expect(analyzeLink).toHaveAttribute('aria-busy', 'true')
  })
})

