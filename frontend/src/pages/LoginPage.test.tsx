import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import LoginPage from './LoginPage'

const mocks = vi.hoisted(() => ({ signIn: vi.fn() }))
const auth = vi.hoisted(() => ({
  user: null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
    resume_editor_available: true,
  },
  loading: false,
  signIn: mocks.signIn,
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))

function renderPage(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/login" element={<LoginPage />} /></Routes>
    </MemoryRouter>,
  )
}

beforeEach(() => vi.clearAllMocks())

describe('LoginPage destination intent', () => {
  it('recognizes a saved resume destination', () => {
    renderPage('/login?next=%2Fresume%2Fresume-1%3Ftab%3Dpreview')

    expect(screen.getByRole('heading', { name: 'Sign in to open this resume' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/resume/resume-1?tab=preview')
  })

  it('recognizes a cover letter destination', () => {
    renderPage('/login?next=%2Fcover-letter')

    expect(screen.getByRole('heading', { name: 'Sign in to write a cover letter' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/cover-letter')
  })

  it('recognizes a reports destination', () => {
    renderPage('/login?next=%2Freports')

    expect(screen.getByRole('heading', { name: 'Sign in to view your reports' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/reports')
  })

  it('recognizes an outreach destination', () => {
    renderPage('/login?next=%2Foutreach')

    expect(screen.getByRole('heading', { name: 'Sign in for recruiter outreach' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/outreach')
  })

  it('recovers the original destination when sign-in fails in this tab', () => {
    sessionStorage.setItem('resumeiq_oidc_destination', '/resume/example?tab=preview#education')
    renderPage('/login?auth_error=sign-in-failed&auth_reason=state')
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/resume/example?tab=preview#education')
    sessionStorage.clear()
  })

  it('breaks recursive login return paths', () => {
    renderPage('/login?next=%2Flogin%3Fnext%3D%252Freports')

    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/')
  })
})