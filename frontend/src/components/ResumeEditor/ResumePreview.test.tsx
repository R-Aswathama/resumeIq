import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ResumePreview from './ResumePreview'

describe('ResumePreview states', () => {
  it('clearly labels a failed update while retaining the last successful preview', () => {
    const retry = vi.fn()
    render(<ResumePreview url="blob:last-good" status="error" pageCount={1} warning={null} error="The preview could not update." onRetry={retry} />)

    expect(screen.getByRole('status')).toHaveTextContent('Preview out of date')
    expect(screen.queryByText('Waiting for preview')).not.toBeInTheDocument()
    expect(screen.getByTitle('Resume PDF preview')).toHaveAttribute('src', 'blob:last-good#toolbar=0&navpanes=0')
    fireEvent.click(screen.getByRole('button', { name: /Retry/i }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('distinguishes an unavailable first preview from normal waiting', () => {
    render(<ResumePreview url={null} status="error" pageCount={null} warning={null} error="The renderer is unavailable." onRetry={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent('Preview unavailable')
    expect(screen.queryByTitle('Resume PDF preview')).not.toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('The renderer is unavailable.')
  })

  it('keeps current preview and page-count information available', () => {
    render(<ResumePreview url="blob:current" status="current" pageCount={2} warning="two_pages" error={null} onRetry={() => {}} />)
    expect(screen.getByRole('status')).toHaveTextContent('Preview current')
    expect(screen.getByText('2 pages')).toBeInTheDocument()
    expect(screen.getByText(/One page is preferred/)).toBeInTheDocument()
  })
})
