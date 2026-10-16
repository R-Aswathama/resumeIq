import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

vi.mock('./auth/AuthContext', () => ({
  AuthProvider: ({ children }: { children: ReactNode }) => children,
  useAuth: () => ({
    user: null,
    status: { sign_in_available: false, resume_editor_available: true },
    loading: false,
  }),
}))
vi.mock('./pages/HomePage', () => ({
  default: () => <><Link to="/#analyze">Check against a job</Link><section id="analyze">Checker</section></>,
}))
vi.mock('./components/FeedbackWidget', () => ({ default: () => null }))

const scrollIntoView = vi.fn()
const previousScroll = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView')
let reducedMotion = false

beforeEach(() => {
  reducedMotion = false
  scrollIntoView.mockClear()
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scrollIntoView })
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 1 })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }))
})

afterEach(() => {
  vi.unstubAllGlobals()
  if (previousScroll) Object.defineProperty(Element.prototype, 'scrollIntoView', previousScroll)
  else Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
})

describe('Public anchor navigation', () => {
  it('returns to the checker when the same hash link is chosen again', () => {
    render(<MemoryRouter><App /></MemoryRouter>)
    expect(scrollIntoView).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('link', { name: 'Check against a job' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('link', { name: 'Check against a job' }))
    expect(scrollIntoView).toHaveBeenCalledTimes(2)
    expect(scrollIntoView).toHaveBeenLastCalledWith({ behavior: 'smooth', block: 'start' })
  })

  it('honors reduced motion when opening a linked section', () => {
    reducedMotion = true
    render(<MemoryRouter initialEntries={['/#analyze']}><App /></MemoryRouter>)
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' })
  })

  it('recognizes both /showcase/:token and /share/:token routes', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/showcase/token-abc']}>
        <App />
      </MemoryRouter>,
    )
    unmount()
    render(
      <MemoryRouter initialEntries={['/share/token-abc']}>
        <App />
      </MemoryRouter>,
    )
  })
})
