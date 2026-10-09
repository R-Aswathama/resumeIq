import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as client from '../../api/client'
import type { StructuredResume, VaultUpgradeResponse } from '../../types'
import VaultUpgradeModal from './VaultUpgradeModal'

const mockDraft: StructuredResume = {
  schema_version: '1',
  contact: {
    full_name: 'Jordan Engineer',
    email: 'jordan@example.test',
    phone: null,
    location: null,
    links: [],
  },
  summary: 'Staff Engineer',
  experience: [
    {
      id: 'exp-1',
      organization: 'Cloud Systems',
      title: 'Senior Engineer',
      title_bold: false,
      location: null,
      start_date: null,
      end_date: null,
      bullets: [
        { id: 'b-1', text: 'Optimized database queries.' },
      ],
    },
  ],
  education: [],
  skills: [],
  projects: [],
  achievements: [],
  section_order: ['summary', 'experience', 'projects', 'education', 'skills'],
}

const mockUpgradeResponse: VaultUpgradeResponse = {
  upgrades: [
    {
      bullet_id: 'b-1',
      section: 'experience',
      entry_title: 'Cloud Systems',
      original: 'Optimized database queries.',
      improved: 'Optimized PostgreSQL indexing, cutting p99 latency by 45% across 2M daily queries.',
      metrics_added: ['45% latency drop', '2M daily queries'],
      jd_alignment_reason: 'Matches distributed systems role',
      vault_source_excerpt: 'From 2024 performance review',
    },
  ],
  recommended_additions: [
    {
      section: 'projects',
      entry_title: 'Real-Time Fraud Engine',
      bullet: 'Architected real-time fraud detector with Kafka preventing $300k in losses.',
      reason: 'Key fintech competency',
    },
  ],
  metric_prompts: [
    {
      project_name: 'Cache Cluster',
      question: 'What was the memory footprint or hit rate of the Redis cache cluster?',
      suggested_metric_types: ['cache hit rate', 'memory reduction'],
    },
  ],
  vault_word_count: 350,
}

describe('VaultUpgradeModal', () => {
  it('renders empty vault state when word count is 0', async () => {
    vi.spyOn(client, 'upgradeResumeWithVault').mockResolvedValue({
      upgrades: [],
      recommended_additions: [],
      metric_prompts: [],
      vault_word_count: 0,
    })
    const onOpenVault = vi.fn()

    render(
      <VaultUpgradeModal
        open={true}
        activeDraft={mockDraft}
        onApplyDraft={vi.fn()}
        onOpenVault={onOpenVault}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByText('Your Career Vault is Empty')).toBeInTheDocument()
    const openVaultBtn = screen.getByRole('button', { name: /Open Career Vault/ })
    fireEvent.click(openVaultBtn)
    expect(onOpenVault).toHaveBeenCalled()
  })

  it('renders upgrades, shows metric badges, and allows accepting an upgrade', async () => {
    vi.spyOn(client, 'upgradeResumeWithVault').mockResolvedValue(mockUpgradeResponse)
    const onApplyDraft = vi.fn()
    const onClose = vi.fn()

    render(
      <VaultUpgradeModal
        open={true}
        activeDraft={mockDraft}
        onApplyDraft={onApplyDraft}
        onOpenVault={vi.fn()}
        onClose={onClose}
      />,
    )

    expect(await screen.findByText(/350 words in Vault/)).toBeInTheDocument()
    expect(screen.getByText(/Optimized PostgreSQL indexing, cutting p99 latency by 45%/)).toBeInTheDocument()
    expect(screen.getByText('+45% latency drop')).toBeInTheDocument()
    expect(screen.getByText('+2M daily queries')).toBeInTheDocument()

    // Accept individual upgrade
    const acceptBtn = screen.getByRole('button', { name: /Accept Upgrade/ })
    fireEvent.click(acceptBtn)

    expect(await screen.findByText(/Staged in active draft/)).toBeInTheDocument()

    // Click Done to finish and apply
    const doneBtn = screen.getByRole('button', { name: /Done/ })
    fireEvent.click(doneBtn)

    expect(onApplyDraft).toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })

  it('allows applying all upgrades at once', async () => {
    vi.spyOn(client, 'upgradeResumeWithVault').mockResolvedValue(mockUpgradeResponse)
    const onApplyDraft = vi.fn()
    const onClose = vi.fn()

    render(
      <VaultUpgradeModal
        open={true}
        activeDraft={mockDraft}
        onApplyDraft={onApplyDraft}
        onOpenVault={vi.fn()}
        onClose={onClose}
      />,
    )

    const applyAllBtn = await screen.findByRole('button', { name: /Apply All Upgrades/ })
    fireEvent.click(applyAllBtn)

    expect(onApplyDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        experience: [
          expect.objectContaining({
            bullets: [
              expect.objectContaining({
                text: 'Optimized PostgreSQL indexing, cutting p99 latency by 45% across 2M daily queries.',
              }),
            ],
          }),
        ],
      }),
      expect.stringContaining('bullet upgrades from Career Vault!'),
    )
    expect(onClose).toHaveBeenCalled()
  })
})
