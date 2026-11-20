import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import ThemeToggle from './ThemeToggle'
import { ThemeProvider } from '../theme/ThemeContext'

function renderToggle(showLabel = false) {
  return render(
    <ThemeProvider>
      <ThemeToggle showLabel={showLabel} />
    </ThemeProvider>,
  )
}

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.style.colorScheme = ''
  })

  it('renders a direct two-state theme toggle button defaulting to light mode', () => {
    renderToggle()
    const button = screen.getByRole('button', { name: 'Switch to dark mode' })
    expect(button).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-pressed', 'false')
    expect(screen.queryByText('System')).not.toBeInTheDocument()
  })

  it('toggles directly between dark and light mode on click', () => {
    renderToggle()

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('theme')).toBe('dark')

    const toLightButton = screen.getByRole('button', { name: 'Switch to light mode' })
    expect(toLightButton).toHaveAttribute('aria-pressed', 'true')

    fireEvent.click(toLightButton)
    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(localStorage.getItem('theme')).toBe('light')
  })

  it('shows Light or Dark label when showLabel is true', () => {
    renderToggle(true)
    expect(screen.getByText('Light')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Switch to dark mode' }))
    expect(screen.getByText('Dark')).toBeInTheDocument()
  })
})
