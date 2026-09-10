import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ResumeTemplateGallery from './ResumeTemplateGallery'
import { RESUME_DESIGN_PRESETS } from './resumeDesignPresets'

describe('Real template samples', () => {
  it('shows three dimensioned, lazy-loaded sample images from the owned presets', () => {
    render(<ResumeTemplateGallery selected="professional" onSelect={vi.fn()} />)
    expect(screen.getAllByRole('img')).toHaveLength(3)
    for (const preset of Object.values(RESUME_DESIGN_PRESETS)) {
      const image = screen.getByAltText(`${preset.name} layout with example resume content`)
      expect(image).toHaveAttribute('src', preset.previewImage)
      expect(image).toHaveAttribute('width', '816')
      expect(image).toHaveAttribute('height', '1056')
      expect(image).toHaveAttribute('loading', 'lazy')
      expect(image).toHaveAttribute('decoding', 'async')
      expect(screen.getByRole('link', { name: `View ${preset.name} sample PDF in a new tab` })).toHaveAttribute('href', preset.previewPdf)
    }
    expect(screen.getByText(/same example resume and layout defaults/)).toBeInTheDocument()
  })

  it('keeps viewing a sample separate from selecting a layout', () => {
    const select = vi.fn()
    render(<ResumeTemplateGallery selected="professional" onSelect={select} />)
    const sample = screen.getByRole('link', { name: 'View Condensed sample PDF in a new tab' })
    expect(sample).toHaveAttribute('target', '_blank')
    expect(sample).toHaveAttribute('rel', 'noreferrer')
    expect(sample.closest('button')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Condensed layout preset' }))
    expect(select).toHaveBeenCalledWith('compact')
  })

  it('reports an image failure without blocking selection or the full sample PDF', () => {
    const select = vi.fn()
    render(<ResumeTemplateGallery selected="professional" onSelect={select} />)
    fireEvent.error(screen.getByAltText('Open layout with example resume content'))
    expect(screen.getByRole('alert')).toHaveTextContent('Open sample image unavailable')
    expect(screen.getByRole('link', { name: 'View Open sample PDF in a new tab' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open layout preset' }))
    expect(select).toHaveBeenCalledWith('student')
    expect(screen.getAllByRole('img')).toHaveLength(2)
  })
})
