import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import AtsScoreGuide, { atsScoreBand } from './AtsScoreGuide'

function renderGuide(score: number) {
  return render(
    <MemoryRouter>
      <AtsScoreGuide score={score} />
    </MemoryRouter>,
  )
}

describe('ATS score interpretation', () => {
  it.each([
    [0, 'Needs major work'],
    [39, 'Needs major work'],
    [40, 'Below average'],
    [59, 'Below average'],
    [60, 'Average'],
    [74, 'Average'],
    [75, 'Good'],
    [89, 'Good'],
    [90, 'Excellent'],
    [100, 'Excellent'],
  ])('maps %i to %s', (score, label) => {
    expect(atsScoreBand(score).label).toBe(label)
  })

  it('keeps theory behind an accessible contextual dialog', async () => {
    renderGuide(82)

    expect(screen.getByText('ATS alignment')).toBeInTheDocument()
    expect(screen.getByText('82%')).toBeInTheDocument()
    expect(screen.getByText('Good')).toBeInTheDocument()
    const trigger = screen.getByRole('button', { name: 'How this score works' })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'ATS alignment score ranges' })).not.toBeInTheDocument()

    fireEvent.click(trigger)

    expect(screen.getByRole('dialog', { name: 'How ATS alignment works' })).toBeInTheDocument()
    expect(screen.getByText('82/100')).toBeInTheDocument()
    expect(screen.getAllByText('Good').length).toBeGreaterThan(0)
    expect(screen.getByText(/Strong alignment across the signals/)).toBeInTheDocument()
    expect(screen.getByText(/What to do next/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Reduce layout risk with Resume Builder' })).toBeInTheDocument()
    expect(screen.getByText(/conventional single-column structure/)).toBeInTheDocument()
    expect(screen.getByText(/no template can guarantee/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Use the controlled template/ })).toHaveAttribute('href', '/resume-editor')
    expect(screen.getByRole('heading', { name: 'What this number measures' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'What it cannot inspect' })).toBeInTheDocument()
    expect(screen.getByText(/separate/)).toBeInTheDocument()
    expect(screen.getByText(/resume score/)).toBeInTheDocument()
    expect(screen.getByText(/cannot fully audit columns/)).toBeInTheDocument()
    expect(screen.getByText(/Internships, projects, coursework/)).toBeInTheDocument()
    expect(screen.getByText(/Standard headings and contact details/)).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('not employer cutoffs')
    expect(screen.getByRole('note')).toHaveTextContent('Different checkers weigh factors differently')
    expect(screen.getByRole('note')).toHaveTextContent('No ATS number guarantees an interview')
    expect(screen.getByRole('listitem', { current: true })).toHaveTextContent('75–89')

    const headerClose = screen.getByRole('button', { name: 'Close ATS score guide' })
    const footerClose = screen.getByRole('button', { name: /^Close$/ })
    await waitFor(() => expect(headerClose).toHaveFocus())

    footerClose.focus()
    fireEvent.keyDown(document, { key: 'Tab' })
    expect(headerClose).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true })
    expect(footerClose).toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('points low scores at structure before keywords', () => {
    renderGuide(34)

    fireEvent.click(screen.getByRole('button', { name: 'How this score works' }))
    expect(screen.getByText(/Several extracted-text or role-alignment issues/)).toBeInTheDocument()
    expect(screen.getByText(/Fix missing basics first/)).toBeInTheDocument()
  })

  it('renders dual potential score badge when potentialScore is higher than base score', () => {
    render(
      <MemoryRouter>
        <AtsScoreGuide score={70} potentialScore={85} vaultScoreDelta={15} />
      </MemoryRouter>,
    )

    expect(screen.getByText('70%')).toBeInTheDocument()
    expect(screen.getByText(/Potential: 85% \(\+15 with Vault\)/)).toBeInTheDocument()
  })

  it('calls onOpenVaultRemediations when clicking the potential badge', () => {
    const handleOpen = vi.fn()
    render(
      <MemoryRouter>
        <AtsScoreGuide
          score={70}
          potentialScore={85}
          vaultScoreDelta={15}
          onOpenVaultRemediations={handleOpen}
        />
      </MemoryRouter>,
    )

    const badgeBtn = screen.getByRole('button', { name: /Potential: 85% \(\+15 with Vault\)/ })
    fireEvent.click(badgeBtn)
    expect(handleOpen).toHaveBeenCalledTimes(1)
  })
})
