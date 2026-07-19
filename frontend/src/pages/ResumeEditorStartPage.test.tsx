import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ResumeEditorStartPage from './ResumeEditorStartPage'

const mocks = vi.hoisted(() => ({ getOwnedReports: vi.fn(), signIn: vi.fn() }))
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
vi.mock('../api/client', () => ({ getOwnedReports: mocks.getOwnedReports }))

function renderPage() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ResumeEditorStartPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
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

    expect(await screen.findByRole('heading', { name: 'Choose a report to improve' })).toBeInTheDocument()
    expect(await screen.findByText('Backend Engineer')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Improve resume' })).toHaveAttribute('href', '/report/report-1/resume')
    expect(screen.getByRole('link', { name: 'View report' })).toHaveAttribute('href', '/report/report-1')
  })

  it('offers secure sign-in when opened without an account', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Sign in to improve your resume' })).toBeInTheDocument()
    screen.getByRole('button', { name: 'Continue securely' }).click()
    expect(mocks.signIn).toHaveBeenCalledWith('/resume-editor')
  })
})