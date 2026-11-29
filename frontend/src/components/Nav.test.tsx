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
    cover_letter_available: true,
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
  auth.status.cover_letter_available = true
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

    expect(screen.getAllByRole('link', { name: 'Workspace' })[0]).toHaveAttribute('aria-current', 'page')
    expect(screen.queryByRole('link', { name: 'My reports' })).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Career Vault' })[0]).toHaveAttribute('href', '/vault')
  })

  it('lets guests discover both writing tools and marks the current studio', () => {
    auth.user = null
    renderNav('/')
    const trigger = screen.getByRole('button', { name: 'Tools' })
    fireEvent.click(trigger)
    expect(screen.getByRole('link', { name: 'Cover letter' })).toHaveAttribute('href', '/cover-letter')
    fireEvent.click(screen.getByRole('link', { name: 'Recruiter outreach' }))
    expect(screen.getByTestId('location')).toHaveTextContent('/outreach')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(trigger)
    const current = screen.getByRole('link', { name: 'Recruiter outreach' })
    expect(current).toHaveAttribute('aria-current', 'page')
    fireEvent.keyDown(current, { key: 'Escape' })
    expect(trigger).toHaveFocus()
  })

  it('carries the selected document across studios without forwarding job text', () => {
    auth.user = { id: 'owner' }
    renderNav('/cover-letter?resumeId=draft-1&jdText=private')
    fireEvent.click(screen.getByRole('button', { name: 'Tools' }))
    expect(screen.getByRole('link', { name: 'Recruiter outreach' })).toHaveAttribute('href', '/outreach?resumeId=draft-1')
  })

  it('omits Tools when writing studios are disabled', () => {
    auth.status.cover_letter_available = false
    renderNav('/')
    expect(screen.queryByRole('button', { name: 'Tools' })).not.toBeInTheDocument()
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

  it('opens the signed-in workspace directly from the brand link', () => {
    auth.user = { id: 'owner' }
    renderNav('/dashboard')
    expect(screen.getByRole('link', { name: 'Workspace' })).toHaveAttribute('href', '/dashboard?view=all')
    expect(screen.getByRole('link', { name: 'Workspace' })).not.toHaveAttribute('aria-current')
    expect(screen.getByRole('link', { name: 'TryResumeIQ Home' })).toHaveAttribute('href', '/dashboard')
  })
})
