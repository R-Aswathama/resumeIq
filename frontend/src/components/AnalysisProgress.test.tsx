import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AnalysisProgress, { ANALYSIS_MILESTONES, ANALYSIS_TIPS } from './AnalysisProgress'

describe('AnalysisProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders a hidden accessibility element when not loading', () => {
    const { container } = render(<AnalysisProgress loading={false} />)
    const element = container.querySelector('#analysis-status')
    expect(element).toBeInTheDocument()
    expect(element).toHaveClass('sr-only')
    expect(screen.queryByText('Preparing your readiness review')).not.toBeInTheDocument()
  })

  it('renders the initial milestone checklist and first tip upon loading', () => {
    render(<AnalysisProgress loading={true} />)

    const status = screen.getByRole('status', { name: 'Analysis progress' })
    expect(status).toBeInTheDocument()
    expect(screen.getByText('Preparing your readiness review')).toBeInTheDocument()
    expect(screen.getByText('Step 1 of 4')).toBeInTheDocument()

    // All milestones are listed
    for (const milestone of ANALYSIS_MILESTONES) {
      expect(screen.getByText(milestone.title)).toBeInTheDocument()
    }

    // Step 1 is active
    expect(screen.getByText('Active')).toBeInTheDocument()

    // First tip is displayed
    expect(screen.getByText(ANALYSIS_TIPS[0].label)).toBeInTheDocument()
    expect(screen.getByText(ANALYSIS_TIPS[0].text)).toBeInTheDocument()
  })

  it('transitions through sequential milestones over time', () => {
    render(<AnalysisProgress loading={true} />)

    // Initially at step 1
    expect(screen.getByText('Step 1 of 4')).toBeInTheDocument()
    expect(screen.queryByText('Done')).not.toBeInTheDocument()

    // Advance to Step 2 at 3s
    act(() => {
      vi.advanceTimersByTime(3000)
    })
    expect(screen.getByText('Step 2 of 4')).toBeInTheDocument()
    expect(screen.getByText('Done')).toBeInTheDocument()

    // Advance to Step 3 at 8s
    act(() => {
      vi.advanceTimersByTime(5000)
    })
    expect(screen.getByText('Step 3 of 4')).toBeInTheDocument()
    expect(screen.getAllByText('Done')).toHaveLength(2)

    // Advance to Step 4 at 16s
    act(() => {
      vi.advanceTimersByTime(8000)
    })
    expect(screen.getByText('Step 4 of 4')).toBeInTheDocument()
    expect(screen.getAllByText('Done')).toHaveLength(3)
  })

  it('cycles rotating tips over time', () => {
    render(<AnalysisProgress loading={true} />)

    expect(screen.getByText(ANALYSIS_TIPS[0].text)).toBeInTheDocument()

    // Advance 4.5s
    act(() => {
      vi.advanceTimersByTime(4500)
    })
    expect(screen.getByText(ANALYSIS_TIPS[1].text)).toBeInTheDocument()

    // Advance another 4.5s
    act(() => {
      vi.advanceTimersByTime(4500)
    })
    expect(screen.getByText(ANALYSIS_TIPS[2].text)).toBeInTheDocument()
  })

  it('displays extended wait reassurance when longWait is true', () => {
    render(<AnalysisProgress loading={true} longWait={true} />)

    expect(screen.getByText('Still waiting for your report')).toBeInTheDocument()
    expect(screen.getByText(/Refining suggestions:/)).toBeInTheDocument()
    expect(screen.getByText(/Complex roles with extensive requirement lists require deeper synthesis/)).toBeInTheDocument()
  })

  it('cleans up all scheduled timers on unmount', () => {
    const { unmount } = render(<AnalysisProgress loading={true} />)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cleans up all timers when loading switches to false', () => {
    const { rerender } = render(<AnalysisProgress loading={true} />)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    rerender(<AnalysisProgress loading={false} />)
    expect(vi.getTimerCount()).toBe(0)
  })
})
