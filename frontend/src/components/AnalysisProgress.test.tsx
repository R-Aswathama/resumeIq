import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AnalysisProgress from './AnalysisProgress'

describe('AnalysisProgress', () => {
  it('announces pending requests without claiming a completion percentage', () => {
    const view = render(<AnalysisProgress loading={false} />)
    expect(screen.queryByRole('status')).toBeNull()
    view.rerender(<AnalysisProgress loading />)
    expect(screen.getByRole('status')).toHaveTextContent('Preparing your readiness review')
    expect(screen.queryByRole('progressbar')).toBeNull()
    view.rerender(<AnalysisProgress loading longWait />)
    expect(screen.getByRole('status')).toHaveTextContent('Still waiting for your report')
    view.rerender(<AnalysisProgress loading={false} />)
    expect(screen.queryByRole('status')).toBeNull()
  })
})
