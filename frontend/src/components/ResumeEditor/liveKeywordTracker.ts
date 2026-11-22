import type { AnalysisResult, StructuredResume } from '../../types'
import { isCleanSkillLabel } from './canvasAiHighlights'

export interface LiveKeywordItem {
  keyword: string
  matched: boolean
}

export interface LiveKeywordCoverage {
  items: LiveKeywordItem[]
  matchedCount: number
  totalCount: number
  percent: number
}

const MAX_TRACKED_KEYWORDS = 16

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function buildResumeSearchCorpus(draft: StructuredResume): string {
  const parts: string[] = []
  if (draft.summary) parts.push(draft.summary)

  for (const group of draft.skills ?? []) {
    if (group.label) parts.push(group.label)
    for (const skill of group.skills ?? []) {
      if (skill) parts.push(skill)
    }
  }
  for (const exp of draft.experience ?? []) {
    if (exp.organization) parts.push(exp.organization)
    if (exp.title) parts.push(exp.title)
    for (const bullet of exp.bullets ?? []) {
      if (bullet.text) parts.push(bullet.text)
    }
  }
  for (const proj of draft.projects ?? []) {
    if (proj.name) parts.push(proj.name)
    if (proj.subtitle) parts.push(proj.subtitle)
    if (proj.summary) parts.push(proj.summary)
    for (const tech of proj.technologies ?? []) {
      if (tech) parts.push(tech)
    }
    for (const bullet of proj.bullets ?? []) {
      if (bullet.text) parts.push(bullet.text)
    }
  }
  for (const edu of draft.education ?? []) {
    if (edu.credential) parts.push(edu.credential)
    for (const course of edu.coursework ?? []) {
      if (course) parts.push(course)
    }
    for (const detail of edu.details ?? []) {
      if (detail.text) parts.push(detail.text)
    }
  }
  for (const ach of draft.achievements ?? []) {
    if (ach.text) parts.push(ach.text)
  }
  for (const sec of draft.custom_sections ?? []) {
    for (const entry of sec.entries ?? []) {
      if (entry.heading) parts.push(entry.heading)
      if (entry.subheading) parts.push(entry.subheading)
      if (entry.description) parts.push(entry.description)
      for (const bullet of entry.bullets ?? []) {
        if (bullet.text) parts.push(bullet.text)
      }
    }
  }

  return parts.join('\n').replace(/\*{1,3}|`/g, ' ')
}

export function resumeMatchesKeyword(corpus: string, keyword: string): boolean {
  const clean = keyword.trim()
  if (!clean || !corpus) return false
  // Use lookbehind/lookahead against alphanumeric characters so tokens like C++, C#, .NET, CI/CD match cleanly.
  const pattern = new RegExp(`(?<![A-Za-z0-9])${escapeRegex(clean)}(?![A-Za-z0-9])`, 'i')
  return pattern.test(corpus)
}

/**
 * Zero-latency keyword coverage calculator driven by the live resume draft and active JD guidance.
 */
export function computeLiveKeywordCoverage(
  draft: StructuredResume | null | undefined,
  guidance: AnalysisResult | null | undefined,
): LiveKeywordCoverage | null {
  if (!draft || !guidance) return null

  const evidenceTopics = (guidance.requirement_evidence?.requirements ?? [])
    .map((req) => req.topic)
  const rawKeywords = [
    ...(guidance.strengths ?? []),
    ...evidenceTopics,
    ...(guidance.missing_skills ?? []),
  ]

  const uniqueKeywords: string[] = []
  const seen = new Set<string>()
  for (const raw of rawKeywords) {
    const trimmed = (raw ?? '').trim()
    if (!trimmed || !isCleanSkillLabel(trimmed)) continue
    const lower = trimmed.toLowerCase()
    if (seen.has(lower)) continue
    seen.add(lower)
    uniqueKeywords.push(trimmed)
    if (uniqueKeywords.length >= MAX_TRACKED_KEYWORDS) break
  }

  if (uniqueKeywords.length === 0) return null

  const corpus = buildResumeSearchCorpus(draft)
  const items: LiveKeywordItem[] = uniqueKeywords.map((keyword) => ({
    keyword,
    matched: resumeMatchesKeyword(corpus, keyword),
  }))

  // Keep missing keywords up front so candidates immediately see actionable gaps, followed by matched chips
  items.sort((a, b) => Number(a.matched) - Number(b.matched))

  const matchedCount = items.filter((item) => item.matched).length
  const totalCount = items.length
  const percent = Math.round((matchedCount / totalCount) * 100)

  return { items, matchedCount, totalCount, percent }
}
