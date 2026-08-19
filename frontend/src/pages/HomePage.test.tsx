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
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <HomePage />
    </MemoryRouter>,
  )
}

describe('HomePage resume editor discovery', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    api.getManualResumes.mockResolvedValue([])
    api.getOwnedReports.mockResolvedValue([])
  })

  it('shows signed-out visitors a prominent editor feature and sign-in path', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Know what to improve before you apply.' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Build and download a resume, free, no sign-in required' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Build my resume/ })).toHaveAttribute('href', '/resume-editor/guest')
    expect(screen.getByRole('heading', { name: 'One report, four useful outcomes' })).toBeInTheDocument()
    expect(screen.getByText('Guest data not retained')).toBeInTheDocument()
    expect(screen.queryByText('5 company profiles')).not.toBeInTheDocument()
    expect(screen.getByText('CONTROLLED RESUME TEMPLATE')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Build with a clear, conventional structure.' })).toBeInTheDocument()
    expect(screen.getByText(/single-column layout/)).toBeInTheDocument()
    expect(screen.getByText(/without promising compatibility/)).toBeInTheDocument()
    expect(screen.getByText('Standard structure')).toBeInTheDocument()
    expect(screen.getByText('Exact PDF preview')).toBeInTheDocument()
    const featureCta = screen.getByRole('link', { name: /Use the controlled template/ })
    expect(featureCta).toHaveAttribute('href', '/login?next=%2Fresume-editor%2Fnew')
  })

  it('gives signed-in users a direct new-resume action', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(screen.getByRole('heading', { name: 'Welcome back, Jane.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create new resume' })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.getByRole('link', { name: 'My resumes' })).toHaveAttribute('href', '/resume-editor')
    expect(screen.queryByRole('heading', { name: 'Build with a clear, conventional structure.' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Build and download a resume, free, no sign-in required' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'One report, four useful outcomes' })).not.toBeInTheDocument()
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalledOnce())
  })

  it('shows scannable recent work without decorative ranking numbers', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    api.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Doe', updated_at: '2026-08-01T00:00:00Z' },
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

  it('shows a recoverable workspace error', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    api.getManualResumes.mockRejectedValueOnce(new Error('Workspace unavailable.'))

    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Workspace unavailable.')
    api.getManualResumes.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(api.getManualResumes).toHaveBeenCalledTimes(2))
  })

  it('surfaces a flag-gated toolkit to signed-out visitors', () => {
    auth.user = null
    auth.status.cover_letter_available = false
    renderPage()

    expect(screen.getByRole('heading', { name: 'Your resume toolkit' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Analyze a resume/ })).toHaveAttribute('href', '#analyze')
    expect(screen.getByRole('link', { name: /Start building/ })).toHaveAttribute('href', '/login?next=%2Fresume-editor%2Fnew')
    expect(screen.getByRole('link', { name: /Tailor a resume/ })).toHaveAttribute('href', '/login?next=%2Fresume-editor')
    expect(screen.queryByRole('link', { name: /Write a cover letter/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Browse templates/ })).not.toBeInTheDocument()
  })

  it('reveals the cover letter tool when its rollout flag is on', () => {
    auth.user = null
    auth.status.cover_letter_available = true
    try {
      renderPage()
      expect(screen.getByRole('link', { name: /Write a cover letter/ })).toHaveAttribute('href', '/login?next=%2Fresume-editor')
    } finally {
      auth.status.cover_letter_available = false
    }
  })

  it('shows signed-in users the toolkit with direct tool links', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(screen.getByRole('heading', { name: 'Your resume toolkit' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Start building/ })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.getByRole('link', { name: /Review a resume/ })).toHaveAttribute('href', '/resume-editor')
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalled())
  })
})
