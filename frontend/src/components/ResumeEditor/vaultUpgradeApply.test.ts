import { describe, expect, it } from 'vitest'
import type { BulletUpgrade, StructuredResume, VaultAddition, VaultRemediation } from '../../types'
import {
  applyAllUpgradesToResume,
  applyBulletUpgradeToResume,
  applyVaultAdditionToResume,
  applyVaultRemediationToResume,
} from './vaultUpgradeApply'

const sampleResume: StructuredResume = {
  schema_version: '1',
  contact: {
    full_name: 'Alex Developer',
    email: 'alex@example.test',
    phone: null,
    location: null,
    links: [],
  },
  summary: 'Backend Engineer',
  experience: [
    {
      id: 'exp-1',
      organization: 'Tech Corp',
      title: 'Senior Engineer',
      title_bold: false,
      location: null,
      start_date: null,
      end_date: null,
      bullets: [
        { id: 'b-1', text: 'Optimized PostgreSQL database performance.' },
        { id: 'b-2', text: 'Led weekly team meetings.' },
      ],
    },
  ],
  education: [],
  skills: [],
  projects: [
    {
      id: 'proj-1',
      name: 'Search Indexer',
      links: [],
      technologies: [],
      bullets: [{ id: 'b-3', text: 'Created a search indexer.' }],
    },
  ],
  achievements: [],
  section_order: ['summary', 'experience', 'projects', 'education', 'skills'],
}

describe('vaultUpgradeApply', () => {
  it('replaces matching experience bullet with improved text', () => {
    const upgrade: BulletUpgrade = {
      bullet_id: 'b-1',
      section: 'experience',
      entry_title: 'Tech Corp',
      original: 'Optimized PostgreSQL database performance.',
      improved: 'Optimized PostgreSQL indexing, cutting p99 query latency by 45% across 2M daily queries.',
      metrics_added: ['45% latency drop', '2M daily queries'],
      jd_alignment_reason: 'Matches performance requirements',
      vault_source_excerpt: 'From 2024 review',
    }

    const updated = applyBulletUpgradeToResume(sampleResume, upgrade)
    expect(updated.experience[0].bullets[0].text).toBe(
      'Optimized PostgreSQL indexing, cutting p99 query latency by 45% across 2M daily queries.',
    )
    // Other bullets unchanged
    expect(updated.experience[0].bullets[1].text).toBe('Led weekly team meetings.')
  })

  it('allows custom edited text replacement', () => {
    const upgrade: BulletUpgrade = {
      bullet_id: 'b-1',
      section: 'experience',
      original: 'Optimized PostgreSQL database performance.',
      improved: 'Original AI improvement',
      metrics_added: [],
      jd_alignment_reason: '',
      vault_source_excerpt: '',
    }

    const updated = applyBulletUpgradeToResume(sampleResume, upgrade, 'Custom user tweak with 50% boost.')
    expect(updated.experience[0].bullets[0].text).toBe('Custom user tweak with 50% boost.')
  })

  it('applies all upgrades in bulk', () => {
    const upgrades: BulletUpgrade[] = [
      {
        bullet_id: 'b-1',
        section: 'experience',
        original: 'Optimized PostgreSQL database performance.',
        improved: 'Improved database: 40% faster.',
        metrics_added: [],
        jd_alignment_reason: '',
        vault_source_excerpt: '',
      },
      {
        bullet_id: 'b-3',
        section: 'projects',
        original: 'Created a search indexer.',
        improved: 'Engineered search indexer handling 10k RPS with sub-10ms response.',
        metrics_added: [],
        jd_alignment_reason: '',
        vault_source_excerpt: '',
      },
    ]

    const updated = applyAllUpgradesToResume(sampleResume, upgrades)
    expect(updated.experience[0].bullets[0].text).toBe('Improved database: 40% faster.')
    expect(updated.projects[0].bullets[0].text).toBe(
      'Engineered search indexer handling 10k RPS with sub-10ms response.',
    )
  })

  it('appends vault additions to projects section', () => {
    const addition: VaultAddition = {
      section: 'projects',
      entry_title: 'Real-Time Fraud Engine',
      bullet: 'Architected real-time fraud detector with Kafka preventing $300k in chargebacks.',
      reason: 'Relevant to fintech role',
    }

    const updated = applyVaultAdditionToResume(sampleResume, addition)
    expect(updated.projects.length).toBe(2)
    expect(updated.projects[0].name).toBe('Real-Time Fraud Engine')
    expect(updated.projects[0].bullets[0].text).toContain('$300k in chargebacks')
  })

  it('appends vault remediation bullet to target experience entry', () => {
    const remediation: VaultRemediation = {
      id: 'rem-exp-1',
      requirement: 'Distributed Systems & Kafka',
      vault_evidence: 'Built high-throughput Kafka streaming pipeline.',
      recommended_bullet: 'Architected distributed event streaming using Kafka processing 50k msgs/sec.',
      target_section: 'experience',
      target_entry: 'Tech Corp',
      score_delta: 6,
    }

    const updated = applyVaultRemediationToResume(sampleResume, remediation)
    const techCorp = updated.experience.find((e) => e.organization === 'Tech Corp')
    expect(techCorp).toBeDefined()
    expect(techCorp?.bullets.length).toBe(3)
    expect(techCorp?.bullets[2].text).toBe(
      'Architected distributed event streaming using Kafka processing 50k msgs/sec.',
    )
  })

  it('appends vault remediation bullet to matching projects entry', () => {
    const remediation: VaultRemediation = {
      id: 'rem-proj-1',
      requirement: 'Search optimization',
      vault_evidence: 'Engineered search indexer.',
      recommended_bullet: 'Optimized search indexer latency by 60% with inverted indexes.',
      target_section: 'projects',
      target_entry: 'Search Indexer',
      score_delta: 5,
    }

    const updated = applyVaultRemediationToResume(sampleResume, remediation)
    const searchProj = updated.projects.find((p) => p.name === 'Search Indexer')
    expect(searchProj).toBeDefined()
    expect(searchProj?.bullets.length).toBe(2)
    expect(searchProj?.bullets[1].text).toBe(
      'Optimized search indexer latency by 60% with inverted indexes.',
    )
  })
})
