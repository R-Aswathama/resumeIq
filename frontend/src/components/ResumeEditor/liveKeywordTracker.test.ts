import { describe, expect, it } from 'vitest'
import type { AnalysisResult, StructuredResume } from '../../types'
import {
  computeBm25TermCoverage,
  computeLiveAtsProjection,
  computeLiveKeywordCoverage,
  findBulletLocationBySnippet,
  resumeMatchesKeyword,
} from './liveKeywordTracker'

function sampleDraft(overrides: Partial<StructuredResume> = {}): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Jane Doe', email: 'jane@example.com', links: [] },
    summary: 'Backend engineer building distributed APIs in Python and C++.',
    education: [],
    experience: [
      {
        id: 'exp-1',
        organization: 'Acme Cloud',
        title: 'Software Engineer',
        bullets: [{ id: 'b-1', text: 'Scaled PostgreSQL and Docker services across clusters.' }],
      },
    ],
    projects: [],
    achievements: [],
    skills: [{ id: 's-1', label: 'Languages', skills: ['Python', 'C#', 'CI/CD'] }],
    custom_sections: [],
    section_order: ['summary', 'education', 'experience', 'projects', 'achievements', 'skills'],
    ...overrides,
  }
}

function sampleGuidance(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    ats_score: 70,
    resume_score: 75,
    experience_match: 72,
    overall_match: 70,
    interview_probability: 68,
    interview_risk: 'Medium',
    referral_ready: false,
    referral_recommendation: 'Not Yet',
    referral_reason: 'Add missing distributed caching keywords.',
    strengths: ['Python', 'C++', 'Docker', 'CI/CD', 'Strong system architecture track record across cloud platforms.'],
    missing_skills: [
      'Redis',
      'Kubernetes',
      'C#',
      'Proof of experience with distributed systems is not shown on this resume.',
    ],
    resume_additions: [],
    bullet_improvements: [],
    missing_projects: [],
    roadmap: [],
    interview_questions: [],
    summary: 'Solid match.',
    ...overrides,
  }
}

describe('liveKeywordTracker', () => {
  it('matches special-character technical skills accurately', () => {
    expect(resumeMatchesKeyword('Built APIs using C++ and C# with CI/CD pipelines.', 'C++')).toBe(true)
    expect(resumeMatchesKeyword('Built APIs using C++ and C# with CI/CD pipelines.', 'C#')).toBe(true)
    expect(resumeMatchesKeyword('Built APIs using C++ and C# with CI/CD pipelines.', 'CI/CD')).toBe(true)
    expect(resumeMatchesKeyword('Built APIs using Python.', 'Go')).toBe(false)
    expect(resumeMatchesKeyword('Used Google Cloud.', 'Go')).toBe(false)
  })

  it('computes live keyword coverage, filters prose sentences, and updates immediately as draft changes', () => {
    const initial = computeLiveKeywordCoverage(sampleDraft(), sampleGuidance())
    expect(initial).not.toBeNull()
    // Prose sentence filtered out; C# matched in Skills; Redis and Kubernetes still missing
    expect(initial!.totalCount).toBe(7)
    expect(initial!.matchedCount).toBe(5)
    expect(initial!.items.slice(0, 2).map((i) => i.keyword)).toEqual(['Redis', 'Kubernetes'])
    expect(initial!.items.slice(0, 2).every((i) => !i.matched)).toBe(true)

    // Typing Redis into an experience bullet immediately flips Redis to matched
    const updatedDraft = sampleDraft({
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme Cloud',
          title: 'Software Engineer',
          bullets: [{ id: 'b-1', text: 'Scaled Redis caching and Kubernetes deployments.' }],
        },
      ],
    })
    const updated = computeLiveKeywordCoverage(updatedDraft, sampleGuidance())
    expect(updated!.matchedCount).toBe(6)
    expect(updated!.items.find((i) => i.keyword === 'Redis')?.matched).toBe(true)
    expect(updated!.items.find((i) => i.keyword === 'Kubernetes')?.matched).toBe(true)
  })

  it('matches expanded skill aliases cleanly without false-matching rival tools', () => {
    expect(resumeMatchesKeyword('Deployed services on k8s with Helm charts.', 'Kubernetes')).toBe(true)
    expect(resumeMatchesKeyword('Automated IaC provisioning across environments.', 'Terraform')).toBe(true)
    expect(resumeMatchesKeyword('Built LangGraph RAG workflows with pgvector.', 'LLM/GenAI')).toBe(true)
    expect(resumeMatchesKeyword('Implemented OAuth2 and RBAC authentication.', 'Security & Auth')).toBe(true)
    // Rival clouds and databases must NOT cross-match
    expect(resumeMatchesKeyword('Built cloud infrastructure on AWS EC2 and DynamoDB.', 'GCP')).toBe(false)
    expect(resumeMatchesKeyword('Built cloud infrastructure on AWS EC2 and DynamoDB.', 'PostgreSQL')).toBe(false)
  })

  it('projects live climbing ATS score as missing skills and JD terms are added and drops back when removed', () => {
    const jd = 'Seeking backend engineer with Python, PostgreSQL, Redis, Kubernetes, and distributed caching.'
    const baseDraft = sampleDraft()
    const guidance = sampleGuidance({ ats_score: 70, potential_score: 84 })
    const initialCov = computeLiveKeywordCoverage(baseDraft, guidance)!
    const initialMatched = new Set(initialCov.items.filter((i) => i.matched).map((i) => i.keyword.toLowerCase()))
    const initialBm25 = computeBm25TermCoverage(
      'Backend engineer building distributed APIs in Python and C++. Scaled PostgreSQL and Docker services across clusters.',
      jd,
    )

    const atStart = computeLiveAtsProjection(baseDraft, guidance, {
      initialMatchedKeywords: initialMatched,
      initialBm25Percent: initialBm25,
      jdText: jd,
    })
    expect(atStart?.baseScore).toBe(70)
    expect(atStart?.liveScore).toBe(70)
    expect(atStart?.delta).toBe(0)

    const improvedDraft = sampleDraft({
      skills: [{ id: 's-1', label: 'Backend', skills: ['Python', 'C#', 'CI/CD', 'Redis', 'k8s'] }],
    })
    const climbed = computeLiveAtsProjection(improvedDraft, guidance, {
      initialMatchedKeywords: initialMatched,
      initialBm25Percent: initialBm25,
      jdText: jd,
    })
    expect(climbed!.liveScore).toBeGreaterThan(70)
    expect(climbed!.delta).toBeGreaterThan(0)
    expect(climbed!.newlyMatchedKeywords).toEqual(expect.arrayContaining(['Redis', 'Kubernetes']))
  })

  it('locates bullets across experience and projects from ReportView text snippets', () => {
    const draft = sampleDraft({
      projects: [
        {
          id: 'proj-9',
          name: 'Agent Memory',
          summary: null,
          links: [],
          technologies: ['Python'],
          bullets: [{ id: 'proj-b-7', text: 'Built **RAG** retrieval pipeline with pgvector.' }],
        },
      ],
    })
    expect(findBulletLocationBySnippet(draft, 'Built RAG retrieval pipeline with pgvector.')).toEqual({
      section: 'projects',
      entryId: 'proj-9',
      bulletId: 'proj-b-7',
    })
    expect(findBulletLocationBySnippet(draft, 'Scaled PostgreSQL and Docker services')).toEqual({
      section: 'experience',
      entryId: 'exp-1',
      bulletId: 'b-1',
    })
  })
})
