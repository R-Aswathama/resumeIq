import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { QualitySuggestion, RequirementEvidenceReport, SourcePassage } from '../types'
import RecommendationEvidence, { RequirementEvidenceView } from './RecommendationEvidence'

const job: SourcePassage = {
  source: 'job_description', passage_id: 'job-description-v1-0-21',
  document_version: 'a'.repeat(64), start: 0, end: 20, line_start: 1, line_end: 1,
  locator: 'Required skills', text: 'Kubernetes required.',
}
const resume: SourcePassage = {
  source: 'resume', passage_id: 'resume-v1-10-40', document_version: 'b'.repeat(64),
  start: 10, end: 42, line_start: 3, line_end: 4, locator: 'Projects / Deployment tutorial',
  text: 'Completed a Kubernetes\ntutorial.',
}
const mapping: RequirementEvidenceReport = {
  method: 'lexical_alias_v1',
  resume_version: resume.document_version, job_description_version: job.document_version,
  resume_truncated: false, job_description_truncated: false, requirements_truncated: false,
  requirements: [{
    id: 'requirement-1', topic: 'Kubernetes', importance: 'required', requirement: job,
    resume_evidence: [resume], match_status: 'needs_clarification',
  }],
}
const suggestion: QualitySuggestion = {
  id: 'missing-skill-1', category: 'missing_skill', text: 'Clarify your Kubernetes experience.',
  reason: 'The role asks for production experience.', priority: 'high', confidence: 0.7,
  evidence: [
    { source: 'job_description', locator: job.locator, excerpt: job.text, citation: job },
    { source: 'resume', locator: resume.locator, excerpt: resume.text, citation: resume },
  ],
  requirement_ids: ['requirement-1'], citation_status: 'needs_review',
}

describe('Recommendation evidence', () => {
  it('reveals versioned source passages without creating public links', () => {
    const { container } = render(<RecommendationEvidence suggestion={suggestion} mapping={mapping} />)
    expect(screen.getByText('Kubernetes required.')).not.toBeVisible()
    fireEvent.click(screen.getByText('Why this suggestion?'))
    expect(screen.getByText('Kubernetes required.')).toBeVisible()
    expect(screen.getByText('Completed a Kubernetes tutorial.')).toBeVisible()
    expect(screen.getByText('Your resume')).toBeVisible()
    expect(screen.getByText('Job description')).toBeVisible()
    expect(screen.getByText(/not independently verified experience/)).toBeVisible()
    expect(screen.getByText(/Some source references or supporting claims could not be confirmed/)).toBeVisible()
    expect(screen.getByText(/Extracted text lines 3-4/)).toHaveTextContent('Source version bbbbbbbbbbbb')
    expect(screen.getByText(/Extracted text lines 3-4/)).toHaveTextContent('Characters 11-42')
    expect(container.querySelector('a')).toBeNull()
  })

  it('retains old excerpts and does not invent provenance for legacy reports', () => {
    render(<RecommendationEvidence suggestion={{ ...suggestion, citation_status: null, requirement_ids: [], evidence: [{ source: 'resume', locator: 'Original resume bullet', excerpt: 'Built an API.' }] }} />)
    fireEvent.click(screen.getByText('Why this suggestion?'))
    expect(screen.getByText('Built an API.')).toBeVisible()
    expect(screen.getByText(/no versioned passage references/)).toBeVisible()
    expect(screen.queryByText(/Source version/)).not.toBeInTheDocument()
  })

  it('escapes untrusted source markup and explains limited coverage', () => {
    const { container } = render(
      <RecommendationEvidence
        suggestion={{ ...suggestion, evidence: [{ source: 'resume', locator: 'Projects', excerpt: '<img src=x onerror=alert(1)>' }] }}
        mapping={{ ...mapping, resume_truncated: true }}
      />,
    )
    fireEvent.click(screen.getByText('Why this suggestion?'))
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeVisible()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByText(/Source coverage is limited/)).toBeVisible()
  })

  it('shows an explicit unavailable state when no evidence exists', () => {
    render(<RecommendationEvidence suggestion={{ ...suggestion, evidence: [], citation_status: 'unavailable' }} />)
    fireEvent.click(screen.getByText('Why this suggestion?'))
    expect(screen.getByText(/No supporting source passage is available/)).toBeVisible()
  })
})

describe('Job requirement evidence map', () => {
  it('does not equate a tutorial or missing citation with professional capability', () => {
    render(<RequirementEvidenceView mapping={mapping} />)
    expect(screen.getByText(/Experience needs clarification/)).toBeVisible()
    expect(screen.getByText('Kubernetes required.')).not.toBeVisible()
    fireEvent.click(screen.getByText('Kubernetes'))
    expect(screen.getByText('Kubernetes required.')).toBeVisible()
    expect(screen.getByText(/is not proof of hands-on experience/)).toBeVisible()
    expect(screen.getByText(/not vector search/)).toBeVisible()
  })

  it('labels an unmatched requirement and limited source coverage honestly', () => {
    render(<RequirementEvidenceView mapping={{ ...mapping, resume_truncated: true, requirements: [{ ...mapping.requirements[0], resume_evidence: [], match_status: 'not_found' }] }} />)
    expect(screen.getByRole('note')).toHaveTextContent('Do not interpret missing matches as missing skills.')
    expect(screen.getByText(/Not found in reviewed text/)).toBeVisible()
    fireEvent.click(screen.getByText('Kubernetes'))
    expect(screen.getByText(/This does not mean you lack the skill/)).toBeVisible()
  })

  it('has a useful empty state without inventing job requirements', () => {
    render(<RequirementEvidenceView mapping={{ ...mapping, requirements: [] }} />)
    expect(screen.getByText(/No clear requirement passages were identified/)).toBeVisible()
  })

  it('describes hybrid retrieval as candidate matching, not a similarity-based skill score', () => {
    render(<RequirementEvidenceView mapping={{
      ...mapping, method: 'hybrid_rrf_v1',
      hybrid_retrieval: { mode: 'active', status: 'applied', elapsed_ms: 10, input_tokens: 25, compared_requirements: 1, changed_requirements: 1, semantic_candidates: 1 },
    }} />)
    expect(screen.getByText(/combine exact terms, known skill aliases, and semantic similarity/)).toBeVisible()
    expect(screen.getByText(/does not verify skills/)).toBeVisible()
    expect(screen.queryByText(/not vector search/)).not.toBeInTheDocument()
  })

  it('shows shadow and unavailable statuses without mislabeling lexical results as hybrid', () => {
    const { rerender } = render(<RequirementEvidenceView mapping={{
      ...mapping,
      hybrid_retrieval: { mode: 'shadow', status: 'compared', elapsed_ms: 10, compared_requirements: 1, changed_requirements: 1, semantic_candidates: 1 },
    }} />)
    expect(screen.getByRole('note')).toHaveTextContent('did not change this report')
    expect(screen.getByText(/not vector search/)).toBeVisible()

    rerender(<RequirementEvidenceView mapping={{
      ...mapping,
      hybrid_retrieval: { mode: 'active', status: 'unavailable', reason: 'timeout', elapsed_ms: 8000, compared_requirements: 0, changed_requirements: 0, semantic_candidates: 0 },
    }} />)
    expect(screen.getByRole('note')).toHaveTextContent('report uses lexical evidence only')
  })

  it('keeps semantic-only citation limitations visible inside the suggestion disclosure', () => {
    render(<RecommendationEvidence
      suggestion={suggestion}
      mapping={{ ...mapping, method: 'hybrid_rrf_v1', requirements: [{ ...mapping.requirements[0], semantic_source_ids: [resume.passage_id] }] }}
    />)
    fireEvent.click(screen.getByText('Why this suggestion?'))
    expect(screen.getByText(/Semantic similarity helped find related passages/)).toBeVisible()
  })
})
