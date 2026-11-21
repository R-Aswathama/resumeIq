import { describe, expect, it } from 'vitest'
import type { AnalysisResult, ResumeReview, StructuredResume } from '../../types'
import {
  applyCanvasBulletSuggestion,
  buildCanvasAiHighlights,
  bulletSuggestionKey,
  metricPromptKey,
  missingSkillKey,
  vaultAdditionKey,
} from './canvasAiHighlights'

function sampleResume(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Alex Morgan', email: 'alex@example.com', links: [] },
    summary: 'Backend engineer.',
    education: [
      {
        id: 'edu-1',
        institution: 'State University',
        credential: 'B.S. Computer Science',
        details: [{ id: 'edu-d-1', text: 'Assisted students in systems lab.' }],
      },
    ],
    experience: [
      {
        id: 'exp-1',
        organization: 'Acme Corp',
        title: 'Software Engineer',
        bullets: [
          { id: 'exp-b-1', text: 'Built REST APIs for billing.' },
          { id: 'exp-b-2', text: 'Improved database speed by 30%.' },
        ],
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'Cache Engine',
        links: [],
        technologies: ['Go'],
        bullets: [{ id: 'proj-b-1', text: 'Implemented LRU cache in Go.' }],
      },
    ],
    achievements: [{ id: 'ach-1', text: 'Won campus hackathon.' }],
    skills: [{ id: 'skill-1', label: 'Core', skills: ['Python', 'PostgreSQL'] }],
    custom_sections: [],
    section_layout: [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
      { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
      { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
      { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
      { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
    ],
    section_order: ['summary', 'experience', 'projects', 'education', 'achievements', 'skills'],
  }
}

function sampleGuidance(overrides: Partial<AnalysisResult> = {}): AnalysisResult {
  return {
    resume_score: 72,
    ats_score: 68,
    experience_match: 70,
    overall_match: 69,
    interview_probability: 65,
    interview_risk: 'Medium',
    referral_ready: false,
    referral_recommendation: 'Not Yet',
    referral_reason: 'Quantify outcomes.',
    strengths: ['Python'],
    missing_skills: [
      'Docker',
      'python', // already in resume (case-insensitive)
      'Kubernetes',
      'Evidence of distributed systems is not shown in resume.', // prose disclaimer filtered out
    ],
    missing_projects: [],
    bullet_improvements: [
      {
        original: 'Built REST APIs for billing.',
        improved: 'Architected idempotent billing REST APIs processing 120k daily transactions with 99.98% uptime.',
        reason: 'Quantifies scale and reliability.',
      },
      {
        original: 'Implemented LRU cache in Go', // minor punctuation diff -> fuzzy match
        improved: 'Engineered concurrent LRU cache in Go reducing read latency by 55%.',
        reason: 'Shows measurable impact.',
      },
    ],
    resume_additions: [],
    roadmap: [],
    interview_questions: [],
    company_scoring: null,
    interview_prep: null,
    summary: 'Strong foundation.',
    ...overrides,
  }
}

describe('canvasAiHighlights', () => {
  it('matches exact and fuzzy bullet improvements across sections, deduplicates review tips, and filters clean missing skills', () => {
    const doc = sampleResume()
    const guidance = sampleGuidance()
    const review: ResumeReview = {
      summary: 'Good structure.',
      strengths: [],
      fixes: [],
      placement_suggestions: [],
      bullet_improvements: [
        // Duplicate of guidance rewrite should be deduplicated
        guidance.bullet_improvements[0],
        // Review-only suggestion on education detail
        {
          original: 'Assisted students in systems lab.',
          improved: 'Mentored 45 undergraduates in Operating Systems lab, improving project completion rates by 20%.',
          reason: 'Adds scope and measurable outcome.',
        },
        // Review-only suggestion on achievement
        {
          original: 'Won campus hackathon.',
          improved: 'Won 1st place out of 60 teams at the annual campus hackathon.',
          reason: 'Clarifies competitive scale.',
        },
      ],
    }

    const highlights = buildCanvasAiHighlights(doc, guidance, review)

    expect(highlights.byBulletId.get('exp-b-1')?.source).toBe('tailor')
    expect(highlights.byBulletId.get('proj-b-1')?.source).toBe('tailor')
    expect(highlights.byBulletId.get('edu-d-1')?.source).toBe('review')
    expect(highlights.byBulletId.get('ach-1')?.source).toBe('review')
    expect(highlights.byBulletId.size).toBe(4)

    expect(highlights.bySectionId.get('skills')?.missingSkills).toEqual(['Docker', 'Kubernetes'])
    expect(highlights.bySectionId.get('experience')?.totalCount).toBe(1)
    expect(highlights.totalActionableCount).toBe(6)
  })

  it('skips already applied rewrites and dismissed suggestions', () => {
    const doc = sampleResume()
    const guidance = sampleGuidance()
    const dismissed = new Set<string>([
      bulletSuggestionKey(guidance.bullet_improvements[0]),
      missingSkillKey('Docker'),
    ])

    // Mark second rewrite as already applied in document
    doc.projects[0].bullets[0].text = guidance.bullet_improvements[1].improved

    const highlights = buildCanvasAiHighlights(doc, guidance, null, dismissed)

    expect(highlights.byBulletId.size).toBe(0)
    expect(highlights.bySectionId.get('skills')?.missingSkills).toEqual(['Kubernetes'])
    expect(highlights.totalActionableCount).toBe(1)
  })

  it('surgically applies matched canvas bullet suggestions across experience, projects, education, and achievements', () => {
    const doc = sampleResume()
    const guidance = sampleGuidance()
    const review: ResumeReview = {
      summary: 'Good structure.',
      strengths: [],
      fixes: [],
      placement_suggestions: [],
      bullet_improvements: [
        {
          original: 'Assisted students in systems lab.',
          improved: 'Mentored 45 undergraduates in systems lab.',
        },
        {
          original: 'Won campus hackathon.',
          improved: 'Placed 1st of 60 teams at campus hackathon.',
        },
      ],
    }

    const highlights = buildCanvasAiHighlights(doc, guidance, review)

    const expApplied = applyCanvasBulletSuggestion(doc, highlights.byBulletId.get('exp-b-1')!)
    expect(expApplied.applied).toBe(true)
    expect(expApplied.updated.experience[0].bullets[0].text).toBe(guidance.bullet_improvements[0].improved)
    expect(expApplied.updated.experience[0].bullets[1].text).toBe('Improved database speed by 30%.')

    const eduApplied = applyCanvasBulletSuggestion(doc, highlights.byBulletId.get('edu-d-1')!)
    expect(eduApplied.applied).toBe(true)
    expect(eduApplied.updated.education[0].details[0].text).toBe('Mentored 45 undergraduates in systems lab.')

    const achApplied = applyCanvasBulletSuggestion(doc, highlights.byBulletId.get('ach-1')!)
    expect(achApplied.applied).toBe(true)
    expect(achApplied.updated.achievements[0].text).toBe('Placed 1st of 60 teams at campus hackathon.')
  })

  it('does not false-match very short bullets via substring against long improvements', () => {
    const doc = sampleResume()
    doc.experience[0].bullets = [{ id: 'short-b', text: 'Go' }]
    doc.projects = []
    const guidance = sampleGuidance({
      bullet_improvements: [
        {
          original: 'Implemented LRU cache in Go.',
          improved: 'Engineered concurrent LRU cache in Go reducing read latency by 55%.',
        },
      ],
    })

    const highlights = buildCanvasAiHighlights(doc, guidance, null)
    expect(highlights.byBulletId.has('short-b')).toBe(false)
  })

  it('unifies Career Vault upgrades, recommended additions, and metric prompts into inline highlights', () => {
    const doc = sampleResume()
    const vaultUpgrade = {
      vault_word_count: 180,
      upgrades: [
        {
          bullet_id: 'exp-b-1',
          section: 'experience',
          entry_title: 'Acme Corp',
          original: 'Worked on backend services.',
          improved: 'Architected distributed Go APIs serving 2M daily requests, cutting p99 latency by 45%.',
          metrics_added: ['2M daily requests', '45% latency cut'],
          jd_alignment_reason: 'Proves backend scale and latency optimization.',
          vault_source_excerpt: 'Scaled Go services to 2M req/day and cut p99 latency by 45%.',
        },
      ],
      recommended_additions: [
        {
          section: 'projects',
          entry_title: 'Telemetry Pipeline',
          bullet: 'Built OpenTelemetry ingestion pipeline handling 400k spans/min.',
          reason: 'Proves observability ownership.',
        },
      ],
      metric_prompts: [
        {
          project_name: 'Payment Service',
          question: 'How many daily transactions did this service process?',
          suggested_metric_types: ['TPS', 'SLA'],
        },
      ],
    }

    const highlights = buildCanvasAiHighlights(doc, null, null, undefined, vaultUpgrade)
    const expSuggestion = highlights.byBulletId.get('exp-b-1')
    expect(expSuggestion?.source).toBe('vault')
    expect(expSuggestion?.vaultExcerpt).toContain('2M req/day')
    expect(expSuggestion?.metricsAdded).toEqual(['2M daily requests', '45% latency cut'])
    expect(highlights.bySectionId.get('projects')?.vaultAdditions).toHaveLength(1)
    expect(highlights.bySectionId.get('experience')?.metricPrompts).toHaveLength(1)
    expect(highlights.totalActionableCount).toBe(3)

    const dismissed = new Set<string>([
      vaultAdditionKey(vaultUpgrade.recommended_additions[0]),
      metricPromptKey(vaultUpgrade.metric_prompts[0]),
    ])
    const afterDismiss = buildCanvasAiHighlights(doc, null, null, dismissed, vaultUpgrade)
    expect(afterDismiss.totalActionableCount).toBe(1)
  })

  it('maps Smart AI Trim proposals into inline bullet highlights with linesSaved and preserved metrics', () => {
    const doc = sampleResume()
    const trimResult = {
      proposals: [
        {
          bullet_id: 'exp-b-1',
          section: 'experience',
          entry_title: 'Acme Corp',
          original: 'Worked on backend services.',
          trimmed: 'Engineered backend services.',
          chars_saved: 60,
          estimated_lines_saved: 1.1,
          preserved_metrics: ['45%'],
          reason: 'Trimmed filler words.',
        },
      ],
      total_chars_saved: 60,
      estimated_lines_saved: 1.1,
      summary: 'Trimmed 1 long bullet.',
    }

    const highlights = buildCanvasAiHighlights(doc, null, null, undefined, null, trimResult)
    const match = highlights.byBulletId.get('exp-b-1')
    expect(match?.source).toBe('trim')
    expect(match?.linesSaved).toBe(1.1)
    expect(match?.metricsAdded).toEqual(['45%'])
    expect(highlights.totalActionableCount).toBe(1)
  })
})
