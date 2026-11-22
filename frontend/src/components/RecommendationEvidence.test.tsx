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

  it('filters only supported requirements when onlySupported is true', () => {
    const supportedRequirement = {
      ...mapping.requirements[0],
      id: 'req-supported',
      match_status: 'potential_support' as const,
    }
    const mixedMapping: RequirementEvidenceReport = {
      ...mapping,
      requirements: [mapping.requirements[0], supportedRequirement],
    }
    const { rerender } = render(<RequirementEvidenceView mapping={mixedMapping} onlySupported />)
    expect(screen.getByText('Matched requirement evidence')).toBeVisible()
    expect(screen.queryByText('Verified requirement evidence')).not.toBeInTheDocument()
    expect(screen.queryByText(/Experience needs clarification/)).not.toBeInTheDocument()

    // When none are supported, renders null
    rerender(<RequirementEvidenceView mapping={mapping} onlySupported />)
    expect(screen.queryByText('Matched requirement evidence')).not.toBeInTheDocument()
  })

  it('formats role requirement and responsibility labels cleanly without duplicate titles', () => {
    const customJob: SourcePassage = {
      ...job,
      locator: 'Responsibilities / Backend',
      text: 'Build APIs.',
    }
    const customMapping: RequirementEvidenceReport = {
      ...mapping,
      requirements: [{
        id: 'req-custom',
        topic: 'Build APIs',
        importance: 'unspecified',
        requirement: customJob,
        resume_evidence: [],
        match_status: 'not_found',
      }],
    }
    render(<RequirementEvidenceView mapping={customMapping} />)
    expect(screen.getByText(/Responsibility/)).toBeVisible()
    expect(screen.queryByText(/Priority not stated/)).not.toBeInTheDocument()
  })

  it('renders semantic status badges and card border highlights for missing and supported requirements', () => {
    const multiMapping: RequirementEvidenceReport = {
      ...mapping,
      requirements: [
        {
          id: 'req-missing',
          topic: 'Incident response leadership',
          importance: 'required',
          requirement: job,
          resume_evidence: [],
          match_status: 'not_found',
        },
        {
          id: 'req-supported',
          topic: 'Python',
          importance: 'required',
          requirement: job,
          resume_evidence: [resume],
          match_status: 'potential_support',
        },
      ],
    }

    const { container } = render(<RequirementEvidenceView mapping={multiMapping} />)

    // Unmatched requirement has rose badge and rose border
    expect(screen.getByText(/Not found in reviewed text/)).toBeVisible()
    const missingCard = container.querySelector('.border-l-rose-500')
    expect(missingCard).toBeInTheDocument()
    expect(missingCard).toHaveTextContent('Incident response leadership')

    // Supported requirement has emerald badge and emerald border
    expect(screen.getByText(/Possible supporting evidence/)).toBeVisible()
    const supportedCard = container.querySelector('.border-l-emerald-500')
    expect(supportedCard).toBeInTheDocument()
    expect(supportedCard).toHaveTextContent('Python')

    // Filter controls are present
    expect(screen.getByRole('button', { name: /No match found \(1\)/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Supported \(1\)/i })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /All \(2\)/i })).toBeInTheDocument()

    // Clicking "No match found" filters to only missing requirements
    fireEvent.click(screen.getByRole('button', { name: /No match found \(1\)/i }))
    expect(screen.getByText('Incident response leadership')).toBeVisible()
    expect(screen.queryByText('Python')).not.toBeInTheDocument()

    // Clicking "All" restores all requirements
    fireEvent.click(screen.getByRole('button', { name: /All \(2\)/i }))
    expect(screen.getByText('Incident response leadership')).toBeVisible()
    expect(screen.getByText('Python')).toBeVisible()
  })

  it('renders interactive toggle indicators on requirement cards with expandable affordances', () => {
    render(<RequirementEvidenceView mapping={mapping} />)
    const summary = screen.getByTitle('Click to toggle details')
    expect(summary).toBeInTheDocument()
    expect(summary).toHaveTextContent('Details')

    const details = summary.closest('details')
    expect(details).toHaveClass('group')
    expect(summary).toHaveClass('cursor-pointer')

    const chevron = summary.querySelector('svg')
    expect(chevron).toBeInTheDocument()
  })

  it('filters out redundant duplicate requirements by merging same-topic items', () => {
    const duplicateMapping: RequirementEvidenceReport = {
      ...mapping,
      requirements: [
        {
          id: 'req-dist-1',
          topic: 'Distributed Systems',
          importance: 'required',
          requirement: {
            ...job,
            passage_id: 'job-dist-1',
            text: 'Experience building distributed systems.',
          },
          resume_evidence: [],
          match_status: 'potential_support',
        },
        {
          id: 'req-obs-1',
          topic: 'Observability',
          importance: 'unspecified',
          requirement: {
            ...job,
            passage_id: 'job-obs-1',
            text: 'Experience with observability systems.',
          },
          resume_evidence: [
            {
              passage_id: 'res-obs-1',
              source: 'resume',
              locator: 'Experience / SRE',
              text: 'Set up Grafana dashboards.',
              document_version: 'v1',
              start: 0,
              end: 20,
              line_start: 1,
              line_end: 2,
            },
          ],
          match_status: 'potential_support',
        },
        {
          id: 'req-obs-2',
          topic: 'Observability',
          importance: 'required',
          requirement: {
            ...job,
            passage_id: 'job-obs-2',
            text: 'Role requires deep observability tooling knowledge.',
          },
          resume_evidence: [
            {
              passage_id: 'res-obs-2',
              source: 'resume',
              locator: 'Experience / Platform',
              text: 'Managed Prometheus alerting.',
              document_version: 'v1',
              start: 21,
              end: 45,
              line_start: 3,
              line_end: 4,
            },
          ],
          match_status: 'potential_support',
        },
      ],
    }

    render(<RequirementEvidenceView mapping={duplicateMapping} />)

    // Should only render 1 "Observability" item and 1 "Distributed Systems" item
    expect(screen.getAllByText('Observability')).toHaveLength(1)
    expect(screen.getAllByText('Distributed Systems')).toHaveLength(1)

    // Filter count should show 2, not 3
    expect(screen.getByRole('button', { name: /All \(2\)/i })).toBeInTheDocument()

    // Importance should be promoted to "Required"
    expect(screen.getAllByText('Required')).toHaveLength(2)

    // Expand details and check both resume evidence citations are included for Observability
    const detailsButtons = screen.getAllByTitle('Click to toggle details')
    fireEvent.click(detailsButtons[1])
    expect(screen.getByText('Set up Grafana dashboards.')).toBeVisible()
    expect(screen.getByText('Managed Prometheus alerting.')).toBeVisible()
  })
})


