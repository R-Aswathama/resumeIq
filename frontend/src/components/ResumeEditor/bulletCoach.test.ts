import { describe, expect, it } from 'vitest'
import { analyzeBulletCoach, compareBulletDuplicate, hasQuantifiedMetric } from './bulletCoach'

describe('bulletCoach', () => {
  it('flags weak passive openers with a sharpen AI action', () => {
    const res = analyzeBulletCoach('Worked on backend services for billing automation.')
    expect(res.tip).toMatchObject({
      kind: 'weak_opener',
      aiAction: 'sharpen',
      tone: 'warn',
    })
  })

  it('flags repeated starting verbs across sibling bullets', () => {
    const res = analyzeBulletCoach(
      'Built distributed telemetry pipeline processing 2M events/day.',
      ['Built automated CI checks cutting release failures by 35%.'],
    )
    expect(res.hasMetric).toBe(true)
    expect(res.tip).toMatchObject({
      kind: 'repeated_verb',
      aiAction: 'sharpen',
    })
    expect(res.tip?.message).toContain('Built')
  })

  it('flags missing metrics on substantive bullets and ignores bare calendar years', () => {
    expect(hasQuantifiedMetric('Migrated authentication services during 2024 across cloud regions.')).toBe(false)
    const res = analyzeBulletCoach(
      'Migrated authentication services during 2024 across cloud regions for enterprise teams.',
    )
    expect(res.hasMetric).toBe(false)
    expect(res.tip).toMatchObject({
      kind: 'missing_metric',
      aiAction: 'vault_metric',
    })
  })

  it('recognizes percentages, latency, dollar savings, and scale counts as quantified', () => {
    expect(hasQuantifiedMetric('Cut p99 API latency by 45% across 2M daily queries.')).toBe(true)
    expect(hasQuantifiedMetric('Saved $120k annually in cloud spend.')).toBe(true)
    expect(hasQuantifiedMetric('Led 5 engineers shipping search updates.')).toBe(true)

    const clean = analyzeBulletCoach('Architected Redis caching layer, cutting p99 latency by 45% across 2M daily queries.')
    expect(clean.hasMetric).toBe(true)
    expect(clean.tip).toBeNull()
  })

  it('offers shorten AI action when flagged as a long bullet', () => {
    const res = analyzeBulletCoach(
      'Architected a high-throughput caching architecture utilizing Redis and PostgreSQL cutting latency by 45%.',
      [],
      { isLong: true },
    )
    expect(res.tip).toMatchObject({
      kind: 'long_bullet',
      aiAction: 'shorten',
    })
  })

  it('flags exact and near-duplicate bullets inline while guarding distinct metrics', () => {
    const base = 'Owned end-to-end engineering of Pay-As-You-Go and Free Trial billing workflows across backend APIs and telemetry.'
    const exactFormatted = `**Owned** end-to-end engineering of Pay-As-You-Go and Free Trial billing workflows across backend APIs and telemetry`
    const nearCopy = 'Owned end-to-end engineering of Pay-As-You-Go and Free Trial billing workflows across backend APIs.'

    expect(compareBulletDuplicate(base, exactFormatted)).toEqual({
      isDuplicate: true,
      exact: true,
      similarity: 1,
    })
    expect(compareBulletDuplicate(base, nearCopy).isDuplicate).toBe(true)

    // Different metrics must NOT be treated as duplicates
    const metricA = 'Reduced p99 query latency by 45% across distributed Redis caching clusters.'
    const metricB = 'Reduced p99 query latency by 25% across distributed Redis caching clusters.'
    expect(compareBulletDuplicate(metricA, metricB).isDuplicate).toBe(false)

    // First occurrence stays clean when earlierSiblings is empty; second gets duplicate warning
    const firstRes = analyzeBulletCoach(base, [exactFormatted], { earlierSiblings: [] })
    expect(firstRes.tip?.kind).not.toBe('duplicate_bullet')

    const secondRes = analyzeBulletCoach(exactFormatted, [base], { earlierSiblings: [base] })
    expect(secondRes.tip).toMatchObject({
      kind: 'duplicate_bullet',
      tone: 'warn',
      message: 'Duplicate of bullet #1',
    })
    expect(secondRes.tip?.aiAction).toBeUndefined()
  })
})
