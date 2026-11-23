import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AnalyzePage from './AnalyzePage'

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  user: null as { id: string; display_name?: string } | null,
  loading: false,
  signIn: mocks.signIn,
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../components/AnalyzeForm', () => ({
  default: () => <div>Analyze form mock</div>,
}))

function renderPage(initialEntry = '/analyze') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/analyze" element={<AnalyzePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('AnalyzePage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.user = null
    auth.loading = false
  })

  it('prompts signed-out visitors to sign in and links to the free resume builder', () => {
    renderPage('/analyze?role=backend')

    expect(screen.getByRole('heading', { name: 'Sign in to analyze your resume' })).toBeInTheDocument()
    expect(screen.queryByText('Analyze form mock')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Build one free from scratch' })).toHaveAttribute('href', '/resume-editor/guest')

    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/analyze?role=backend')
  })

  it('shows a loading indicator while checking auth state', () => {
    auth.loading = true
    renderPage()

    expect(screen.queryByRole('heading', { name: 'Sign in to analyze your resume' })).not.toBeInTheDocument()
    expect(screen.queryByText('Analyze form mock')).not.toBeInTheDocument()
  })

  it('renders the analyze form for signed-in users', () => {
    auth.user = { id: 'user-1', display_name: 'Jane Doe' }
    renderPage()

    expect(screen.getByRole('heading', { name: 'Analyze your resume' })).toBeInTheDocument()
    expect(screen.getByText('Analyze form mock')).toBeInTheDocument()
  })
})
