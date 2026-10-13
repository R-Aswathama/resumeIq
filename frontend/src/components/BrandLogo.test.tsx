import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import BrandLogo from './BrandLogo'

describe('BrandLogo', () => {
  it('renders the R trajectory mark with the TryResumeIQ wordmark', () => {
    render(<BrandLogo />)
    expect(screen.getByTestId('brand-mark')).toBeInTheDocument()
    expect(screen.getByText('TryResume')).toBeInTheDocument()
    expect(screen.getByText('IQ')).toBeInTheDocument()
  })

  it('keeps an accessible name in mark-only mode', () => {
    render(<BrandLogo variant="mark" />)
    expect(screen.getByTestId('brand-mark')).toHaveAttribute('aria-hidden', 'true')
    expect(screen.getByText('TryResumeIQ')).toHaveClass('sr-only')
  })

  it('draws six milestone nodes along the trajectory', () => {
    render(<BrandLogo />)
    expect(screen.getByTestId('brand-mark').querySelectorAll('circle.brand-node')).toHaveLength(6)
  })

  it('uses unique SVG ids per instance so Nav and Footer logos do not collide', () => {
    render(
      <>
        <BrandLogo />
        <BrandLogo />
      </>,
    )
    const ids = Array.from(document.querySelectorAll('svg [id]')).map((el) => el.id)
    expect(ids.length).toBeGreaterThan(0)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('only opts into the hover animation when animated', () => {
    const { rerender } = render(<BrandLogo />)
    expect(screen.getByTestId('brand-mark')).toHaveClass('brand-mark-animated')

    rerender(<BrandLogo animated={false} />)
    expect(screen.getByTestId('brand-mark')).not.toHaveClass('brand-mark-animated')
  })

  it('shows the tagline when requested', () => {
    render(<BrandLogo size="lg" showTagline />)
    expect(screen.getByText(/Resume to career trajectory/i)).toBeInTheDocument()
  })

  it('includes kinetic stream and apex beacon elements for the moving flow hover animation', () => {
    render(<BrandLogo />)
    const mark = screen.getByTestId('brand-mark')
    expect(mark.querySelector('polyline.brand-trajectory-stream')).toBeInTheDocument()
    expect(mark.querySelector('circle.brand-apex-ping')).toBeInTheDocument()
  })
})
