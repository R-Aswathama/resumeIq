import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, within } from '@testing-library/react'
import JobGuidancePanel from './JobGuidancePanel'
import type { AnalysisResult, StructuredResume } from '../../types'

const baseGuidance: AnalysisResult = {
  resume_score: 80,
  ats_score: 75,
  experience_match: 70,
  overall_match: 75,
  interview_probability: 70,
  interview_risk: 'Medium',
  referral_ready: true,
  referral_recommendation: 'Ready',
  referral_reason: 'Good match',
  strengths: ['TypeScript'],
  missing_skills: ['Docker', 'Kubernetes', 'Must demonstrate active security clearance.'],
  missing_projects: [],
  bullet_improvements: [],
  resume_additions: [
    {
      section: 'skills',
      add: 'Docker',
      reason: 'Key requirement in job description',
    },
  ],
  roadmap: [],
  interview_questions: [],
  summary: 'Strong backend fit with a few gaps.',
}

const baseDocument: StructuredResume = {
  schema_version: '1',
  contact: { full_name: 'John Doe', links: [] },
  summary: 'Engineer',
  education: [],
  experience: [],
  projects: [],
  achievements: [],
  skills: [{ id: 's1', label: 'Tech', skills: ['Kubernetes'] }],
  section_order: ['skills'],
}

describe('JobGuidancePanel missing skill chips', () => {
  it('renders interactive chips and triggers onAddSkill', () => {
    const onAddSkill = vi.fn()
    const onEditSection = vi.fn()

    render(
      <JobGuidancePanel
        guidance={baseGuidance}
        loading={false}
        error={null}
        stale={false}
        onAnalyze={vi.fn()}
        onEditSection={onEditSection}
        onClose={vi.fn()}
        onAddSkill={onAddSkill}
        document={baseDocument}
      />,
    )

    const skillsSection = screen.getByRole('heading', { name: 'Skills to verify' }).closest('section')!

    // Docker is clean and missing from document -> clickable button
    const dockerBtn = within(skillsSection).getByRole('button', { name: 'Docker' })
    expect(dockerBtn).toBeEnabled()

    // Kubernetes is already in document -> disabled with check
    const k8sBtn = within(skillsSection).getByRole('button', { name: 'Kubernetes' })
    expect(k8sBtn).toBeDisabled()

    // Clearance requirement is not a clean skill -> rendered in notes list
    expect(within(skillsSection).getByText(/Job requirements to verify:/i)).toBeInTheDocument()
    expect(within(skillsSection).getByText(/Must demonstrate active security clearance/i)).toBeInTheDocument()
    expect(within(skillsSection).queryByRole('button', { name: /clearance/i })).not.toBeInTheDocument()

    // Clicking Docker triggers onAddSkill and marks it added
    fireEvent.click(dockerBtn)
    expect(onAddSkill).toHaveBeenCalledWith('Docker')
    expect(dockerBtn).toBeDisabled()
  })

  it('renders static badges when onAddSkill is not provided', () => {
    render(
      <JobGuidancePanel
        guidance={baseGuidance}
        loading={false}
        error={null}
        stale={false}
        onAnalyze={vi.fn()}
        onEditSection={vi.fn()}
        onClose={vi.fn()}
      />,
    )

    const skillsSection = screen.getByRole('heading', { name: 'Skills to verify' }).closest('section')!

    // In static mode, clean skills render as span badges, not buttons
    expect(within(skillsSection).getByText('Docker')).toBeInTheDocument()
    expect(within(skillsSection).queryByRole('button', { name: 'Docker' })).not.toBeInTheDocument()
  })
})
