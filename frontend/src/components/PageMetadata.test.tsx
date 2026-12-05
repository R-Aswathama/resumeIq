import { fireEvent, render, screen } from '@testing-library/react'
import { Link, MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import PageMetadata from './PageMetadata'

const tags: HTMLMetaElement[] = []
beforeEach(() => {
  for (const [attribute, value] of [['name', 'description'], ['property', 'og:title'], ['property', 'og:description']]) {
    const meta = document.createElement('meta')
    meta.setAttribute(attribute, value)
    document.head.appendChild(meta)
    tags.push(meta)
  }
})
afterEach(() => tags.splice(0).forEach((tag) => tag.remove()))

describe('PageMetadata', () => {
  it('updates the title when switching dashboard views', () => {
    render(<MemoryRouter initialEntries={['/dashboard']}>
      <PageMetadata />
      <Link to="/dashboard?view=all">Browse saved work</Link>
    </MemoryRouter>)
    expect(document.title).toBe('Recent work | TryResumeIQ')
    fireEvent.click(screen.getByRole('link', { name: 'Browse saved work' }))
    expect(document.title).toBe('Workspace | TryResumeIQ')
  })

  it('updates title, description, and canonical through public navigation without leaking a private URL', () => {
    const { unmount } = render(
      <MemoryRouter>
        <PageMetadata />
        <Link to="/resume-builder?campaign=campus">Builder</Link>
        <Link to="/resume-builder/">Builder trailing slash</Link>
        <Link to="/report/private-id">Private report</Link>
        <Link to="/">Home</Link>
      </MemoryRouter>,
    )
    expect(document.title).toBe('TryResumeIQ | Resume Builder & Job-Specific Feedback')
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://tryresumeiq.com/')
    fireEvent.click(screen.getByRole('link', { name: 'Builder' }))
    expect(document.title).toBe('Free Resume Builder for Students | TryResumeIQ')
    expect(document.querySelector('meta[property="og:description"]')).toHaveAttribute('content', expect.stringContaining('No work experience required'))
    expect(document.querySelectorAll('link[rel="canonical"]')).toHaveLength(1)
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://tryresumeiq.com/resume-builder')
    fireEvent.click(screen.getByRole('link', { name: 'Builder trailing slash' }))
    expect(document.title).toBe('Free Resume Builder for Students | TryResumeIQ')
    expect(document.querySelector('link[rel="canonical"]')).toHaveAttribute('href', 'https://tryresumeiq.com/resume-builder')
    fireEvent.click(screen.getByRole('link', { name: 'Private report' }))
    expect(document.querySelector('link[rel="canonical"]')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('link', { name: 'Home' }))
    expect(document.querySelector('meta[name="description"]')).toHaveAttribute('content', expect.stringContaining('Build a resume from scratch'))
    unmount()
    expect(document.querySelector('link[rel="canonical"]')).not.toBeInTheDocument()
  })
})
