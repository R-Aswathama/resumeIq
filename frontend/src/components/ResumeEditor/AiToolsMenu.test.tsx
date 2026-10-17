import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import AiToolsMenu from './AiToolsMenu'

describe('AiToolsMenu', () => {
  const defaultProps = {
    onOpenTailoring: vi.fn(),
    onOpenReview: vi.fn(),
    onOpenCareerVault: vi.fn(),
    onOpenVaultUpgrade: vi.fn(),
    onOpenCoverLetter: vi.fn(),
  }

  it('renders trigger button and toggles dropdown on click', () => {
    render(<AiToolsMenu {...defaultProps} />)
    const trigger = screen.getByRole('button', { name: /AI Tools/i })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu', { name: 'AI resume tools' })).not.toBeInTheDocument()

    fireEvent.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menu', { name: 'AI resume tools' })).toBeInTheDocument()

    expect(screen.getByRole('menuitem', { name: /Tailor to a job/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Review my resume/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Upgrade with Vault/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Cover letter generator/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Career Vault/i })).toBeInTheDocument()
  })

  it('triggers item callbacks and closes menu on selection', () => {
    render(<AiToolsMenu {...defaultProps} />)
    fireEvent.click(screen.getByRole('button', { name: /AI Tools/i }))

    fireEvent.click(screen.getByRole('menuitem', { name: /Review my resume/i }))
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

  it('displays active badges when guidance or saved cover letter are present', () => {
    render(<AiToolsMenu {...defaultProps} guidanceActive hasSavedCoverLetter />)
    fireEvent.click(screen.getByRole('button', { name: /AI Tools/i }))

    expect(screen.getByRole('menuitem', { name: /View ATS guidance/i })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: /Saved cover letter/i })).toBeInTheDocument()
  })
})
