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
      raw_content: 'Led analytics pipeline optimization.',
      updated_at: '2026-10-09T10:00:00Z',
      records: [],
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

  it('uses workspace language after sign-in and links to Career Vault page', () => {
    auth.user = { id: 'user-1' }
    renderNav('/resume-editor')

    expect(screen.getAllByRole('link', { name: 'Dashboard' })[0]).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('link', { name: 'My reports' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Career Vault' })[0]).toHaveAttribute('href', '/vault')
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

  it('opens mobile navigation, closes it with Escape, and restores focus', () => {
    auth.user = { id: 'user-1' }
    renderNav('/reports')

    const trigger = screen.getByRole('button', { name: 'Menu' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')

    const account = screen.getByRole('link', { name: 'Account' })
    account.focus()
    fireEvent.keyDown(account, { key: 'Escape' })
    expect(trigger).toHaveFocus()
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('lets guests open the builder from the menu and closes it after navigation', () => {
    auth.user = null
    renderNav('/analyze')

    const trigger = screen.getByRole('button', { name: 'Menu' })
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('link', { name: 'Create resume' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/resume-editor/guest')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login?next=%2Fresume-editor%2Fguest')
  })

  it('navigates to /vault when Career Vault link is clicked', async () => {
    auth.user = { id: 'user-1' }
    renderNav('/reports')

    const vaultLink = screen.getAllByRole('link', { name: 'Career Vault' })[0]
    fireEvent.click(vaultLink)

    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent('/vault')
    })
  })

  it('renders a live status indicator dot on Career Vault link reflecting populated vs empty Vault', async () => {
    auth.user = { id: 'user-1' }
    renderNav('/reports')

    const vaultLink = screen.getAllByRole('link', { name: 'Career Vault' })[0]
    await waitFor(() => {
      expect(vaultLink.querySelector('.bg-emerald-500')).toBeInTheDocument()
    })

    window.dispatchEvent(
      new CustomEvent('tryresumeiq:vault-updated', {
        detail: { raw_content: '', hasContent: false, updated_at: null },
      }),
    )

    await waitFor(() => {
      expect(vaultLink.querySelector('.bg-amber-500')).toBeInTheDocument()
    })
  })
})
