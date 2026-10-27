import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import VaultRemediationCards from './VaultRemediationCards'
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
  {
    id: 'rem-2',
    requirement: 'Docker & Kubernetes',
    vault_evidence: 'Containerized microservices and authored Helm charts for staging clusters.',
    recommended_bullet: 'Deployed containerized microservices to Kubernetes clusters using Helm and GitOps.',
    target_section: 'projects',
    target_entry: 'Cloud Infrastructure',
    score_delta: 4,
  },
]

describe('VaultRemediationCards', () => {
  it('renders nothing when remediations list is empty', () => {
    const { container } = render(<VaultRemediationCards remediations={[]} />)
    expect(container.firstChild).toBeNull()
  })

  it('renders heading, badges, proof and recommended bullet', () => {
    render(
      <MemoryRouter>
        <VaultRemediationCards
          remediations={mockRemediations}
          potentialScore={88}
          vaultScoreDelta={10}
        />
      </MemoryRouter>,
    )

    expect(screen.getByText('Found in Your Career Vault')).toBeInTheDocument()
    expect(screen.getByText('2 matches')).toBeInTheDocument()
    expect(screen.getByText('Potential ATS Score:')).toBeInTheDocument()
    expect(screen.getByText('88%')).toBeInTheDocument()
    expect(screen.getByText('(+10 pts)')).toBeInTheDocument()

    // Requirements
    expect(screen.getByText(/Missing in Resume: Distributed Systems & Kafka/)).toBeInTheDocument()
    expect(screen.getByText('+6 pts match')).toBeInTheDocument()
    expect(screen.getByText(/Acme Corp/)).toBeInTheDocument()

    // Proof
    expect(
      screen.getByText(/Built high-throughput Kafka streaming pipeline handling 50k msgs\/sec/),
    ).toBeInTheDocument()

    // Recommended bullet
    expect(
      screen.getByText(/Engineered distributed streaming pipeline with Kafka processing 50k msgs\/sec/),
    ).toBeInTheDocument()
  })

  it('triggers onApplyRemediation callback when clicking Apply to Resume', () => {
    const handleApply = vi.fn()
    render(
      <MemoryRouter>
        <VaultRemediationCards
          remediations={mockRemediations}
          onApplyRemediation={handleApply}
        />
      </MemoryRouter>,
    )

    const applyButtons = screen.getAllByRole('button', { name: /Apply remediation for/ })
    expect(applyButtons).toHaveLength(2)

    fireEvent.click(applyButtons[0])
    expect(handleApply).toHaveBeenCalledTimes(1)
    expect(handleApply).toHaveBeenCalledWith(mockRemediations[0])

    // Should now show Applied
    expect(screen.getByRole('button', { name: /Remediation for Distributed Systems & Kafka applied/ })).toBeInTheDocument()
    expect(screen.getByText('Applied')).toBeInTheDocument()
  })

  it('renders editorUrl link when onApplyRemediation is not provided', () => {
    render(
      <MemoryRouter>
        <VaultRemediationCards
          remediations={mockRemediations}
          editorUrl="/resume-editor"
        />
      </MemoryRouter>,
    )

    const links = screen.getAllByRole('link', { name: /Open Editor to Apply/ })
    expect(links).toHaveLength(2)
    expect(links[0]).toHaveAttribute('href', '/resume-editor')
  })
})
