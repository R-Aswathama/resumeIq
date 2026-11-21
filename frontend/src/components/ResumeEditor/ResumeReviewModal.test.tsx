import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { ResumeReview, StructuredResume, VaultUpgradeResponse } from '../../types'
import ResumeReviewModal from './ResumeReviewModal'

function review(): ResumeReview {
  return {
    strengths: ['You describe your work in clear bullet points.'],
    fixes: [{ section: 'Summary', add: 'Add a 1-2 line summary.', reason: 'Orients the reader.' }],
    bullet_improvements: [{
      original: 'Worked on backend.',
      improved: 'Built backend services handling <X> req/s.',
      reason: 'Quantify the impact.',
    }],
    placement_suggestions: [{
      source_section: 'Achievements',
      target_section: 'Experience',
      source_text: 'Completed a software engineering internship at Microsoft.',
      action: 'expand',
      recommendation: 'Create an Experience entry with role, dates, and bullets.',
      reason: 'An internship is work experience.',
    }],
    summary: 'Your resume is solid; tighten a few things.',
  }
}

function sampleDraft(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Jane Doe', email: 'jane@example.com', links: [] },
    summary: null,
    education: [],
    experience: [
      {
        id: 'exp-1',
        organization: 'Acme Cloud',
        title: 'Backend Engineer',
        bullets: [{ id: 'b-1', text: 'Worked on backend.' }],
      },
    ],
    projects: [],
    achievements: [],
    skills: [],
    custom_sections: [],
    section_order: ['summary', 'education', 'experience', 'projects', 'achievements', 'skills'],
  }
}

function vaultUpgrade(): VaultUpgradeResponse {
  return {
    vault_word_count: 145,
    upgrades: [
      {
        bullet_id: 'b-1',
        section: 'experience',
        entry_title: 'Acme Cloud',
        original: 'Worked on backend.',
        improved: 'Architected backend APIs handling 2M daily requests and cutting p99 latency by 45%.',
        metrics_added: ['2M daily requests', '45%'],
        jd_alignment_reason: 'Adds verified scale from Career Vault.',
        vault_source_excerpt: 'Scaled APIs to 2M daily requests, cutting p99 latency by 45%.',
      },
    ],
    recommended_additions: [
      {
        section: 'experience',
        entry_title: 'Acme Cloud',
        bullet: 'Automated multi-region Kubernetes failover, cutting recovery time by 60%.',
        reason: 'High-impact reliability highlight from Career Vault.',
      },
    ],
    metric_prompts: [
      {
        project_name: 'Acme Cloud',
        question: 'How many engineers or services depended on your deployment tooling?',
        suggested_metric_types: ['team size', 'services'],
      },
    ],
  }
}

describe('ResumeReviewModal', () => {
  it('shows strengths, structure suggestions, and fixes without a numeric score', () => {
    render(
      <ResumeReviewModal loading={false} review={review()} error={null} onReview={vi.fn()} onEditSection={vi.fn()} onClose={vi.fn()} />,
    )

    expect(screen.getByRole('heading', { name: 'Review & upgrade' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Structure suggestions' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Quality fixes' })).toBeInTheDocument()
    expect(screen.getByText('Your resume is solid; tighten a few things.')).toBeInTheDocument()
    expect(screen.queryByText('%')).not.toBeInTheDocument()
  })

  it('routes a structure suggestion to the target section', () => {
    const onEditSection = vi.fn()
    render(
      <ResumeReviewModal loading={false} review={review()} error={null} onReview={vi.fn()} onEditSection={onEditSection} onClose={vi.fn()} />,
    )

    fireEvent.click(screen.getByRole('button', { name: /Review in Experience/ }))
    expect(onEditSection).toHaveBeenCalledWith('experience')
  })

  it('triggers a review from the primary button', () => {
    const onReview = vi.fn()
    render(
      <ResumeReviewModal loading={false} review={null} error={null} onReview={onReview} onEditSection={vi.fn()} onClose={vi.fn()} />,
    )

    fireEvent.click(screen.getByRole('button', { name: 'Review & upgrade' }))
    expect(onReview).toHaveBeenCalled()
  })

  it('unifies Career Vault upgrades and audit results, deduplicating overlapping bullets, and applies upgrades', () => {
    const onApplyDraft = vi.fn()
    render(
      <ResumeReviewModal
        loading={false}
        review={review()}
        error={null}
        vaultUpgrade={vaultUpgrade()}
        activeDraft={sampleDraft()}
        onApplyDraft={onApplyDraft}
        onOpenVault={vi.fn()}
        onReview={vi.fn()}
        onEditSection={vi.fn()}
        onClose={vi.fn()}
      />,
    )

    expect(screen.getByText('145 words in Vault')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Career Vault bullet upgrades/i })).toBeInTheDocument()
    // Duplicate bullet from review is deduplicated because Vault upgrade covers the same original
    expect(screen.queryByRole('heading', { name: 'Stronger bullets' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Apply upgrade' }))
    expect(onApplyDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        experience: expect.arrayContaining([
          expect.objectContaining({
            bullets: expect.arrayContaining([
              expect.objectContaining({
                text: 'Architected backend APIs handling 2M daily requests and cutting p99 latency by 45%.',
              }),
            ]),
          }),
        ]),
      }),
      expect.any(String),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Add to resume' }))
    expect(onApplyDraft).toHaveBeenCalledTimes(2)
  })
})
