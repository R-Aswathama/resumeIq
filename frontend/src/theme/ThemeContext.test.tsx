import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ThemeProvider, useTheme } from './ThemeContext'

function TestConsumer() {
  const { theme, isDark, setTheme, toggleTheme } = useTheme()
  return (
    <div>
      <span data-testid="theme">{theme}</span>
      <span data-testid="is-dark">{String(isDark)}</span>
      <button type="button" onClick={() => setTheme('dark')}>
        Set Dark
      </button>
      <button type="button" onClick={() => setTheme('light')}>
        Set Light
      </button>
      <button type="button" onClick={() => setTheme('system')}>
        Set System
      </button>
      <button type="button" onClick={toggleTheme}>
        Toggle
      </button>
    </div>
  )
}

describe('ThemeContext', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.style.colorScheme = ''
  })

  afterEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.style.colorScheme = ''
  })

  it('defaults to light theme when no preference is stored', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    )

    expect(screen.getByTestId('theme').textContent).toBe('light')
    expect(screen.getByTestId('is-dark').textContent).toBe('false')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe('light')
  })

  it('allows switching to dark theme and updates storage and classes', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    )

    act(() => {
      screen.getByText('Set Dark').click()
    })

    expect(screen.getByTestId('theme').textContent).toBe('dark')
    expect(screen.getByTestId('is-dark').textContent).toBe('true')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.style.colorScheme).toBe('dark')
    expect(localStorage.getItem('theme')).toBe('dark')
  })

  it('allows switching back to light theme', () => {
    localStorage.setItem('theme', 'dark')
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    )

    act(() => {
      screen.getByText('Set Light').click()
    })

    expect(screen.getByTestId('theme').textContent).toBe('light')
    expect(screen.getByTestId('is-dark').textContent).toBe('false')
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.style.colorScheme).toBe('light')
    expect(localStorage.getItem('theme')).toBe('light')
  })

  it('stores system preference when switching to system theme', () => {
    localStorage.setItem('theme', 'dark')
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    )

    act(() => {
      screen.getByText('Set System').click()
    })

    expect(screen.getByTestId('theme').textContent).toBe('system')
    expect(localStorage.getItem('theme')).toBe('system')
  })

  it('toggles theme back and forth', () => {
    render(
      <ThemeProvider>
        <TestConsumer />
      </ThemeProvider>,
    )

    act(() => {
      screen.getByText('Toggle').click()
    })
    expect(screen.getByTestId('theme').textContent).toBe('dark')
    expect(screen.getByTestId('is-dark').textContent).toBe('true')

    act(() => {
      screen.getByText('Toggle').click()
    })
    expect(screen.getByTestId('theme').textContent).toBe('light')
    expect(screen.getByTestId('is-dark').textContent).toBe('false')
  })

  it('provides safe fallback defaults outside of ThemeProvider without crashing', () => {
    render(<TestConsumer />)
    expect(screen.getByTestId('theme').textContent).toBe('light')
    expect(screen.getByTestId('is-dark').textContent).toBe('false')
  })
})
