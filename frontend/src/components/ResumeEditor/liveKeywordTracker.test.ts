import { describe, expect, it } from 'vitest'
import type { AnalysisResult, StructuredResume } from '../../types'
import { computeLiveKeywordCoverage, resumeMatchesKeyword } from './liveKeywordTracker'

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
})
