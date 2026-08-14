import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import Nav from './Nav'

const auth = vi.hoisted(() => ({
  user: null as { id: string } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
  },
  loading: false,
  logout: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>
}

function renderNav(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Nav />
      <LocationProbe />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.logout.mockResolvedValue(undefined)
})

describe('Nav', () => {
  it('does not offer a recursive sign-in action on the login page', () => {
    auth.user = null
    renderNav('/login?next=%2Fresume-editor')

    expect(screen.getByRole('link', { name: 'Resume builder' })).toHaveAttribute('href', '/login?next=%2Fresume-editor')
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('uses workspace language after sign-in', () => {
    auth.user = { id: 'user-1' }
    renderNav('/resume-editor')

    expect(screen.getByRole('link', { name: 'My resumes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByRole('link', { name: 'My reports' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'My reports' })[0]).toHaveAttribute('href', '/reports')
  })

  it('replaces a private route with home after sign-out', async () => {
    auth.user = { id: 'user-1' }
    renderNav('/report/private-report')

    fireEvent.click(screen.getAllByRole('button', { name: 'Sign out' })[0])

    await waitFor(() => expect(auth.logout).toHaveBeenCalledOnce())
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/'))
  })

  it('stays on the current route and shows an error when sign-out fails', async () => {
    auth.user = { id: 'user-1' }
    auth.logout.mockRejectedValueOnce(new Error('Could not sign out.'))
    renderNav('/reports')

    fireEvent.click(screen.getAllByRole('button', { name: 'Sign out' })[0])

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not sign out.')
    expect(screen.getByTestId('location')).toHaveTextContent('/reports')
  })

  it('keeps 44px touch targets in the mobile account menu', () => {
    auth.user = { id: 'user-1' }
    renderNav('/reports')

    expect(screen.getByLabelText('Account menu')).toHaveClass('h-11', 'w-11')

    expect(screen.getAllByRole('button', { name: 'Sign out' })[1]).toHaveClass('min-h-11')
    expect(screen.getAllByRole('link', { name: 'My reports' })[1]).toHaveClass('min-h-11')
    expect(screen.getAllByRole('link', { name: 'Account' })[1]).toHaveClass('min-h-11')
  })
})