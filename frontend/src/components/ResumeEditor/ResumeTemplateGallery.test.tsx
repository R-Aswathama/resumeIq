import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ResumeTemplateGallery from './ResumeTemplateGallery'

describe('ResumeTemplateGallery', () => {
  it('renders every template as a selectable card with the current one pressed', () => {
    render(<ResumeTemplateGallery selected="professional" onSelect={vi.fn()} />)

    expect(screen.getByRole('button', { name: 'Classic layout' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Condensed layout' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Bold layout' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Modern layout' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Minimal layout' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByRole('button', { name: 'Executive layout' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Fits more content')).toBeInTheDocument()
  })

  it('reports the chosen template when a card is clicked', () => {
    const onSelect = vi.fn()
    render(<ResumeTemplateGallery selected="professional" onSelect={onSelect} />)

    fireEvent.click(screen.getByRole('button', { name: 'Bold layout' }))

    expect(onSelect).toHaveBeenCalledWith('student')
  })
})
