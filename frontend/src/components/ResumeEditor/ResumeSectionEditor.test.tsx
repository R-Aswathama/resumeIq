import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { AnalysisResult, StructuredResume } from '../../types'
import type { BuiltInEditorTab } from './types'
import ResumeSectionEditor from './ResumeSectionEditor'

function baseDocument(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Test User', email: null, links: [] },
    summary: null,
    education: [{ id: 'edu-1', institution: 'Example University', credential: 'B.S.', coursework: [], honors: [], links: [], details: [] }],
    experience: [],
    projects: [{ id: 'proj-1', name: 'Demo', summary: null, links: [], technologies: [], bullets: [] }],
    achievements: [],
    skills: [{ id: 'skill-1', label: 'Languages', skills: [] }],
    section_order: ['summary', 'experience', 'projects', 'education', 'achievements', 'skills'],
  }
}

function Harness({ tab, guidance }: { tab: BuiltInEditorTab; guidance?: AnalysisResult }) {
  const [document, setDocument] = useState<StructuredResume>(baseDocument)
  return <ResumeSectionEditor activeTab={tab} document={document} onChange={setDocument} guidance={guidance ?? null} flexible />
}

describe('ResumeSectionEditor comma-separated fields', () => {
  it('keeps spaces and commas while typing Technologies', () => {
    render(<Harness tab="projects" />)
    const input = screen.getByLabelText('Technologies (comma separated)')

    fireEvent.change(input, { target: { value: 'React ' } })
    expect(input).toHaveValue('React ')

    fireEvent.change(input, { target: { value: 'React, ' } })
    expect(input).toHaveValue('React, ')

    fireEvent.change(input, { target: { value: 'React, Node' } })
    expect(input).toHaveValue('React, Node')
  })

  it('keeps spaces while typing Relevant coursework', () => {
    render(<Harness tab="education" />)
    const input = screen.getByLabelText('Relevant coursework (comma separated)')

    fireEvent.change(input, { target: { value: 'Operating ' } })
    expect(input).toHaveValue('Operating ')

    fireEvent.change(input, { target: { value: 'Operating system' } })
    expect(input).toHaveValue('Operating system')
  })

  it('keeps spaces and commas while typing Skills', () => {
    render(<Harness tab="skills" />)
    const input = screen.getByLabelText('Skills')

    fireEvent.change(input, { target: { value: 'Operating ' } })
    expect(input).toHaveValue('Operating ')

    fireEvent.change(input, { target: { value: 'Operating system, ' } })
    expect(input).toHaveValue('Operating system, ')
  })

  it('keeps uncertain section suggestions visible with a verification warning', () => {
    const guidance: AnalysisResult = {
      resume_score: 70, ats_score: 70, experience_match: 70, overall_match: 70,
      interview_probability: 60, interview_risk: 'Medium', referral_ready: false,
      referral_recommendation: 'Not Yet', referral_reason: 'Check role evidence.',
      strengths: [], missing_skills: [], missing_projects: [], bullet_improvements: [],
      resume_additions: [{ section: 'Skills', add: 'Add Kubernetes only if truthful.', reason: 'The role requests it.' }],
      roadmap: [], interview_questions: [], summary: 'Review the evidence.',
      suggestion_quality: {
        status: 'partially_verified', evaluator: 'deterministic', evaluated_count: 1,
        verified_count: 0, needs_review_count: 1, rejected_count: 0, unverified_count: 0,
      },
    }
    render(<Harness tab="skills" guidance={guidance} />)

    expect(screen.getByRole('note', { name: 'Recommendation verification status' })).toHaveTextContent('Some recommendations need review')
    expect(screen.getByText(/Add Kubernetes only if truthful/)).toBeInTheDocument()
    expect(screen.getByLabelText('Skills')).toBeEnabled()
  })
})
