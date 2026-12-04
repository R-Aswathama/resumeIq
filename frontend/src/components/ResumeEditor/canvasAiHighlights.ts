import type {
  AnalysisResult,
  BulletImprovement,
  MetricPrompt,
  ResumeReview,
  StructuredResume,
  TrimBulletsResponse,
  VaultAddition,
  VaultUpgradeResponse,
} from '../../types'
import { getResumeSectionGuidance, normalizeEvidence } from './resumeGuidance'
import type { BuiltInEditorTab } from './types'

export interface CanvasBulletSuggestion {
  key: string
  section: BuiltInEditorTab
  entryId: string
  bulletId: string
  improvement: BulletImprovement
  source: 'tailor' | 'review' | 'vault' | 'trim'
  currentText?: string
  vaultExcerpt?: string
  metricsAdded?: string[]
  linesSaved?: number
}

export interface CanvasSectionHighlights {
  sectionId: BuiltInEditorTab
  bulletSuggestions: CanvasBulletSuggestion[]
  missingSkills: string[]
  vaultAdditions: VaultAddition[]
  metricPrompts: MetricPrompt[]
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

export function vaultAdditionKey(addition: VaultAddition): string {
  return `vault-add:${addition.section.trim().toLowerCase()}:${normalizeEvidence(addition.bullet)}`
}

export function metricPromptKey(prompt: MetricPrompt): string {
  return `vault-prompt:${normalizeEvidence(prompt.project_name)}:${normalizeEvidence(prompt.question)}`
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
  vaultUpgrade?: VaultUpgradeResponse | null,
  trimResult?: TrimBulletsResponse | null,
  editedWording?: ReadonlyMap<string, string>,
): CanvasAiHighlights {
  const byBulletId = new Map<string, CanvasBulletSuggestion>()
  const bySectionId = new Map<string, CanvasSectionHighlights>()

  if (!guidance && !review && !vaultUpgrade && !trimResult) {
    return { byBulletId, bySectionId, totalActionableCount: 0 }
  }

  const candidates = collectBulletCandidates(document)
  const existingTexts = new Set(candidates.map((candidate) => candidate.normalized))

  const combinedImprovements: Array<{
    improvement: BulletImprovement
    source: 'tailor' | 'review' | 'vault' | 'trim'
    preferredBulletId?: string | null
    vaultExcerpt?: string
    metricsAdded?: string[]
    linesSaved?: number
  }> = []
  const seenKeys = new Set<string>()

  // 0. Smart AI Trim proposals (explicit user action to fit 1 page)
  for (const proposal of trimResult?.proposals ?? []) {
    const improvement: BulletImprovement = {
      original: proposal.original,
      improved: proposal.trimmed,
      reason: proposal.reason || 'Trimmed filler words while keeping every verified metric.',
    }
    const key = bulletSuggestionKey(improvement)
    if (!seenKeys.has(key)) {
      seenKeys.add(key)
      combinedImprovements.push({
        improvement,
        source: 'trim',
        preferredBulletId: proposal.bullet_id,
        metricsAdded: proposal.preserved_metrics?.length ? proposal.preserved_metrics : undefined,
        linesSaved: proposal.estimated_lines_saved > 0 ? proposal.estimated_lines_saved : undefined,
      })
    }
  }

  // 1. Career Vault bullet upgrades (highest grounding priority when matched by bullet_id or text)
  for (const upgrade of vaultUpgrade?.upgrades ?? []) {
    const improvement: BulletImprovement = {
      original: upgrade.original,
      improved: upgrade.improved,
      reason: upgrade.jd_alignment_reason || upgrade.matched_jd_requirement || 'Quantified upgrade from Career Vault.',
    }
    const key = bulletSuggestionKey(improvement)
    if (!seenKeys.has(key)) {
      seenKeys.add(key)
      combinedImprovements.push({
        improvement,
        source: 'vault',
        preferredBulletId: upgrade.bullet_id,
        vaultExcerpt: upgrade.vault_source_excerpt || undefined,
        metricsAdded: upgrade.metrics_added?.length ? upgrade.metrics_added : undefined,
      })
    }
  }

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

  for (const { improvement, source, preferredBulletId, vaultExcerpt, metricsAdded, linesSaved } of combinedImprovements) {
    const key = bulletSuggestionKey(improvement)
    if (dismissedKeys?.has(key)) continue
    const origNorm = normalizeEvidence(improvement.original)
    const impNorm = normalizeEvidence(improvement.improved)
    if (!origNorm || !impNorm || origNorm === impNorm) continue

    // Skip if already applied to the document
    if (existingTexts.has(impNorm) && !existingTexts.has(origNorm)) continue

    // 0. Exact bullet_id match (e.g. from Career Vault Upgrade)
    let matched = preferredBulletId
      ? candidates.find((candidate) => candidate.bulletId === preferredBulletId && !byBulletId.has(candidate.bulletId))
      : undefined

    // 1. Exact normalized match
    if (!matched) {
      matched = candidates.find(
        (candidate) => candidate.normalized === origNorm && !byBulletId.has(candidate.bulletId),
      )
    }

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

    if (matched && editedWording?.get(key + matched.bulletId) !== matched.text) {
      byBulletId.set(matched.bulletId, {
        key,
        section: matched.section,
        entryId: matched.entryId,
        bulletId: matched.bulletId,
        currentText: matched.text,
        improvement,
        source,
        vaultExcerpt,
        metricsAdded,
        linesSaved,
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

  const pendingVaultAdditions = (vaultUpgrade?.recommended_additions ?? []).filter((addition) => {
    const norm = normalizeEvidence(addition.bullet)
    if (!norm) return false
    if (existingTexts.has(norm)) return false
    if (dismissedKeys?.has(vaultAdditionKey(addition))) return false
    return true
  })

  const pendingMetricPrompts = (vaultUpgrade?.vault_word_count ?? 0) > 0
    ? (vaultUpgrade?.metric_prompts ?? []).filter((prompt) => !dismissedKeys?.has(metricPromptKey(prompt)))
    : []

  let totalActionableCount = 0

  for (const sectionId of HIGHLIGHTABLE_SECTIONS) {
    const bulletSuggestions = Array.from(byBulletId.values()).filter(
      (item) => item.section === sectionId,
    )
    const missingSkills = sectionId === 'skills' ? unaddedMissingSkills : []
    const vaultAdditions = pendingVaultAdditions.filter((addition) => {
      const target = addition.section.trim().toLowerCase()
      if (target === 'experience') return sectionId === 'experience'
      if (target === 'projects') return sectionId === 'projects'
      return sectionId === 'projects'
    })
    const metricPrompts = sectionId === 'experience' ? pendingMetricPrompts : []
    const sectionGuidance = getResumeSectionGuidance(guidance, document, sectionId, review)
    const otherSuggestionsCount = sectionGuidance.additions.length
      + sectionGuidance.placementSuggestions.length
      + sectionGuidance.missingProjects.length
    const totalCount =
      bulletSuggestions.length
      + missingSkills.length
      + vaultAdditions.length
      + metricPrompts.length
      + otherSuggestionsCount

    if (totalCount > 0) {
      bySectionId.set(sectionId, {
        sectionId,
        bulletSuggestions,
        missingSkills,
        vaultAdditions,
        metricPrompts,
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

export function removeDuplicateBulletsFromResume(
  document: StructuredResume,
  bulletIds: ReadonlySet<string>,
): { updated: StructuredResume; removedCount: number } {
  if (bulletIds.size === 0) return { updated: document, removedCount: 0 }
  const next = structuredClone(document)
  let removedCount = 0

  for (const exp of next.experience ?? []) {
    const before = exp.bullets.length
    exp.bullets = exp.bullets.filter((bullet) => !bulletIds.has(bullet.id))
    removedCount += before - exp.bullets.length
  }

  for (const proj of next.projects ?? []) {
    const before = proj.bullets.length
    proj.bullets = proj.bullets.filter((bullet) => !bulletIds.has(bullet.id))
    removedCount += before - proj.bullets.length
  }

  for (const edu of next.education ?? []) {
    const before = edu.details.length
    edu.details = edu.details.filter((detail) => !bulletIds.has(detail.id))
    removedCount += before - edu.details.length
  }

  if (next.achievements?.length) {
    const before = next.achievements.length
    next.achievements = next.achievements.filter((ach) => !bulletIds.has(ach.id))
    removedCount += before - next.achievements.length
  }

  for (const custom of next.custom_sections ?? []) {
    for (const entry of custom.entries ?? []) {
      const before = entry.bullets.length
      entry.bullets = entry.bullets.filter((bullet) => !bulletIds.has(bullet.id))
      removedCount += before - entry.bullets.length
    }
  }

  return removedCount > 0
    ? { updated: next, removedCount }
    : { updated: document, removedCount: 0 }
}
