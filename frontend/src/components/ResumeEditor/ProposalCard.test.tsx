import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ResumeProposal, StructuredResume } from '../../types'
import ProposalCard from './ProposalCard'

const document: StructuredResume = {
  schema_version: '1',
  contact: { full_name: 'Jane Doe', links: [] },
  summary: null,
  education: [],
  experience: [],
  projects: [],
  achievements: [],
  skills: [{ id: 'skill-group-1', label: 'Languages', skills: ['Python'] }],
  section_order: ['skills'],
}

const proposal: ResumeProposal = {
  id: 'proposal-1',
  target: { section: 'skills', entry_id: 'skill-group-1', field_name: 'skills' },
  operation: 'add',
  proposed_text: 'Kubernetes',
  reason: 'The target role requests Kubernetes.',
  grounding: 'requires_evidence',
  job_reference: 'Production Kubernetes experience required.',
}

describe('ProposalCard', () => {
  it('requires a private evidence note before applying an unsupported claim', () => {
    const onApply = vi.fn()
    render(
      <ProposalCard
        document={document}
        proposal={proposal}
        onApply={onApply}
        onReject={vi.fn()}
      />,
    )

    const apply = screen.getByRole('button', { name: 'Apply suggestion' })
    expect(apply).toBeDisabled()

    fireEvent.change(screen.getByLabelText('Private evidence note'), {
      target: { value: 'I deployed my portfolio service to Kubernetes.' },
    })
    fireEvent.click(apply)

    expect(onApply).toHaveBeenCalledWith(
      'Kubernetes',
      'I deployed my portfolio service to Kubernetes.',
      null,
      false,
    )
  })

  it('allows the candidate to reject a proposal', () => {
    const onReject = vi.fn()
    render(
      <ProposalCard
        document={document}
        proposal={proposal}
        onApply={vi.fn()}
        onReject={onReject}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }))

    expect(onReject).toHaveBeenCalledOnce()
  })
})