import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ScoreRing, Section } from './ui'

describe('ScoreRing', () => {
  it('announces its label and clamped value', () => {
    render(<ScoreRing value={108} label="Overall match" />)

    expect(screen.getByRole('img', { name: 'Overall match: 100 out of 100' })).toBeInTheDocument()
  })

  describe('Report sections', () => {
    it('exposes a named disclosure with its state and a stable content target', () => {
      render(
        <Section title="Interview questions" subtitle="Practice from your resume" collapsible defaultOpen={false}>
          <p>Describe the API you maintained.</p>
        </Section>,
      )

      const heading = screen.getByRole('heading', { name: 'Interview questions', level: 2 })
      const toggle = within(heading).getByRole('button', { name: 'Interview questions' })
      const contentId = toggle.getAttribute('aria-controls')
      if (!contentId) throw new Error('The disclosure must identify its content region.')
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      expect(toggle).toHaveAccessibleDescription('Practice from your resume')
      expect(document.getElementById(contentId)).toBeEmptyDOMElement()

      fireEvent.click(toggle)
      expect(toggle).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByText('Describe the API you maintained.')).toBeInTheDocument()

      fireEvent.click(toggle)
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      expect(screen.queryByText('Describe the API you maintained.')).not.toBeInTheDocument()
      expect(document.getElementById(contentId)).toBeEmptyDOMElement()
    })

    it('gives independent report sections distinct disclosure targets', () => {
      render(
        <>
          <Section title="First section" collapsible>First content</Section>
          <Section title="Second section" collapsible>Second content</Section>
        </>,
      )
      const first = screen.getByRole('button', { name: 'First section' })
      const second = screen.getByRole('button', { name: 'Second section' })
      expect(first.getAttribute('aria-controls')).not.toBe(second.getAttribute('aria-controls'))
      fireEvent.click(first)
      expect(first).toHaveAttribute('aria-expanded', 'false')
      expect(second).toHaveAttribute('aria-expanded', 'true')
      expect(screen.getByText('Second content')).toBeInTheDocument()
    })

    it('keeps non-collapsible sections visible without adding a redundant control', () => {
      render(<Section title="Recommendation quality">Source evidence</Section>)
      expect(screen.getByRole('heading', { name: 'Recommendation quality' })).toBeInTheDocument()
      expect(screen.getByText('Source evidence')).toBeInTheDocument()
      expect(screen.queryByRole('button')).not.toBeInTheDocument()
    })
  })

  it('clamps negative values consistently in text and visuals', () => {
    render(<ScoreRing value={-5} label="Overall match" />)

    expect(screen.getByRole('img', { name: 'Overall match: 0 out of 100' })).toHaveTextContent('0')
  })
})