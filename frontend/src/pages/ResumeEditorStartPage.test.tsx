import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeEditorStartPage from './ResumeEditorStartPage'

const mocks = vi.hoisted(() => ({
  createManualResume: vi.fn(),
  getManualResumes: vi.fn(),
  getOwnedReports: vi.fn(),
  signIn: vi.fn(),
}))
const auth = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
  },
  loading: false,
  signIn: mocks.signIn,
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../api/client', () => ({
  createManualResume: mocks.createManualResume,
  getManualResumes: mocks.getManualResumes,
  getOwnedReports: mocks.getOwnedReports,
}))

function renderPage() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Routes>
        <Route path="/" element={<ResumeEditorStartPage />} />
        <Route path="/resume/:id" element={<div>Blank resume editor</div>} />
      </Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.getManualResumes.mockResolvedValue([])
  mocks.getOwnedReports.mockResolvedValue([])
})

describe('ResumeEditorStartPage', () => {
  it('lists owned reports with direct editor actions', async () => {
    auth.user = { id: 'user-1' }
    mocks.getOwnedReports.mockResolvedValue([
      {
        id: 'report-1',
        created_at: '2026-07-19T00:00:00Z',
        target_role: 'Backend Engineer',
        target_company: 'Example Corp',
        overall_match: 82,
      },
    ])
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Build or improve your resume' })).toBeInTheDocument()
    expect(screen.getByText(/controlled single-column template/)).toBeInTheDocument()
    expect(screen.getByText(/exact one- or two-page PDF preview/)).toBeInTheDocument()
    expect(await screen.findByText('Backend Engineer')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Improve resume' })).toHaveAttribute('href', '/report/report-1/resume')
    expect(screen.getByRole('link', { name: 'View report' })).toHaveAttribute('href', '/report/report-1')
  })

  it('creates a blank resume and opens the standalone editor', async () => {
    auth.user = { id: 'user-1' }
    mocks.createManualResume.mockResolvedValue({ resume_id: 'resume-1' })
    renderPage()

    const name = await screen.findByLabelText('Full name')
    fireEvent.change(name, { target: { value: 'Jane Candidate' } })
    fireEvent.click(screen.getByRole('button', { name: 'Start blank resume' }))

    await waitFor(() => expect(mocks.createManualResume).toHaveBeenCalledWith('Jane Candidate'))
    expect(await screen.findByText('Blank resume editor')).toBeInTheDocument()
  })

  it('lists saved manual resumes separately from report-backed resumes', async () => {
    auth.user = { id: 'user-1' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'resume-1', full_name: 'Jane Candidate', updated_at: '2026-07-19T00:00:00Z' },
    ])
    renderPage()

    expect(await screen.findByRole('heading', { name: 'Your resumes' })).toBeInTheDocument()
    expect(screen.getByText("Jane Candidate's resume")).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Continue editing' })).toHaveAttribute('href', '/resume/resume-1')
  })

  it('offers secure sign-in when opened without an account', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Sign in to improve your resume' })).toBeInTheDocument()
    expect(screen.getByText(/conventional single-column template/)).toBeInTheDocument()
    screen.getByRole('button', { name: 'Continue to sign in' }).click()
    expect(mocks.signIn).toHaveBeenCalledWith('/resume-editor')
  })

  it('retries after saved work fails to load', async () => {
    auth.user = { id: 'user-1' }
    mocks.getOwnedReports.mockRejectedValueOnce(new Error('Saved work unavailable.'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Saved work unavailable.')
    expect(screen.getByRole('heading', { name: 'Create from scratch' })).toBeInTheDocument()
    mocks.getOwnedReports.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(mocks.getOwnedReports).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  })
})