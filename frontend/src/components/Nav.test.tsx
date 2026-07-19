import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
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

function renderNav(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Nav />
    </MemoryRouter>,
  )
}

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
})