import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ScoreRing } from './ui'

describe('ScoreRing', () => {
  it('announces its label and clamped value', () => {
    render(<ScoreRing value={108} label="Overall match" />)

    expect(screen.getByRole('img', { name: 'Overall match: 100 out of 100' })).toBeInTheDocument()
  })

  it('clamps negative values consistently in text and visuals', () => {
    render(<ScoreRing value={-5} label="Overall match" />)

    expect(screen.getByRole('img', { name: 'Overall match: 0 out of 100' })).toHaveTextContent('0')
  })
})