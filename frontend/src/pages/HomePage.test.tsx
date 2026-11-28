import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import HomePage from './HomePage'

function renderPage() {
  return render(<MemoryRouter><HomePage /></MemoryRouter>)
}

describe('Guest homepage', () => {
  it('puts the account requirement beside each primary task', () => {
    renderPage()
    const build = screen.getByRole('link', { name: 'Build a resume' })
    const analyze = screen.getByRole('link', { name: 'Analyze an existing resume' })
    expect(build).toHaveAttribute('href', '/resume-editor/guest')
    expect(build).toHaveAccessibleDescription('Free PDF without an account')
    expect(analyze).toHaveAttribute('href', '/analyze')
    expect(analyze).toHaveAccessibleDescription('Sign-in required')
  })

  it('shows one readable fictional edit with the numbers from its source', () => {
    renderPage()
    const example = within(screen.getByRole('figure', { name: /Fictional example/i }))
    expect(example.getByText('Improved dashboard performance.')).toBeVisible()
    const after = example.getByText(/Added a database index/).textContent
    const source = example.getByRole('blockquote').textContent
    expect(after).toContain('620 ms to 140 ms')
    expect(source).toContain('620 ms to 140 ms')
  })

  it('keeps the supporting tools reachable after the example', () => {
    renderPage()
    const tools = within(screen.getByRole('navigation', { name: 'More tools with an account' }))
    expect(tools.getByRole('link', { name: /Career Vault/ })).toHaveAttribute('href', '/vault')
    expect(tools.getByRole('link', { name: /Cover letter/ })).toHaveAttribute('href', '/cover-letter')
    expect(tools.getByRole('link', { name: /Recruiter outreach/ })).toHaveAttribute('href', '/outreach')
  })
})
