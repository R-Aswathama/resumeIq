import type {
  AnalysisResult,
  BulletImprovement,
  ResumeReview,
  StructuredResume,
} from '../../types'
import { getResumeSectionGuidance, normalizeEvidence } from './resumeGuidance'
import type { BuiltInEditorTab } from './types'

export interface CanvasBulletSuggestion {
  key: string
  section: BuiltInEditorTab
  entryId: string
  bulletId: string
  improvement: BulletImprovement
  source: 'tailor' | 'review'
}

export interface CanvasSectionHighlights {
  sectionId: BuiltInEditorTab
  bulletSuggestions: CanvasBulletSuggestion[]
  missingSkills: string[]
  otherSuggestionsCount: number
  totalCount: number
}

export interface CanvasAiHighlights {
  byBulletId: Map<string, CanvasBulletSuggestion>
  bySectionId: Map<string, CanvasSectionHighlights>
  totalActionableCount: number
}

interface BulletCandidate {
  section: BuiltInEditorTab
  entryId: string
  bulletId: string
  text: string
  normalized: string
}

const HIGHLIGHTABLE_SECTIONS: BuiltInEditorTab[] = [
  'summary',
  'education',
  'experience',
  'projects',
  'skills',
  'achievements',
]

function tokenize(value: string): Set<string> {
  return new Set(
    normalizeEvidence(value)
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((token) => token.length > 2),
  )
}

function tokenSimilarity(a: string, b: string): number {
  const setA = tokenize(a)
  const setB = tokenize(b)
  if (setA.size === 0 || setB.size === 0) return 0
  let overlap = 0
  for (const token of setA) {
    if (setB.has(token)) overlap += 1
  }
  return overlap / Math.max(setA.size, setB.size)
}

export function isCleanSkillLabel(skill: string): boolean {
  const trimmed = skill.trim()
  if (!trimmed || trimmed.length > 40) return false
  if (trimmed.includes(':') || trimmed.includes('.') || trimmed.includes(';') || trimmed.includes('\n')) {
    return false
  }
  const lower = trimmed.toLowerCase()
  return !(
    lower.includes('is not shown')
    || lower.includes('evidence of')
    || lower.includes('proof of')
    || lower.includes('requirement')
    || lower.includes('language:')
    || lower.includes('experience with')
  )
}

export function bulletSuggestionKey(improvement: BulletImprovement): string {
  return `bullet:${normalizeEvidence(improvement.original)}=>${normalizeEvidence(improvement.improved)}`
}

export function missingSkillKey(skill: string): string {
  return `skill:${skill.trim().toLowerCase()}`
}

function collectBulletCandidates(document: StructuredResume): BulletCandidate[] {
  const candidates: BulletCandidate[] = []

  for (const entry of document.experience ?? []) {
    for (const bullet of entry.bullets ?? []) {
      const normalized = normalizeEvidence(bullet.text ?? '')
      if (normalized) {
        candidates.push({
          section: 'experience',
          entryId: entry.id,
          bulletId: bullet.id,
          text: bullet.text,
          normalized,
        })
      }
    }
  }

  for (const project of document.projects ?? []) {
    for (const bullet of project.bullets ?? []) {
      const normalized = normalizeEvidence(bullet.text ?? '')
      if (normalized) {
        candidates.push({
          section: 'projects',
          entryId: project.id,
          bulletId: bullet.id,
          text: bullet.text,
          normalized,
        })
      }
    }
  }

  for (const edu of document.education ?? []) {
    for (const detail of edu.details ?? []) {
      const normalized = normalizeEvidence(detail.text ?? '')
      if (normalized) {
        candidates.push({
          section: 'education',
          entryId: edu.id,
          bulletId: detail.id,
          text: detail.text,
          normalized,
        })
      }
    }
  }

  for (const achievement of document.achievements ?? []) {
    const normalized = normalizeEvidence(achievement.text ?? '')
    if (normalized) {
      candidates.push({
        section: 'achievements',
        entryId: achievement.id,
        bulletId: achievement.id,
        text: achievement.text,
        normalized,
      })
    }
  }

  return candidates
}

export function buildCanvasAiHighlights(
  document: StructuredResume,
  guidance?: AnalysisResult | null,
  review?: ResumeReview | null,
  dismissedKeys?: ReadonlySet<string>,
): CanvasAiHighlights {
  const byBulletId = new Map<string, CanvasBulletSuggestion>()
  const bySectionId = new Map<string, CanvasSectionHighlights>()

  if (!guidance && !review) {
    return { byBulletId, bySectionId, totalActionableCount: 0 }
  }

  const candidates = collectBulletCandidates(document)
  const existingTexts = new Set(candidates.map((candidate) => candidate.normalized))

  const combinedImprovements: Array<{ improvement: BulletImprovement; source: 'tailor' | 'review' }> = []
  const seenKeys = new Set<string>()

  for (const improvement of guidance?.bullet_improvements ?? []) {
    const key = bulletSuggestionKey(improvement)
    if (!seenKeys.has(key)) {
      seenKeys.add(key)
      combinedImprovements.push({ improvement, source: 'tailor' })
    }
  }
  for (const improvement of review?.bullet_improvements ?? []) {
    const key = bulletSuggestionKey(improvement)
    if (!seenKeys.has(key)) {
      seenKeys.add(key)
      combinedImprovements.push({ improvement, source: 'review' })
    }
  }

  for (const { improvement, source } of combinedImprovements) {
    const key = bulletSuggestionKey(improvement)
    if (dismissedKeys?.has(key)) continue
    const origNorm = normalizeEvidence(improvement.original)
    const impNorm = normalizeEvidence(improvement.improved)
    if (!origNorm || !impNorm || origNorm === impNorm) continue

    // Skip if already applied to the document
    if (existingTexts.has(impNorm) && !existingTexts.has(origNorm)) continue

    // 1. Exact normalized match
    let matched = candidates.find(
      (candidate) => candidate.normalized === origNorm && !byBulletId.has(candidate.bulletId),
    )

    // 2. Fuzzy similarity fallback for minor formatting/punctuation differences
    if (!matched) {
      let bestScore = 0
      for (const candidate of candidates) {
        if (byBulletId.has(candidate.bulletId)) continue
        const shorterLen = Math.min(candidate.normalized.length, origNorm.length)
        const longerLen = Math.max(candidate.normalized.length, origNorm.length)
        const safeSubstring = shorterLen >= 12 || (longerLen > 0 && shorterLen / longerLen >= 0.4)
        const score = safeSubstring && (
          candidate.normalized.includes(origNorm) || origNorm.includes(candidate.normalized)
        )
          ? 0.92
          : tokenSimilarity(candidate.text, improvement.original)
        if (score > 0.6 && score > bestScore) {
          bestScore = score
          matched = candidate
        }
      }
    }

    if (matched) {
      byBulletId.set(matched.bulletId, {
        key,
        section: matched.section,
        entryId: matched.entryId,
        bulletId: matched.bulletId,
        improvement,
        source,
      })
    }
  }

  const existingSkills = new Set(
    (document.skills ?? []).flatMap((group) =>
      (group.skills ?? []).map((skill) => skill.trim().toLowerCase()).filter(Boolean),
    ),
  )

  const unaddedMissingSkills = (guidance?.missing_skills ?? [])
    .map((skill) => skill.trim())
    .filter((skill) => {
      if (!isCleanSkillLabel(skill)) return false
      if (existingSkills.has(skill.toLowerCase())) return false
      if (dismissedKeys?.has(missingSkillKey(skill))) return false
      return true
    })
    .filter((skill, index, list) =>
      list.findIndex((item) => item.toLowerCase() === skill.toLowerCase()) === index,
    )

  let totalActionableCount = 0

  for (const sectionId of HIGHLIGHTABLE_SECTIONS) {
    const bulletSuggestions = Array.from(byBulletId.values()).filter(
      (item) => item.section === sectionId,
    )
    const missingSkills = sectionId === 'skills' ? unaddedMissingSkills : []
    const sectionGuidance = getResumeSectionGuidance(guidance, document, sectionId, review)
    const otherSuggestionsCount = sectionGuidance.additions.length
      + sectionGuidance.placementSuggestions.length
      + sectionGuidance.missingProjects.length
    const totalCount = bulletSuggestions.length + missingSkills.length + otherSuggestionsCount

    if (totalCount > 0) {
      bySectionId.set(sectionId, {
        sectionId,
        bulletSuggestions,
        missingSkills,
        otherSuggestionsCount,
        totalCount,
      })
      totalActionableCount += totalCount
    }
  }

  return { byBulletId, bySectionId, totalActionableCount }
}

export function applyCanvasBulletSuggestion(
  document: StructuredResume,
  suggestion: CanvasBulletSuggestion,
): { updated: StructuredResume; applied: boolean } {
  const next = structuredClone(document)
  const improved = suggestion.improvement.improved.trim()
  if (!improved) return { updated: document, applied: false }

  if (suggestion.section === 'experience') {
    const entry = next.experience.find((item) => item.id === suggestion.entryId)
    const bullet = entry?.bullets.find((item) => item.id === suggestion.bulletId)
    if (bullet) {
      bullet.text = improved
      return { updated: next, applied: true }
    }
  } else if (suggestion.section === 'projects') {
    const entry = next.projects.find((item) => item.id === suggestion.entryId)
    const bullet = entry?.bullets.find((item) => item.id === suggestion.bulletId)
    if (bullet) {
      bullet.text = improved
      return { updated: next, applied: true }
    }
  } else if (suggestion.section === 'education') {
    const entry = next.education.find((item) => item.id === suggestion.entryId)
    const detail = entry?.details.find((item) => item.id === suggestion.bulletId)
    if (detail) {
      detail.text = improved
      return { updated: next, applied: true }
    }
  } else if (suggestion.section === 'achievements') {
    const item = next.achievements.find((entry) => entry.id === suggestion.bulletId)
    if (item) {
      item.text = improved
      return { updated: next, applied: true }
    }
  }

  return { updated: document, applied: false }
}
