import type { BulletImprovement, ResumeAddition, ResumeSection, StructuredResume, StructuredResumeLink } from '../../types'
import type { BuiltInEditorTab, EditorTab } from './types'
import { normalizeEvidence } from './resumeGuidance'

export interface ResumeDraftIssue {
  section: EditorTab
  message: string
}

export type ResumePreparationResult =
  | { document: StructuredResume; issue: null }
  | { document: null; issue: ResumeDraftIssue }

const HTTP_URL = /^https?:\/\/[^\s]+$/i
const BARE_DOMAIN_URL = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#][^\s]*)?$/i
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const CONTENT_SECTIONS: ResumeSection[] = [
  'summary',
  'education',
  'experience',
  'projects',
  'skills',
  'achievements',
]

export function defaultSectionLayout(order: ResumeSection[] = CONTENT_SECTIONS) {
  const ordered: ResumeSection[] = [...order]
  for (const section of CONTENT_SECTIONS) {
    if (!ordered.includes(section)) ordered.push(section)
  }
  return ordered.map((section) => ({
    section_id: section,
    section_type: section,
    title: defaultSectionTitle(section),
    visible: true,
  }))
}

export function synchronizeResumeSectionOrder(document: StructuredResume): StructuredResume {
  const hasLayout = Array.isArray(document.section_layout) && document.section_layout.length > 0
  const layout = hasLayout
    ? document.section_layout!
    : defaultSectionLayout(Array.isArray(document.section_order) ? document.section_order : CONTENT_SECTIONS)
  const syncedOrder = layout
    .filter((item) => item.section_type !== 'custom')
    .map((item) => item.section_type as ResumeSection)
  const orderMatches = Array.isArray(document.section_order)
    && document.section_order.length === syncedOrder.length
    && document.section_order.every((section, index) => section === syncedOrder[index])
  if (hasLayout && orderMatches && Array.isArray(document.custom_sections)) {
    return document
  }
  return {
    ...document,
    schema_version: '2',
    custom_sections: document.custom_sections ?? [],
    section_layout: layout,
    section_order: syncedOrder,
  }
}

export function prepareResumeForPreview(document: StructuredResume): StructuredResume | null {
  const fullName = document.contact?.full_name?.trim() ?? ''
  if (!fullName) return null

  return synchronizeResumeSectionOrder({
    ...structuredClone(document),
    contact: {
      full_name: fullName,
      email: validEmail(document.contact?.email) ? document.contact.email!.trim() : null,
      phone: validPhone(document.contact?.phone) ? document.contact.phone!.trim() : null,
      location: optionalText(document.contact?.location),
      links: (document.contact?.links ?? []).filter(validLink).map(cleanLink),
    },
    summary: optionalText(document.summary),
    education: (document.education ?? []).flatMap((entry) => {
      const institution = entry.institution?.trim() ?? ''
      const credential = entry.credential?.trim() ?? ''
      if (!institution || !credential) return []
      return [{
        ...entry,
        institution,
        credential,
        location: optionalText(entry.location),
        start_date: optionalText(entry.start_date),
        end_date: optionalText(entry.end_date),
        gpa: optionalText(entry.gpa),
        honors: entry.honors?.map((item) => item.trim()).filter(Boolean) ?? [],
        coursework: entry.coursework?.map((item) => item.trim()).filter(Boolean) ?? [],
        links: entry.links?.filter(validLink).map(cleanLink) ?? [],
        details: (entry.details ?? []).filter((item) => item.text?.trim()).map((item) => ({ ...item, text: item.text.trim() })),
      }]
    }),
    experience: (document.experience ?? []).flatMap((entry) => {
      const organization = optionalText(entry.organization)
      const title = entry.title?.trim() ?? ''
      if (!title) return []
      return [{
        ...entry,
        organization,
        title,
        title_bold: Boolean(entry.title_bold),
        location: optionalText(entry.location),
        start_date: optionalText(entry.start_date),
        end_date: optionalText(entry.end_date),
        bullets: (entry.bullets ?? []).filter((item) => item.text?.trim()).map((item) => ({ ...item, text: item.text.trim() })),
      }]
    }),
    projects: (document.projects ?? []).flatMap((entry) => {
      const name = entry.name?.trim() ?? ''
      if (!name) return []
      return [{
        ...entry,
        name,
        subtitle: optionalText(entry.subtitle),
        location: optionalText(entry.location),
        start_date: optionalText(entry.start_date),
        end_date: optionalText(entry.end_date),
        summary: optionalText(entry.summary),
        links: (entry.links ?? []).filter(validLink).map(cleanLink),
        technologies: (entry.technologies ?? []).map((item) => item.trim()).filter(Boolean),
        bullets: (entry.bullets ?? []).filter((item) => item.text?.trim()).map((item) => ({ ...item, text: item.text.trim() })),
      }]
    }),
    achievements: (document.achievements ?? []).flatMap((entry) => {
      const text = entry.text?.trim() ?? ''
      if (!text) return []
      return [{ ...entry, text, url: normalizeResumeUrl(entry.url) }]
    }),
    skills: (document.skills ?? []).flatMap((group) => {
      const label = group.label?.trim() ?? ''
      const skills = (group.skills ?? []).map((item) => item.trim()).filter(Boolean)
      if (!label || skills.length === 0) return []
      return [{ ...group, label, skills }]
    }),
    custom_sections: document.custom_sections?.map((section) => ({
      ...section,
      entries: (section.entries ?? []).flatMap((entry) => {
        const cleaned = {
          ...entry,
          heading: optionalText(entry.heading),
          subheading: optionalText(entry.subheading),
          location: optionalText(entry.location),
          start_date: optionalText(entry.start_date),
          end_date: optionalText(entry.end_date),
          description: optionalText(entry.description),
          links: (entry.links ?? []).filter(validLink).map(cleanLink),
          bullets: (entry.bullets ?? [])
            .filter((item) => item.text?.trim())
            .map((item) => ({ ...item, text: item.text.trim() })),
        }
        if (!cleaned.heading && !cleaned.subheading && !cleaned.description && cleaned.links.length === 0 && cleaned.bullets.length === 0) {
          return []
        }
        return [cleaned]
      }),
    })),
    section_layout: document.section_layout?.map((item) => ({
      ...item,
      title: (item.title ?? '').trim(),
    })),
  })
}

export function prepareResumeForSubmission(document: StructuredResume): ResumePreparationResult {
  const issue = firstDraftIssue(document)
  if (issue) return { document: null, issue }
  return { document: prepareResumeForPreview(document)!, issue: null }
}

function firstDraftIssue(document: StructuredResume): ResumeDraftIssue | null {
  if (!document.contact?.full_name?.trim()) {
    return issue('contact', 'Enter your full name before saving.')
  }
  if (document.contact?.email && !validEmail(document.contact.email)) {
    return issue('contact', 'Enter a valid professional email or leave it blank.')
  }
  if (document.contact?.phone && !validPhone(document.contact.phone)) {
    return issue('contact', 'Enter a valid phone number or leave it blank.')
  }
  if ((document.contact?.links ?? []).some((link) => !validLink(link))) {
    return issue('contact', 'Complete or remove the unfinished contact link.')
  }

  for (const section of document.custom_sections ?? []) {
    const layout = document.section_layout?.find((item) => item.section_id === section.id)
    const sectionName = layout?.title?.trim() || 'Custom section'
    if ((section.entries ?? []).length === 0) {
      return issue('sections', `Add an entry to ${sectionName}, or remove the section.`)
    }
    for (const [index, entry] of (section.entries ?? []).entries()) {
      if (!hasCustomEntryContent(entry)) {
        return issue('sections', `Complete or remove Entry ${index + 1} in ${sectionName}.`)
      }
      if ((entry.links ?? []).some((link) => !validLink(link))) {
        return issue('sections', `Complete or remove the unfinished link in ${sectionName}, Entry ${index + 1}.`)
      }
      if ((entry.bullets ?? []).some((bullet) => !bullet.text?.trim())) {
        return issue('sections', `Complete or remove the empty bullet in ${sectionName}, Entry ${index + 1}.`)
      }
    }
  }

  for (const [index, entry] of (document.education ?? []).entries()) {
    if (!entry.institution?.trim() || !entry.credential?.trim()) {
      return issue('education', `Complete the institution and credential for Education ${index + 1}, or remove the entry.`)
    }
    if ((entry.details ?? []).some((item) => !item.text?.trim())) {
      return issue('education', `Complete or remove the empty detail in Education ${index + 1}.`)
    }
    if (entry.links?.some((link) => !validLink(link))) {
      return issue('education', `Complete or remove the unfinished link in Education ${index + 1}.`)
    }
  }

  for (const [index, entry] of (document.experience ?? []).entries()) {
    if (!entry.title?.trim()) {
      return issue('experience', `Enter a role for Experience ${index + 1}, or remove the entry.`)
    }
    if ((entry.bullets ?? []).some((item) => !item.text?.trim())) {
      return issue('experience', `Complete or remove the empty bullet in Experience ${index + 1}.`)
    }
  }

  for (const [index, entry] of (document.projects ?? []).entries()) {
    if (!entry.name?.trim()) {
      return issue('projects', `Enter a name for Project ${index + 1}, or remove the entry.`)
    }
    if ((entry.links ?? []).some((link) => !validLink(link))) {
      return issue('projects', `Complete or remove the unfinished link in Project ${index + 1}.`)
    }
    if ((entry.bullets ?? []).some((item) => !item.text?.trim())) {
      return issue('projects', `Complete or remove the empty bullet in Project ${index + 1}.`)
    }
  }

  for (const [index, entry] of (document.achievements ?? []).entries()) {
    if (!entry.text?.trim()) {
      return issue('achievements', `Describe Achievement ${index + 1}, or remove the entry.`)
    }
    if (entry.url && !validUrl(entry.url)) {
      return issue('achievements', `Enter a valid evidence link for Achievement ${index + 1}, or leave it blank.`)
    }
  }

  for (const [index, group] of (document.skills ?? []).entries()) {
    if (!group.label?.trim() || (group.skills ?? []).length === 0) {
      return issue('skills', `Complete the category and skills for Skill group ${index + 1}, or remove the group.`)
    }
  }
  return null
}

function issue(section: EditorTab, message: string): ResumeDraftIssue {
  return { section, message }
}

function optionalText(value: string | null | undefined): string | null {
  return value?.trim() || null
}

function validEmail(value: string | null | undefined): boolean {
  return Boolean(value?.trim() && EMAIL.test(value.trim()))
}

function validPhone(value: string | null | undefined): boolean {
  return Boolean(value?.trim() && value.trim().length >= 3)
}

function validUrl(value: string | null | undefined): boolean {
  return normalizeResumeUrl(value) !== null
}

function validLink(link: StructuredResumeLink): boolean {
  return Boolean(link.label.trim() && validUrl(link.url))
}

function cleanLink(link: StructuredResumeLink): StructuredResumeLink {
  return { ...link, label: link.label.trim(), url: normalizeResumeUrl(link.url)! }
}

export function normalizeResumeUrl(value: string | null | undefined): string | null {
  const trimmed = value?.trim()
  if (!trimmed) return null
  if (HTTP_URL.test(trimmed)) return trimmed
  if (BARE_DOMAIN_URL.test(trimmed)) return `https://${trimmed}`
  return null
}

function hasCustomEntryContent(entry: NonNullable<StructuredResume['custom_sections']>[number]['entries'][number]): boolean {
  return Boolean(
    entry.heading?.trim()
    || entry.subheading?.trim()
    || entry.description?.trim()
    || entry.links.length
    || entry.bullets.some((bullet) => bullet.text.trim()),
  )
}

export function defaultSectionTitle(sectionType: NonNullable<StructuredResume['section_layout']>[number]['section_type']): string {
  return {
    summary: 'Summary',
    education: 'Education',
    experience: 'Experience',
    projects: 'Projects',
    achievements: 'Achievements',
    skills: 'Skills',
    custom: 'Custom section',
  }[sectionType]
}

function hasSectionContent(document: StructuredResume, section: ResumeSection): boolean {
  if (section === 'summary') return Boolean(document.summary?.trim())
  return Array.isArray(document[section]) && document[section].length > 0
}

export function createResumeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    return `${prefix}-${suffix}`
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 11)}`
}

export function truncateSnippet(value: string, maxLength = 50): string {
  const cleaned = value.replace(/\s+/g, ' ').trim()
  if (cleaned.length <= maxLength) return cleaned
  return `${cleaned.slice(0, maxLength - 1)}…`
}

export interface ApplySuggestionResult {
  updated: StructuredResume
  applied: boolean
  section: BuiltInEditorTab
  parentTitle?: string
  bulletId?: string
  message: string
  snippet: string
}

function wordTokens(text: string): Set<string> {
  const words = normalizeEvidence(text).split(/[^a-z0-9]+/).filter(Boolean)
  return new Set(words)
}

function tokenSimilarity(a: string, b: string): number {
  const setA = wordTokens(a)
  const setB = wordTokens(b)
  if (setA.size === 0 || setB.size === 0) return 0
  let intersection = 0
  for (const token of setA) {
    if (setB.has(token)) intersection += 1
  }
  return intersection / Math.max(setA.size, setB.size)
}

export function applyBulletImprovementToResume(
  document: StructuredResume,
  improvement: BulletImprovement,
): ApplySuggestionResult {
  const next = structuredClone(document)
  const originalNorm = normalizeEvidence(improvement.original)
  const snippet = truncateSnippet(improvement.improved, 50)

  // 1. Try exact match in experience
  for (const entry of next.experience) {
    for (const bullet of entry.bullets) {
      if (normalizeEvidence(bullet.text) === originalNorm) {
        bullet.text = improvement.improved
        const parentTitle = entry.organization || entry.title || 'Experience'
        return {
          updated: next,
          applied: true,
          section: 'experience',
          parentTitle,
          bulletId: bullet.id,
          message: `Applied to Experience: ${parentTitle}`,
          snippet,
        }
      }
    }
  }

  // 2. Try exact match in projects
  for (const entry of next.projects) {
    for (const bullet of entry.bullets) {
      if (normalizeEvidence(bullet.text) === originalNorm) {
        bullet.text = improvement.improved
        const parentTitle = entry.name || 'Projects'
        return {
          updated: next,
          applied: true,
          section: 'projects',
          parentTitle,
          bulletId: bullet.id,
          message: `Applied to Projects: ${parentTitle}`,
          snippet,
        }
      }
    }
  }

  // 3. Try high token similarity (> 0.55) or substring match
  let bestMatch: {
    section: 'experience' | 'projects'
    parentTitle: string
    bullet: { id: string; text: string }
    score: number
  } | null = null

  for (const entry of next.experience) {
    for (const bullet of entry.bullets) {
      const bulletNorm = normalizeEvidence(bullet.text)
      const sim = (bulletNorm.includes(originalNorm) || originalNorm.includes(bulletNorm))
        ? 0.95
        : tokenSimilarity(bullet.text, improvement.original)
      if (sim > 0.55 && (!bestMatch || sim > bestMatch.score)) {
        bestMatch = {
          section: 'experience',
          parentTitle: entry.organization || entry.title || 'Experience',
          bullet,
          score: sim,
        }
      }
    }
  }

  for (const entry of next.projects) {
    for (const bullet of entry.bullets) {
      const bulletNorm = normalizeEvidence(bullet.text)
      const sim = (bulletNorm.includes(originalNorm) || originalNorm.includes(bulletNorm))
        ? 0.95
        : tokenSimilarity(bullet.text, improvement.original)
      if (sim > 0.55 && (!bestMatch || sim > bestMatch.score)) {
        bestMatch = {
          section: 'projects',
          parentTitle: entry.name || 'Projects',
          bullet,
          score: sim,
        }
      }
    }
  }

  if (bestMatch) {
    bestMatch.bullet.text = improvement.improved
    return {
      updated: next,
      applied: true,
      section: bestMatch.section,
      parentTitle: bestMatch.parentTitle,
      bulletId: bestMatch.bullet.id,
      message: `Applied to ${bestMatch.section === 'experience' ? 'Experience' : 'Projects'}: ${bestMatch.parentTitle}`,
      snippet,
    }
  }

  // 4. Fallback: add as a new bullet to the first experience entry (or project if no experience)
  if (next.experience.length > 0) {
    const newBulletId = createResumeId('bullet')
    next.experience[0].bullets.push({ id: newBulletId, text: improvement.improved })
    const parentTitle = next.experience[0].organization || next.experience[0].title || 'Experience'
    return {
      updated: next,
      applied: true,
      section: 'experience',
      parentTitle,
      bulletId: newBulletId,
      message: `Applied to Experience: ${parentTitle}`,
      snippet,
    }
  }

  if (next.projects.length > 0) {
    const newBulletId = createResumeId('bullet')
    next.projects[0].bullets.push({ id: newBulletId, text: improvement.improved })
    const parentTitle = next.projects[0].name || 'Projects'
    return {
      updated: next,
      applied: true,
      section: 'projects',
      parentTitle,
      bulletId: newBulletId,
      message: `Applied to Projects: ${parentTitle}`,
      snippet,
    }
  }

  const newBulletId = createResumeId('bullet')
  next.experience.push({
    id: createResumeId('experience'),
    title: 'Experience',
    organization: '',
    bullets: [{ id: newBulletId, text: improvement.improved }],
  })
  return {
    updated: next,
    applied: true,
    section: 'experience',
    parentTitle: 'Experience',
    bulletId: newBulletId,
    message: 'Applied to Experience',
    snippet,
  }
}

export function applyAdditionToResume(
  document: StructuredResume,
  addition: ResumeAddition,
): ApplySuggestionResult {
  const next = structuredClone(document)
  const targetSection = addition.section.trim().toLowerCase()
  const snippet = truncateSnippet(addition.add, 50)

  if (targetSection === 'skills') {
    const rawSkills = addition.add
      .replace(/^[*\-–—•◦▪‣+]+\s*/, '')
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)

    if (next.skills.length === 0) {
      const newGroupId = createResumeId('skill-group')
      next.skills.push({
        id: newGroupId,
        label: 'Technical Skills',
        skills: rawSkills.length > 0 ? rawSkills : [addition.add.trim()],
      })
      return {
        updated: next,
        applied: true,
        section: 'skills',
        bulletId: newGroupId,
        message: 'Added to Skills',
        snippet,
      }
    }

    const existing = new Set(next.skills[0].skills.map((s) => s.toLowerCase()))
    const toAdd = rawSkills.filter((s) => !existing.has(s.toLowerCase()))
    if (toAdd.length > 0) {
      next.skills[0].skills.push(...toAdd)
    } else if (rawSkills.length === 0 && !existing.has(addition.add.trim().toLowerCase())) {
      next.skills[0].skills.push(addition.add.trim())
    }

    return {
      updated: next,
      applied: true,
      section: 'skills',
      bulletId: next.skills[0].id,
      message: 'Added to Skills',
      snippet,
    }
  }

  if (targetSection === 'summary') {
    if (next.summary?.trim()) {
      next.summary = `${next.summary.trim()} ${addition.add.trim()}`
    } else {
      next.summary = addition.add.trim()
    }
    return {
      updated: next,
      applied: true,
      section: 'summary',
      message: 'Added to Summary',
      snippet,
    }
  }

  if (targetSection === 'projects') {
    const newBulletId = createResumeId('bullet')
    if (next.projects.length > 0) {
      next.projects[0].bullets.push({ id: newBulletId, text: addition.add.trim() })
      const parentTitle = next.projects[0].name || 'Projects'
      return {
        updated: next,
        applied: true,
        section: 'projects',
        parentTitle,
        bulletId: newBulletId,
        message: `Added to Projects: ${parentTitle}`,
        snippet,
      }
    }
    next.projects.push({
      id: createResumeId('projects'),
      name: 'Project',
      technologies: [],
      links: [],
      bullets: [{ id: newBulletId, text: addition.add.trim() }],
    })
    return {
      updated: next,
      applied: true,
      section: 'projects',
      parentTitle: 'Project',
      bulletId: newBulletId,
      message: 'Added to Projects',
      snippet,
    }
  }

  if (targetSection === 'achievements') {
    const newAchId = createResumeId('achievement')
    next.achievements.push({
      id: newAchId,
      text: addition.add.trim(),
      url: null,
    })
    return {
      updated: next,
      applied: true,
      section: 'achievements',
      bulletId: newAchId,
      message: 'Added to Achievements',
      snippet,
    }
  }

  const newBulletId = createResumeId('bullet')
  if (next.experience.length > 0) {
    next.experience[0].bullets.push({ id: newBulletId, text: addition.add.trim() })
    const parentTitle = next.experience[0].organization || next.experience[0].title || 'Experience'
    return {
      updated: next,
      applied: true,
      section: 'experience',
      parentTitle,
      bulletId: newBulletId,
      message: `Added to Experience: ${parentTitle}`,
      snippet,
    }
  }

  next.experience.push({
    id: createResumeId('experience'),
    title: 'Experience',
    organization: '',
    bullets: [{ id: newBulletId, text: addition.add.trim() }],
  })
  return {
    updated: next,
    applied: true,
    section: 'experience',
    parentTitle: 'Experience',
    bulletId: newBulletId,
    message: 'Added to Experience',
    snippet,
  }
}