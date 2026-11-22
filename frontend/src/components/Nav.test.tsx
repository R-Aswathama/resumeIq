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
vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client')
  return {
    ...actual,
    getCareerVault: vi.fn().mockResolvedValue({
      id: 'vault-1',
      user_id: 'user-1',
      raw_content: 'Led analytics pipeline optimization.',
      updated_at: '2026-10-09T10:00:00Z',
    }),
  }
})

function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>
}

function renderNav(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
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

    expect(screen.getByRole('link', { name: 'Create resume' })).toHaveAttribute('href', '/resume-editor/guest')
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('uses workspace language after sign-in', () => {
    auth.user = { id: 'user-1' }
    renderNav('/resume-editor')

    expect(screen.getAllByRole('link', { name: 'Dashboard' })[0]).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('link', { name: 'My reports' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Career Vault' })[0]).toBeInTheDocument()
  })

  it('hides outreach navigation when visitor is signed out', () => {
    auth.user = null
    renderNav('/')

    expect(screen.queryByRole('link', { name: 'Outreach' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Recruiter outreach' })).not.toBeInTheDocument()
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
    expect(screen.getAllByRole('button', { name: 'Career Vault' })[1]).toHaveClass('min-h-11')
    expect(screen.getAllByRole('link', { name: 'Dashboard' })[1]).toHaveClass('min-h-11')
    expect(screen.getAllByRole('link', { name: 'Account' })[1]).toHaveClass('min-h-11')
  })

  it('opens and closes Career Vault modal when Career Vault button is clicked', async () => {
    auth.user = { id: 'user-1' }
    renderNav('/reports')

    const vaultBtn = screen.getAllByRole('button', { name: 'Career Vault' })[0]
    expect(vaultBtn).toBeInTheDocument()

    fireEvent.click(vaultBtn)

    expect(await screen.findByText(/Career Vault: Master History & Brag Sheet/)).toBeInTheDocument()

    const closeBtn = screen.getAllByRole('button', { name: 'Close' })[0]
    fireEvent.click(closeBtn)

    await waitFor(() => {
      expect(screen.queryByText(/Career Vault: Master History & Brag Sheet/)).not.toBeInTheDocument()
    })
  })

  it('renders a live status indicator dot on Career Vault button reflecting populated vs empty Vault', async () => {
    auth.user = { id: 'user-1' }
    renderNav('/reports')

    const vaultBtn = screen.getAllByRole('button', { name: 'Career Vault' })[0]
    await waitFor(() => {
      expect(vaultBtn.querySelector('.bg-emerald-500')).toBeInTheDocument()
    })

    window.dispatchEvent(
      new CustomEvent('tryresumeiq:vault-updated', {
        detail: { raw_content: '', hasContent: false, updated_at: null },
      }),
    )

    await waitFor(() => {
      expect(vaultBtn.querySelector('.bg-amber-500')).toBeInTheDocument()
    })
  })
})