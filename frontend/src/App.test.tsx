import type { ReactNode } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import * as api from './api/client'

const auth = vi.hoisted(() => ({
  user: null as { id: string } | null,
  status: { sign_in_available: true, resume_editor_available: true, cover_letter_available: true },
  loading: false,
}))
vi.mock('./auth/AuthContext', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => auth,
}))
vi.mock('./components/FeedbackWidget', () => ({ default: () => null }))

const scrollIntoView = vi.fn()
const previousScroll = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
let reducedMotion = false

beforeEach(() => {
  reducedMotion = false
  auth.user = null
  scrollIntoView.mockClear()
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 1 })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }))
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  if (previousScroll) Object.defineProperty(Element.prototype, 'scrollIntoView', previousScroll)
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

describe('Public anchor navigation', () => {
  it('returns to a builder section when the same hash link is chosen again', () => {
    render(<MemoryRouter initialEntries={['/resume-builder']}><App /></MemoryRouter>)
    expect(scrollIntoView).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Need a cover letter?' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('link', { name: 'Need a cover letter?' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth', block: 'start' })
  })

  it('honors reduced motion when opening a linked section', () => {
    reducedMotion = true
    render(<MemoryRouter initialEntries={['/resume-builder#cover-letter']}><App /></MemoryRouter>)
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
  })
})

describe('Analyzer navigation', () => {
  it.each([false, true])('replaces a bookmarked analyzer fragment and preserves Back and Forward (signed in: %s)', async (signedIn) => {
    if (signedIn) {
      auth.user = { id: 'owner-1' }
      vi.spyOn(api, 'getCareerVault').mockResolvedValue({ raw_content: '', updated_at: null })
    }
    const router = createMemoryRouter([{ path: '*', element: <App /> }], {
      initialEntries: ['/resume-builder', '/?role=backend#analyze'],
    })
    render(<RouterProvider router={router} />)

    const heading = signedIn ? 'Analyze your resume' : 'Sign in to analyze your resume'
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeVisible()
    expect(router.state.location).toMatchObject({ pathname: '/analyze', search: '?role=backend', hash: '' })
    await act(() => router.navigate(-1))
    expect(router.state.location.pathname).toBe('/resume-builder')
    await act(() => router.navigate(1))
    expect(router.state.location).toMatchObject({ pathname: '/analyze', search: '?role=backend', hash: '' })
  })

  it('opens the analyzer sign-in gate directly from 404 recovery', async () => {
    const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: ['/unknown-page'] })
    render(<RouterProvider router={router} />)
    const link = screen.getByRole('link', { name: 'Analyze a resume' })
    expect(link).toHaveAttribute('href', '/analyze')
    fireEvent.click(link)
    expect(await screen.findByRole('heading', { name: 'Sign in to analyze your resume' })).toBeVisible()
    await act(() => router.navigate(-1))
    expect(screen.getByRole('heading', { name: 'This page does not exist' })).toBeVisible()
  })
})

describe('Shared report navigation', () => {
  it.each(['/share', '/showcase'])('leaves %s for home and reopens the report with Back', async (alias) => {
    vi.spyOn(api, 'getSharedReport').mockRejectedValue(new Error('Report expired'))
    const router = createMemoryRouter([{ path: '*', element: <App /> }], {
      initialEntries: [`${alias}/expired-token`],
    })
    render(<RouterProvider router={router} />)

    fireEvent.click(await screen.findByRole('link', { name: 'Explore TryResumeIQ' }))
    expect(await screen.findByRole('heading', { name: 'Get past the ATS. Land the interview.' })).toBeInTheDocument()
    await act(() => router.navigate(-1))
    expect(await screen.findByRole('heading', { name: 'Shared report unavailable' })).toBeInTheDocument()
  })
})
