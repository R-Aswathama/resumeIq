import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import HomePage from './HomePage'
import type { AuthStatus } from '../api/client'

const auth = vi.hoisted((): {
  user: { id: string; display_name?: string | null } | null
  status: AuthStatus | null
  loading: boolean
} => ({
  user: null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
    cover_letter_available: false,
  },
  loading: false,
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
    auth.loading = false
    auth.status = { sign_in_available: true, enforcement_mode: 'observe', resume_editor_available: true, cover_letter_available: false }
  })

  it('shows signed-out visitors the guest resume builder', () => {
    auth.user = null
    renderPage()

    const hero = screen.getByRole('region', { name: 'Build a resume for your next opportunity.' })
    expect(within(hero).getByRole('link', { name: 'Build my resume' })).toHaveAttribute('href', '/resume-editor/guest?start=scratch')
    expect(within(hero).getByRole('link', { name: 'Check against a job' })).toHaveAttribute('href', '/#analyze')
    expect(within(hero).getByText(/No resume or job description needed to build/)).toBeInTheDocument()
    expect(within(hero).getByText('No work experience yet?')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'One report, four useful outcomes' })).not.toBeInTheDocument()
    expect(screen.queryByText('5 company profiles')).not.toBeInTheDocument()
    expect(hero.compareDocumentPosition(screen.getByText('Analyze form')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(api.getManualResumes).not.toHaveBeenCalled()
    expect(api.getOwnedReports).not.toHaveBeenCalled()
  })

  it('gives signed-in users a direct new-resume action', async () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(screen.getByRole('heading', { name: 'Welcome back, Jane.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Create new resume' })).toHaveAttribute('href', '/resume-editor/new')
    expect(screen.getByRole('link', { name: 'My resumes' })).toHaveAttribute('href', '/resume-editor')
    expect(screen.queryByRole('heading', { name: 'Build and download a resume, free, no sign-in required' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'One report, four useful outcomes' })).not.toBeInTheDocument()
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

  it('replaces overlapping guest tool cards with clear build and job-check paths', () => {
    renderPage()

    expect(screen.queryByRole('heading', { name: 'Your resume toolkit' })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Analyze a resume for a job' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Import and edit instead/ })).toHaveAttribute('href', '/resume-editor/guest?start=upload')
    expect(screen.queryByText(/write a cover letter/)).not.toBeInTheDocument()
  })

  it('keeps account-only cover letter messaging behind its rollout flag', () => {
    auth.status = { ...auth.status!, cover_letter_available: true }
    renderPage()
    expect(screen.getByText(/sign in to save your resume, tailor it to a role, and write a cover letter/)).toBeInTheDocument()
  })

  it('keeps builder discovery visible during availability loading, without starting an unavailable tool', () => {
    auth.status = null
    auth.loading = true
    renderPage()
    const hero = screen.getByRole('region', { name: 'Build a resume for your next opportunity.' })
    expect(within(hero).getByRole('button', { name: 'Build my resume' })).toBeDisabled()
    expect(within(hero).getByRole('status')).toHaveTextContent('Checking builder availability')
    expect(within(hero).getByRole('link', { name: 'Check against a job' })).toBeInTheDocument()
  })

  it('explains disabled builder availability and retains the checker', () => {
    auth.status = { ...auth.status!, resume_editor_available: false }
    renderPage()
    const hero = screen.getByRole('region', { name: 'Build a resume for your next opportunity.' })
    expect(within(hero).getByRole('button', { name: 'Build my resume' })).toBeDisabled()
    expect(within(hero).getByRole('status')).toHaveTextContent('temporarily unavailable')
    expect(screen.queryByRole('link', { name: /Import and edit instead/ })).not.toBeInTheDocument()
    expect(screen.getByText('Analyze form')).toBeInTheDocument()
  })

  it('surfaces a failed capability check instead of offering a broken build action', () => {
    auth.status = null
    renderPage()
    const hero = screen.getByRole('region', { name: 'Build a resume for your next opportunity.' })
    expect(within(hero).getByRole('status')).toHaveTextContent('Could not check builder availability')
    expect(within(hero).getByRole('button', { name: 'Build my resume' })).toBeDisabled()
  })

  it('does not offer a hidden editor through an empty signed-in workspace', async () => {
    auth.user = { id: 'user-1' }
    auth.status = { ...auth.status!, resume_editor_available: false }
    renderPage()
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByText('Loading your workspace')).not.toBeInTheDocument())
    expect(screen.queryByRole('link', { name: 'Create new resume' })).not.toBeInTheDocument()
    expect(api.getManualResumes).not.toHaveBeenCalled()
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
