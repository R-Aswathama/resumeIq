import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import VaultRemediationModal from './VaultRemediationModal'
import type { VaultRemediation } from '../types'

const mockRemediations: VaultRemediation[] = [
  {
    id: 'rem-1',
    requirement: 'Distributed Systems & Kafka',
    vault_evidence: 'Built high-throughput Kafka streaming pipeline handling 50k msgs/sec in payments.',
    recommended_bullet: 'Engineered distributed streaming pipeline with Kafka processing 50k msgs/sec with 99.99% uptime.',
    target_section: 'experience',
    target_entry: 'Acme Corp',
    score_delta: 6,
  },
]

describe('VaultRemediationModal', () => {
  it('does not render when open is false', () => {
    const { container } = render(
      <MemoryRouter>
        <VaultRemediationModal
          open={false}
          onClose={vi.fn()}
          remediations={mockRemediations}
          currentScore={65}
          potentialScore={75}
        />
      </MemoryRouter>,
    )
    expect(container.firstChild).toBeNull()
  })

  it('renders modal dialog with scores and cards when open is true', () => {
    const handleClose = vi.fn()
    const handleOpenEditor = vi.fn()

    render(
      <MemoryRouter>
        <VaultRemediationModal
          open={true}
          onClose={handleClose}
          remediations={mockRemediations}
          currentScore={65}
          potentialScore={75}
          vaultScoreDelta={10}
          editorUrl="/report/rep-1/resume"
          onOpenEditor={handleOpenEditor}
        />
      </MemoryRouter>,
    )

    expect(screen.getByRole('dialog', { name: /Found in Your Career Vault/ })).toBeInTheDocument()
    expect(screen.getByText('1 match')).toBeInTheDocument()
    expect(screen.getByText('65%')).toBeInTheDocument()
    expect(screen.getByText('75%')).toBeInTheDocument()
    expect(screen.getByText('(+10 pts with Vault)')).toBeInTheDocument()
    expect(screen.getByText(/Missing in Resume: Distributed Systems & Kafka/)).toBeInTheDocument()
    expect(screen.getByText(/Built high-throughput Kafka streaming pipeline/)).toBeInTheDocument()

    // Test editor navigation links
    const editorLinks = screen.getAllByRole('link', { name: /Open (Editor to Apply|in Resume Editor)/ })
    expect(editorLinks.length).toBeGreaterThan(0)
    fireEvent.click(editorLinks[0])
    expect(handleOpenEditor).toHaveBeenCalled()

    // Test close button
    const closeBtn = screen.getByRole('button', { name: 'Close Career Vault modal' })
    fireEvent.click(closeBtn)
    expect(handleClose).toHaveBeenCalled()
  })

  it('closes on Escape key press', () => {
    const handleClose = vi.fn()

    render(
      <MemoryRouter>
        <VaultRemediationModal
          open={true}
          onClose={handleClose}
          remediations={mockRemediations}
          currentScore={65}
          potentialScore={75}
        />
      </MemoryRouter>,
    )

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(handleClose).toHaveBeenCalledTimes(1)
  })
})
