import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ReportsPage from './ReportsPage'

const api = vi.hoisted(() => ({ getOwnedReports: vi.fn() }))
const auth = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  status: { sign_in_available: true, enforcement_mode: 'observe' as const, resume_editor_available: true },
  loading: false,
  signIn: vi.fn(),
}))

vi.mock('../api/client', () => api)
vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))

function renderPage() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ReportsPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = { id: 'user-1' }
  api.getOwnedReports.mockResolvedValue([])
})

describe('ReportsPage', () => {
  it('announces loading while reports are being fetched', () => {
    api.getOwnedReports.mockReturnValue(new Promise(() => undefined))
    renderPage()

    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true')
  })

  it('shows an empty state when there are no reports', async () => {
    renderPage()

    expect(await screen.findByRole('heading', { name: 'No reports yet' })).toBeInTheDocument()
  })

  it('renders role-first report rows and actions', async () => {
    api.getOwnedReports.mockResolvedValue([{
      id: 'report-1',
      created_at: '2026-08-01T00:00:00Z',
      target_role: 'Backend Engineer',
      target_company: 'Example Corp',
      overall_match: 82,
    }])
    renderPage()

    expect(await screen.findByText('Backend Engineer')).toBeInTheDocument()
    expect(screen.getByText('82% match')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Improve resume' })).toHaveAttribute('href', '/report/report-1/resume')
    expect(screen.getByRole('link', { name: 'Open Backend Engineer' })).toHaveAttribute('href', '/report/report-1')
  })

  it('retries after a load failure', async () => {
    api.getOwnedReports.mockRejectedValueOnce(new Error('Reports unavailable.'))
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('Reports unavailable.')
    api.getOwnedReports.mockResolvedValue([])
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => expect(api.getOwnedReports).toHaveBeenCalledTimes(2))
    expect(await screen.findByRole('heading', { name: 'No reports yet' })).toBeInTheDocument()
  })

  it('offers sign-in when opened as a guest', () => {
    auth.user = null
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Sign in to view reports' }))
    expect(auth.signIn).toHaveBeenCalledWith('/reports')
  })
})