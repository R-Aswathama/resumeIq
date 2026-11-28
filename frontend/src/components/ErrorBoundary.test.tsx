import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import ErrorBoundary from './ErrorBoundary'

it('retries a guest render in place and recovers when navigation changes', () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  let broken = true
  function Page() {
    if (broken) throw new Error('render failed')
    return <p>Page ready</p>
  }
  const view = (key: string) => <MemoryRouter>
    <ErrorBoundary resetKey={key} pageName="resume editor" guestEditor signedIn={false} workspace={false}><Page /></ErrorBoundary>
  </MemoryRouter>
  try {
    const { rerender } = render(view('guest'))
    expect(screen.getByRole('alert')).toHaveTextContent('Refreshing can discard guest edits')
    broken = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('Page ready')).toBeVisible()
    broken = true
    rerender(view('guest'))
    expect(screen.getByRole('alert')).toBeVisible()
    broken = false
    rerender(view('home'))
    expect(screen.getByText('Page ready')).toBeVisible()
  } finally {
    log.mockRestore()
  }
})
