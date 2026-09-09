import { describe, expect, it } from 'vitest'
import type { EvaluatedSuggestion, QualitySuggestion } from '../types'
import { evidenceCopy, getNextImprovements, getSourceEvidence } from './reportSuggestions'

function makeSuggestion(
  id: string,
  overrides: Partial<QualitySuggestion> = {},
  verificationStatus: EvaluatedSuggestion['verification_status'] = 'verified',
): EvaluatedSuggestion {
  return {
    suggestion: {
      id,
      category: 'resume_bullet',
      text: `Clarify the scope of ${id}.`,
      reason: 'The role asks for evidence of API ownership.',
      evidence: [{ source: 'resume', locator: 'Experience, API project', excerpt: 'Built and maintained a Python API.' }],
      priority: 'medium',
      confidence: 0.9,
      ...overrides,
    },
    evaluation: {
      groundedness: 95,
      role_relevance: 92,
      actionability: 94,
      clarity: 96,
      hallucination_risk: 5,
      passed: true,
      flags: [],
      explanation: 'The recommendation is supported by the supplied resume.',
    },
    verification_status: verificationStatus,
  }
}

describe('getNextImprovements', () => {
  it('uses existing priority, breaks ties by verification, and limits the list to three', () => {
    const suggestions = [
      makeSuggestion('low', { priority: 'low' }),
      makeSuggestion('review-high', { priority: 'high' }, 'needs_review'),
      makeSuggestion('medium'),
      makeSuggestion('verified-high', { priority: 'high' }),
      makeSuggestion('second-verified-high', { priority: 'high' }),
    ]
    const originalOrder = suggestions.map((item) => item.suggestion.id)

    expect(getNextImprovements(suggestions).map((item) => item.suggestion.id)).toEqual([
      'verified-high',
      'second-verified-high',
      'review-high',
    ])
    expect(suggestions.map((item) => item.suggestion.id)).toEqual(originalOrder)
  })

  it('preserves the existing order when priority and verification are equal', () => {
    const suggestions = [makeSuggestion('first'), makeSuggestion('second')]
    expect(getNextImprovements(suggestions)).toEqual(suggestions)
  })

  it('excludes rejected, unverified, and failed evaluations', () => {
    const failed = makeSuggestion('failed')
    failed.evaluation.passed = false

    expect(getNextImprovements([
      makeSuggestion('rejected', {}, 'rejected'),
      makeSuggestion('unverified', {}, 'unverified'),
      failed,
      makeSuggestion('available'),
    ]).map((item) => item.suggestion.id)).toEqual(['available'])
  })

  it('requires an actual source excerpt rather than inference or a source pointer alone', () => {
    expect(getNextImprovements([
      makeSuggestion('no-evidence', { evidence: [] }),
      makeSuggestion('inference', { evidence: [{ source: 'inference', locator: 'Estimate', excerpt: 'Might have API experience.' }] }),
      makeSuggestion('pointer-only', { evidence: [{ source: 'resume', locator: 'Experience' }] }),
      makeSuggestion('blank', { evidence: [{ source: 'resume', locator: 'Experience', excerpt: '  ' }] }),
      makeSuggestion('available'),
    ]).map((item) => item.suggestion.id)).toEqual(['available'])
  })

  it('allows job-backed skill gaps and user-supplied evidence without claiming resume support', () => {
    const skillGap = makeSuggestion('skill-gap', {
      category: 'missing_skill',
      evidence: [{ source: 'job_description', locator: 'Requirements', excerpt: 'Hands-on Kubernetes experience.' }],
    }, 'needs_review')
    const userEvidence = makeSuggestion('user-evidence', {
      evidence: [{ source: 'user_input', locator: 'Confirmed project details', excerpt: 'I maintained the API.' }],
    })

    expect(getNextImprovements([skillGap, userEvidence])).toEqual([userEvidence, skillGap])
  })

  it('deduplicates IDs and normalized text before applying the limit', () => {
    const first = makeSuggestion('first', { priority: 'high' })
    const repeatedText = makeSuggestion('duplicate-text', {
      priority: 'high',
      text: `  ${first.suggestion.text.toUpperCase().replace(/ /g, '   ')}  `,
    }, 'needs_review')
    const repeatedId = makeSuggestion('first', { text: 'An alternate description of the same recommendation.' })
    const second = makeSuggestion('second')
    const third = makeSuggestion('third')

    expect(getNextImprovements([repeatedText, first, repeatedId, second, third])).toEqual([first, second, third])
  })

  it('does not shortlist incomplete recommendations', () => {
    expect(getNextImprovements([
      makeSuggestion(' '),
      makeSuggestion('blank-text', { text: ' ' }),
      makeSuggestion('blank-reason', { reason: ' ' }),
    ])).toEqual([])
  })

  it('returns no fabricated priorities when nothing is eligible', () => {
    expect(getNextImprovements([])).toEqual([])
    expect(getNextImprovements([makeSuggestion('unsafe', {}, 'rejected')])).toEqual([])
  })
})

describe('report source evidence', () => {
  it('does not promote careers-page configuration as job evidence', () => {
    const item = makeSuggestion('configuration', {
      evidence: [{
        source: 'job_description',
        locator: 'Job description',
        excerpt: 'Microsoft Careers {"themeOptions":{"customTheme":{"button-secondary-hover-color":"#EBE7F3"}}}',
      }],
    })

    expect(getNextImprovements([item])).toEqual([])
    expect(evidenceCopy('job_description', item.suggestion.evidence[0].excerpt)).toBe(
      'Job-description source found. Review the original posting for the exact requirement.',
    )
  })

  it('keeps usable evidence when a recommendation also has inference or invalid excerpts', () => {
    const usable = { source: 'resume', locator: 'Experience', excerpt: 'Built an API.' } as const
    const item = makeSuggestion('mixed', {
      evidence: [
        { source: 'inference', locator: 'Estimate', excerpt: 'Probably used Kubernetes.' },
        { source: 'job_description', locator: 'Job description', excerpt: '{"themeOptions":{}}' },
        usable,
      ],
    })

    expect(getSourceEvidence(item.suggestion)).toEqual([usable])
    expect(getNextImprovements([item])).toEqual([item])
  })

  it('preserves existing evidence display behavior', () => {
    expect(evidenceCopy('resume', 'Built an API.')).toBe('Built an API.')
    expect(evidenceCopy('job_description', 'API ownership is required.')).toBe('API ownership is required.')
    expect(evidenceCopy('resume')).toBe('Source pointer available.')
    expect(evidenceCopy('inference')).toBe('Inference only \u2014 verify before using.')
  })
})
