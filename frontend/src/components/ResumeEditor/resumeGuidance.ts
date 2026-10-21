import type {
  AnalysisResult,
  BulletImprovement,
  PlacementSuggestion,
  ResumeAddition,
  ResumeReview,
  StructuredResume,
} from '../../types'
import type { BuiltInEditorTab } from './types'

export interface ResumeSectionGuidance {
  additions: ResumeAddition[]
  bulletImprovements: BulletImprovement[]
  missingSkills: string[]
  missingProjects: string[]
  placementSuggestions: PlacementSuggestion[]
  count: number
}

const SECTION_NAMES: Record<BuiltInEditorTab, string> = {
  contact: 'contact',
  summary: 'summary',
  experience: 'experience',
  projects: 'projects',
  education: 'education',
  achievements: 'achievements',
  skills: 'skills',
}

export function getResumeSectionGuidance(
  guidance: AnalysisResult | null | undefined,
  document: StructuredResume,
  section: BuiltInEditorTab,
  review?: ResumeReview | null,
): ResumeSectionGuidance {
  const sectionName = SECTION_NAMES[section]
  const sectionText = new Set(sectionEvidence(document, section).map(normalizeEvidence))

  const additions = (guidance?.resume_additions ?? []).filter(
    (addition) => addition.section.trim().toLowerCase() === sectionName,
  )
  const bulletImprovements = (guidance?.bullet_improvements ?? []).filter(
    (improvement) =>
      sectionText.has(normalizeEvidence(improvement.original)) ||
      sectionText.has(normalizeEvidence(improvement.improved)),
  )
  const missingSkills = section === 'skills' ? guidance?.missing_skills ?? [] : []
  const missingProjects = section === 'projects' ? guidance?.missing_projects ?? [] : []
  const placementSuggestions = (guidance?.placement_suggestions ?? []).filter(
    (suggestion) => suggestion.target_section.trim().toLowerCase() === sectionName,
  )

  // Fold in the job-agnostic review, de-duplicated against the job-tailoring items.
  if (review) {
    for (const fix of review.fixes ?? []) {
      if (fix.section.trim().toLowerCase() !== sectionName) continue
      if (!additions.some((addition) => addition.add === fix.add)) additions.push(fix)
    }
    for (const improvement of review.bullet_improvements ?? []) {
      if (
        !sectionText.has(normalizeEvidence(improvement.original)) &&
        !sectionText.has(normalizeEvidence(improvement.improved))
      ) continue
      if (!bulletImprovements.some((existing) => existing.original === improvement.original && existing.improved === improvement.improved)) {
        bulletImprovements.push(improvement)
      }
    }
    for (const suggestion of review.placement_suggestions ?? []) {
      if (suggestion.target_section.trim().toLowerCase() !== sectionName) continue
      const duplicate = placementSuggestions.some(
        (existing) =>
          existing.source_section === suggestion.source_section &&
          existing.target_section === suggestion.target_section &&
          existing.source_text === suggestion.source_text,
      )
      if (!duplicate) placementSuggestions.push(suggestion)
    }
  }

  return {
    additions,
    bulletImprovements,
    missingSkills,
    missingProjects,
    placementSuggestions,
    count: additions.length + bulletImprovements.length + missingSkills.length + missingProjects.length + placementSuggestions.length,
  }
}

function sectionEvidence(document: StructuredResume, section: BuiltInEditorTab): string[] {
  if (section === 'education') {
    return document.education.flatMap((entry) => entry.details.map((detail) => detail.text))
  }
  if (section === 'experience') {
    return document.experience.flatMap((entry) => entry.bullets.map((bullet) => bullet.text))
  }
  if (section === 'projects') {
    return document.projects.flatMap((entry) => [
      ...(entry.summary ? [entry.summary] : []),
      ...entry.bullets.map((bullet) => bullet.text),
    ])
  }
  if (section === 'achievements') {
    return document.achievements.map((achievement) => achievement.text)
  }
  return []
}

export function normalizeEvidence(value: string): string {
  return value
    .trim()
    .replace(/^[*\-–—•◦▪‣]+\s*/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}

export function isCleanSkill(skill: string): boolean {
  const trimmed = skill.trim()
  if (!trimmed || trimmed.length > 40) return false
  if (trimmed.includes(':') || trimmed.includes(';') || trimmed.includes('\n')) return false
  if (trimmed.endsWith('.') || /\.\s+/.test(trimmed)) return false
  const lower = trimmed.toLowerCase()
  if (
    lower.includes('is not shown') ||
    lower.includes('evidence of') ||
    lower.includes('proof of') ||
    lower.includes('requirement') ||
    lower.includes('language:') ||
    lower.includes('experience with')
  ) {
    return false
  }
  return true
}

export function documentHasSkill(document: StructuredResume | null | undefined, skill: string): boolean {
  if (!document) return false
  const norm = skill.trim().toLowerCase()
  if (!norm) return false
  return document.skills.some((group) =>
    group.skills.some((s) => s.trim().toLowerCase() === norm)
  )
}

