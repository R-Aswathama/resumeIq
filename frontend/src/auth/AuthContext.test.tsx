import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { AuthProvider, useAuth } from './AuthContext'
import { editorHandoffStorage, getAnalysisJdContext, saveAnalysisJdContext } from '../analysisJdStorage'

const api = vi.hoisted(() => ({
  getAuthStatus: vi.fn().mockResolvedValue({ sign_in_available: true }),
  getCurrentUser: vi.fn(),
  signOut: vi.fn(),
  deleteAccount: vi.fn(),
  beginSignIn: vi.fn(),
}))
vi.mock('../api/client', () => api)

function Session() {
  const { user, refresh, logout, deleteAccount, sessionCheckFailed } = useAuth()
  return <>
    {sessionCheckFailed && <p role="alert">Session unavailable</p>}
    <output>{user?.id ?? 'Signed out'}</output>
    <button onClick={refresh}>Refresh</button>
    <button onClick={logout}>Sign out</button>
    <button onClick={deleteAccount}>Delete account</button>
  </>
}

beforeEach(() => {
  sessionStorage.clear()
  api.getCurrentUser.mockResolvedValue({ id: 'first' })
})

it.each(['Refresh', 'Sign out', 'Delete account'])('removes private document data on %s and preserves the guest draft handoff', async action => {
  render(<AuthProvider><Session /></AuthProvider>)
  await screen.findByText('first')
  saveAnalysisJdContext('first', 'report', 'older', { jdText: 'First vacancy' })
  editorHandoffStorage('first', 'report', 'older').setItem('guidance', 'First guidance')
  sessionStorage.setItem('resumeEditor_pendingDraft', 'Guest draft')
  api.getCurrentUser.mockResolvedValue({ id: 'second' })
  fireEvent.click(screen.getByRole('button', { name: action }))
  await screen.findByText(action === 'Refresh' ? 'second' : 'Signed out')
  expect(getAnalysisJdContext('first', 'report', 'older')).toBeNull()
  expect(editorHandoffStorage('first', 'report', 'older').getItem('guidance')).toBeNull()
  expect(sessionStorage.getItem('resumeEditor_pendingDraft')).toBe('Guest draft')
})

it.each(['getAuthStatus', 'getCurrentUser'] as const)('recovers when %s is temporarily unavailable', async endpoint => {
  api[endpoint].mockRejectedValueOnce(new Error('Offline'))
  render(<AuthProvider><Session /></AuthProvider>)
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByText('first')
  expect(screen.queryByRole('alert')).toBeNull()
})

it('keeps the last confirmed session on a failed refresh and ignores a stale failure after logout', async () => {
  render(<AuthProvider><Session /></AuthProvider>)
  await screen.findByText('first')
  saveAnalysisJdContext('first', 'report', 'older', { jdText: 'First vacancy' })
  api.getCurrentUser.mockRejectedValueOnce(new Error('Offline'))
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  await screen.findByRole('alert')
  expect(screen.getByText('first')).toBeVisible()
  expect(getAnalysisJdContext('first', 'report', 'older')?.jdText).toBe('First vacancy')

  let reject!: (error: Error) => void
  api.getAuthStatus.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
  fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
  fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
  await screen.findByText('Signed out')
  await act(() => reject(new Error('Offline')))
  expect(screen.queryByRole('alert')).toBeNull()
})
