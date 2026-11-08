import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import ThemeToggle from './ThemeToggle'
import { ThemeProvider } from '../theme/ThemeContext'

function renderToggle() {
  return render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  )
}

describe('ThemeToggle', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.style.colorScheme = ''
  })

  it('renders theme trigger button with accessible label', () => {
    renderToggle()
    const button = screen.getByRole('button', { name: 'Theme preference' })
    expect(button).toBeInTheDocument()
    expect(button).toHaveAttribute('aria-haspopup', 'menu')
    expect(button).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens theme menu on click and lists Light, Dark, and System options', () => {
    renderToggle()
    const trigger = screen.getByRole('button', { name: 'Theme preference' })
    fireEvent.click(trigger)

    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menuitem', { name: /Light/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Dark/ })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /System/ })).toBeInTheDocument()
  })

  it('switches to dark theme when Dark is clicked', () => {
    renderToggle()
    fireEvent.click(screen.getByRole('button', { name: 'Theme preference' }))
    fireEvent.click(screen.getByRole('menuitem', { name: /Dark/ }))

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('theme')).toBe('dark')
    expect(screen.queryByRole('menuitem', { name: /Dark/ })).not.toBeInTheDocument()
  })

  it('closes menu when Escape key is pressed', () => {
    renderToggle()
    fireEvent.click(screen.getByRole('button', { name: 'Theme preference' }))
    expect(screen.getByRole('menuitem', { name: /Light/ })).toBeInTheDocument()

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menuitem', { name: /Light/ })).not.toBeInTheDocument()
  })
})
