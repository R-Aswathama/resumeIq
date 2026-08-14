import type {
  AnalysisResult,
  BulletImprovement,
  PlacementSuggestion,
  ResumeAddition,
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
): ResumeSectionGuidance {
  if (!guidance) return emptySectionGuidance()

  const additions = (guidance.resume_additions ?? []).filter(
    (addition) => addition.section.trim().toLowerCase() === SECTION_NAMES[section],
  )
  const sectionText = new Set(sectionEvidence(document, section).map(normalizeEvidence))
  const bulletImprovements = (guidance.bullet_improvements ?? []).filter(
    (improvement) => sectionText.has(normalizeEvidence(improvement.original)),
  )
  const missingSkills = section === 'skills' ? guidance.missing_skills ?? [] : []
  const missingProjects = section === 'projects' ? guidance.missing_projects ?? [] : []
  const placementSuggestions = (guidance.placement_suggestions ?? []).filter(
    (suggestion) => suggestion.target_section.trim().toLowerCase() === SECTION_NAMES[section],
  )

  return {
    additions,
    bulletImprovements,
    missingSkills,
    missingProjects,
    placementSuggestions,
    count: additions.length + bulletImprovements.length + missingSkills.length + missingProjects.length + placementSuggestions.length,
  }
}

function emptySectionGuidance(): ResumeSectionGuidance {
  return {
    additions: [],
    bulletImprovements: [],
    missingSkills: [],
    missingProjects: [],
    placementSuggestions: [],
    count: 0,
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

function normalizeEvidence(value: string): string {
  return value
    .trim()
    .replace(/^[*\-–—•◦▪‣]+\s*/, '')
    .replace(/\s+/g, ' ')
    .toLowerCase()
}
