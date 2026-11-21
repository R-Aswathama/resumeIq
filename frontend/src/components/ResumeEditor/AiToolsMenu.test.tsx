import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import AiToolsMenu from './AiToolsMenu'

describe('AiToolsMenu', () => {
  const defaultProps = {
    onOpenTailoring: vi.fn(),
    onOpenReview: vi.fn(),
    onOpenCoverLetter: vi.fn(),
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders direct desktop AI toolbar buttons for the 3 unified tools', () => {
    render(<AiToolsMenu {...defaultProps} />)
    const bar = screen.getByRole('group', { name: 'AI resume tools' })

    fireEvent.click(within(bar).getByRole('button', { name: 'Tailor to job' }))
    expect(defaultProps.onOpenTailoring).toHaveBeenCalledOnce()

    fireEvent.click(within(bar).getByRole('button', { name: 'Review & upgrade' }))
    expect(defaultProps.onOpenReview).toHaveBeenCalledOnce()

    fireEvent.click(within(bar).getByRole('button', { name: 'Cover letter' }))
    expect(defaultProps.onOpenCoverLetter).toHaveBeenCalledOnce()
  })

  it('renders compact AI Tools dropdown with the 3 unified tools and toggles on click', () => {
    render(<AiToolsMenu {...defaultProps} />)
    const trigger = screen.getByRole('button', { name: /AI Tools/i })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu', { name: 'AI resume tools' })).not.toBeInTheDocument()

    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menu', { name: 'AI resume tools' })).toBeInTheDocument()

    expect(screen.getAllByRole('menuitem')).toHaveLength(3)
    expect(screen.getByRole('menuitem', { name: /Tailor to a job/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Review & upgrade/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Cover letter generator/i })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /Upgrade with Vault/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: /^Career Vault/i })).not.toBeInTheDocument()
  })

  it('triggers dropdown item callback and closes menu on selection', () => {
    render(<AiToolsMenu {...defaultProps} />)
    fireEvent.click(screen.getByRole('button', { name: /AI Tools/i }))

    fireEvent.click(screen.getByRole('menuitem', { name: /Review & upgrade/i }))
    expect(defaultProps.onOpenReview).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu', { name: 'AI resume tools' })).not.toBeInTheDocument()
  })

  it('closes dropdown when pressing Escape', () => {
    render(<AiToolsMenu {...defaultProps} />)
    fireEvent.click(screen.getByRole('button', { name: /AI Tools/i }))
    expect(screen.getByRole('menu', { name: 'AI resume tools' })).toBeInTheDocument()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('menu', { name: 'AI resume tools' })).not.toBeInTheDocument()
  })

  it('closes dropdown when clicking outside', () => {
    render(
      <div>
        <div data-testid="outside">Outside area</div>
        <AiToolsMenu {...defaultProps} />
      </div>,
    )
    fireEvent.click(screen.getByRole('button', { name: /AI Tools/i }))
    expect(screen.getByRole('menu', { name: 'AI resume tools' })).toBeInTheDocument()

    fireEvent.mouseDown(screen.getByTestId('outside'))
    expect(screen.queryByRole('menu', { name: 'AI resume tools' })).not.toBeInTheDocument()
  })

  it('displays active labels and badges when guidance or saved cover letter are present', () => {
    render(<AiToolsMenu {...defaultProps} guidanceActive hasSavedCoverLetter />)
    const bar = screen.getByRole('group', { name: 'AI resume tools' })
    expect(within(bar).getByRole('button', { name: 'ATS guidance' })).toBeInTheDocument()
    expect(within(bar).getByRole('button', { name: 'Saved cover letter' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /AI Tools/i }))
    expect(screen.getByRole('menuitem', { name: /View ATS guidance/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Saved cover letter/i })).toBeInTheDocument()
  })
})
