import { describe, expect, it } from 'vitest'
import type { ResumeProposal, StructuredResume } from '../../types'
import { applyProposal, canApplyProposal, revertProposal, safeLocalFilename } from './editorUtils'

function document(): StructuredResume {
  return {
    schema_version: '1',
    contact: { full_name: 'Jane Doe', email: 'jane@example.com', links: [] },
    summary: null,
    education: [],
    experience: [
      {
        id: 'experience-1',
        organization: 'Example Corp',
        title: 'Software Engineer',
        bullets: [{ id: 'experience-1-bullet-1', text: 'Built private reports.' }],
      },
    ],
    projects: [],
    achievements: [],
    skills: [{ id: 'skill-group-1', label: 'Languages', skills: ['Python'] }],
    section_order: ['summary', 'experience', 'skills'],
  }
}

function bulletProposal(): ResumeProposal {
  return {
    id: 'proposal-1',
    target: {
      section: 'experience',
      entry_id: 'experience-1',
      item_id: 'experience-1-bullet-1',
      field_name: 'text',
    },
    operation: 'replace',
    original_text: 'Built private reports.',
    proposed_text: 'Built owner-scoped private reports.',
    reason: 'Clarifies the ownership boundary.',
    grounding: 'source_grounded',
  }
}

describe('resume editor proposal utilities', () => {
  it('applies and reverts a source-grounded bullet replacement', () => {
    const proposal = bulletProposal()

    const applied = applyProposal(document(), proposal)
    const reverted = revertProposal(applied, proposal)

    expect(applied.experience[0].bullets[0].text).toBe('Built owner-scoped private reports.')
    expect(reverted.experience[0].bullets[0].text).toBe('Built private reports.')
  })

  it('adds and removes a confirmation-required skill', () => {
    const proposal: ResumeProposal = {
      id: 'proposal-2',
      target: { section: 'skills', entry_id: 'skill-group-1', field_name: 'skills' },
      operation: 'add',
      proposed_text: 'Kubernetes',
      reason: 'The role requests Kubernetes.',
      grounding: 'requires_evidence',
    }

    const applied = applyProposal(document(), proposal)
    const reverted = revertProposal(applied, proposal)

    expect(applied.skills[0].skills).toContain('Kubernetes')
    expect(reverted.skills[0].skills).not.toContain('Kubernetes')
  })

  it('reverts only the targeted skill group when another group has the same skill', () => {
    const source = document()
    source.skills.push({ id: 'skill-group-2', label: 'Platforms', skills: ['Kubernetes'] })
    const proposal: ResumeProposal = {
      id: 'proposal-duplicate-skill',
      target: { section: 'skills', entry_id: 'skill-group-1', field_name: 'skills' },
      operation: 'add',
      proposed_text: 'Kubernetes',
      reason: 'The role requests Kubernetes.',
      grounding: 'requires_evidence',
    }

    const reverted = revertProposal(applyProposal(source, proposal), proposal)

    expect(reverted.skills[0].skills).not.toContain('Kubernetes')
    expect(reverted.skills[1].skills).toContain('Kubernetes')
  })

  it('uses a proposal ID to preserve an identical existing achievement on revert', () => {
    const source = document()
    source.achievements.push({ id: 'achievement-existing', text: 'Won an award.' })
    const proposal: ResumeProposal = {
      id: 'proposal-achievement',
      target: { section: 'achievements', field_name: 'text' },
      operation: 'add',
      proposed_text: 'Won an award.',
      reason: 'Highlight the award.',
      grounding: 'source_grounded',
    }

    const applied = applyProposal(source, proposal)
    const reverted = revertProposal(applied, proposal)

    expect(applied.achievements).toHaveLength(2)
    expect(reverted.achievements).toEqual([{ id: 'achievement-existing', text: 'Won an award.' }])
  })

  it('refuses to auto-apply a proposal without a structured target', () => {
    const proposal: ResumeProposal = {
      id: 'proposal-3',
      target: { section: 'experience', field_name: 'entry' },
      operation: 'add',
      proposed_text: 'Invented role',
      reason: 'Unsafe unstructured proposal.',
      grounding: 'requires_evidence',
    }

    expect(canApplyProposal(document(), proposal)).toBe(false)
  })

  it('creates a path-safe local PDF fallback name', () => {
    expect(safeLocalFilename(' Jane / Doe:* ')).toBe('Jane Doe.pdf')
    expect(safeLocalFilename('///')).toBe('TryResumeIQ Resume.pdf')
  })
})
