import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import HomePage from './HomePage'

const auth = vi.hoisted(() => ({
  user: null as { id: string; display_name?: string | null } | null,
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

    expect(screen.getByRole('heading', { name: 'Know what to improve before you apply.' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'One report, four useful outcomes' })).toBeInTheDocument()
    expect(screen.getByText('Guest data not retained')).toBeInTheDocument()
    expect(screen.queryByText('5 company profiles')).not.toBeInTheDocument()
    expect(screen.getByText('CONTROLLED RESUME TEMPLATE')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Build with a clear, conventional structure.' })).toBeInTheDocument()
    expect(screen.getByText(/single-column layout/)).toBeInTheDocument()
    expect(screen.getByText(/without promising compatibility/)).toBeInTheDocument()
    expect(screen.getByText('Standard structure')).toBeInTheDocument()
    expect(screen.getByText('Exact PDF preview')).toBeInTheDocument()
    const featureCta = screen.getByRole('link', { name: /Use the controlled template/ })
    expect(featureCta).toHaveAttribute('href', '/login?next=%2Fresume-editor')
  })

  it('sends signed-in users to the report chooser', () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(screen.getByRole('heading', { name: 'Welcome back, Jane.' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Open my resumes/ })).toHaveAttribute('href', '/resume-editor')
    expect(screen.getByRole('link', { name: 'View reports' })).toHaveAttribute('href', '/reports')
    expect(screen.queryByRole('heading', { name: 'Build with a clear, conventional structure.' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'One report, four useful outcomes' })).not.toBeInTheDocument()
  })
})
