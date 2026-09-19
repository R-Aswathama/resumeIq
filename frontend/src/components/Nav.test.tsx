import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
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
    <MemoryRouter initialEntries={[path]}>
      <Nav />
      <LocationProbe />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.logout.mockResolvedValue(undefined)
  auth.user = null
  auth.loading = false
  auth.status.resume_editor_available = true
})

describe('Nav', () => {
  it('does not offer a recursive sign-in action on the login page', () => {
    auth.user = null
    renderNav('/login?next=%2Fresume-editor')

    expect(screen.getByRole('link', { name: 'Resume builder' })).toHaveAttribute('href', '/resume-builder')
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('uses workspace language after sign-in', () => {
    auth.user = { id: 'user-1' }
    renderNav('/resume-editor')

    expect(screen.getByRole('link', { name: 'My resumes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByRole('link', { name: 'My reports' })).toHaveLength(2)
    expect(screen.getAllByRole('link', { name: 'My reports' })[0]).toHaveAttribute('href', '/reports')
  })

  it('keeps public discovery independent of account loading and editor availability', () => {
    auth.loading = true
    auth.status.resume_editor_available = false
    renderNav('/')

    expect(screen.getByRole('link', { name: 'Resume builder' })).toHaveAttribute('href', '/resume-builder')
    expect(screen.getByRole('link', { name: 'Resume checker' })).toHaveAttribute('href', '/#analyze')
    expect(screen.getByRole('link', { name: 'All tools' })).toHaveAttribute('href', '/#resume-toolkit')
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })

  it('opens an accessible mobile menu and restores focus on Escape', () => {
    renderNav('/')
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    const menu = screen.getByRole('navigation', { name: 'Mobile product navigation' })
    expect(within(menu).getByRole('link', { name: 'Resume builder' })).toHaveAttribute('href', '/resume-builder')
    expect(within(menu).getByRole('link', { name: 'All tools' })).toHaveAttribute('href', '/#resume-toolkit')
    expect(screen.getByRole('button', { name: 'Close navigation' })).toHaveAttribute('aria-expanded', 'true')
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('navigation', { name: 'Mobile product navigation' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveFocus()
  })

  it('closes the mobile menu after choosing a destination', async () => {
    renderNav('/')
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Mobile product navigation' })).getByRole('link', { name: 'Resume builder' }))
    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/resume-builder'))
    expect(screen.queryByRole('navigation', { name: 'Mobile product navigation' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Resume builder' })).toHaveAttribute('aria-current', 'page')
  })

  it('makes the complete toolkit reachable through the mobile menu', () => {
    renderNav('/')
    fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }))
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Mobile product navigation' })).getByRole('link', { name: 'All tools' }))
    expect(screen.queryByRole('navigation', { name: 'Mobile product navigation' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'All tools' })).toHaveAttribute('aria-current', 'page')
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