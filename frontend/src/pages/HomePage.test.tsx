import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import HomePage from './HomePage'

const auth = vi.hoisted(() => ({
  user: null as { id: string } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
  },
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../components/AnalyzeForm', () => ({ default: () => <div>Analyze form</div> }))

function renderPage() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <HomePage />
    </MemoryRouter>,
  )
}

describe('HomePage resume editor discovery', () => {
  it('shows signed-out visitors a prominent editor feature and sign-in path', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Turn your readiness report into a stronger resume.' })).toBeInTheDocument()
    const heroCta = screen.getByRole('link', { name: /Improve my resume/ })
    const featureCta = screen.getByRole('link', { name: /Sign in to use Resume Editor/ })
    expect(heroCta).toHaveAttribute('href', '/login?next=%2Fresume-editor')
    expect(featureCta).toHaveAttribute('href', '/login?next=%2Fresume-editor')
  })

  it('sends signed-in users to the report chooser', () => {
    auth.user = { id: 'user-1' }
    renderPage()

    expect(screen.getByRole('link', { name: /Improve my resume/ })).toHaveAttribute('href', '/resume-editor')
    expect(screen.getByRole('link', { name: /Choose a report to improve/ })).toHaveAttribute('href', '/resume-editor')
  })
})
