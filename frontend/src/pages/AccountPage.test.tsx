import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import AccountPage from './AccountPage'

const feedback = vi.hoisted(() => ({ requestFeedback: vi.fn() }))
const auth = vi.hoisted(() => ({
  user: { id: 'user-1', email: 'jane@example.com', display_name: 'Jane Doe' } as { id: string; email?: string | null; display_name?: string | null } | null,
  status: { sign_in_available: true, enforcement_mode: 'observe' as const, resume_editor_available: true },
  loading: false,
  signIn: vi.fn(),
  deleteAccount: vi.fn(),
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../components/FeedbackWidget', () => feedback)

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/account']}>
      <AccountPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  auth.user = { id: 'user-1', email: 'jane@example.com', display_name: 'Jane Doe' }
  auth.deleteAccount.mockResolvedValue(undefined)
})

describe('AccountPage', () => {
  it('shows profile, workspace links, private-data summary, and a separated danger zone', () => {
    renderPage()

    expect(screen.getByRole('heading', { name: 'Account profile' })).toBeInTheDocument()
    expect(screen.getByText('Jane Doe')).toBeInTheDocument()
    expect(screen.getByText('jane@example.com')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Workspace/ })).toHaveAttribute('href', '/resume-editor')
    expect(screen.getByRole('link', { name: /My reports/ })).toHaveAttribute('href', '/reports')
    expect(screen.getByRole('heading', { name: 'Your private data' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Delete your account' })).toBeInTheDocument()
  })

  it('opens support through the existing feedback flow', () => {
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'Ask for help' }))
    expect(feedback.requestFeedback).toHaveBeenCalledWith('other')
  })

  it('requires confirmation before deleting the account', async () => {
    renderPage()

    const deleteButton = screen.getByRole('button', { name: 'Delete account' })
    expect(deleteButton).toBeDisabled()
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(deleteButton)
    await waitFor(() => expect(auth.deleteAccount).toHaveBeenCalledOnce())
  })

  it('announces an account deletion failure', async () => {
    auth.deleteAccount.mockRejectedValueOnce(new Error('Deletion unavailable.'))
    renderPage()

    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Delete account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Deletion unavailable.')
    expect(screen.getByRole('button', { name: 'Delete account' })).toBeEnabled()
  })

  it('offers sign-in to guests and only shows Light and Dark appearance modes', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('button', { name: 'Light' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dark' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'System' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(auth.signIn).toHaveBeenCalledWith('/account')
  })
})