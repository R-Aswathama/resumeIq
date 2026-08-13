import type { ResumeSection, StructuredResume, StructuredResumeLink } from '../../types'
import type { EditorTab } from './types'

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

export function synchronizeResumeSectionOrder(document: StructuredResume): StructuredResume {
  if (document.schema_version === '2') return document
  const missingSections = CONTENT_SECTIONS.filter(
    (section) => hasSectionContent(document, section) && !document.section_order.includes(section),
  )
  if (missingSections.length === 0) return document
  return {
    ...document,
    section_order: [...document.section_order, ...missingSections],
  }
}

export function prepareResumeForPreview(document: StructuredResume): StructuredResume | null {
  const fullName = document.contact.full_name.trim()
  if (!fullName) return null

  return synchronizeResumeSectionOrder({
    ...structuredClone(document),
    contact: {
      full_name: fullName,
      email: validEmail(document.contact.email) ? document.contact.email!.trim() : null,
      phone: validPhone(document.contact.phone) ? document.contact.phone!.trim() : null,
      location: optionalText(document.contact.location),
      links: document.contact.links.filter(validLink).map(cleanLink),
    },
    summary: optionalText(document.summary),
    education: document.education.flatMap((entry) => {
      const institution = entry.institution.trim()
      const credential = entry.credential.trim()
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
        details: entry.details.filter((item) => item.text.trim()).map((item) => ({ ...item, text: item.text.trim() })),
      }]
    }),
    experience: document.experience.flatMap((entry) => {
      const organization = optionalText(entry.organization)
      const title = entry.title.trim()
      if (!title) return []
      return [{
        ...entry,
        organization,
        title,
        title_bold: Boolean(entry.title_bold),
        location: optionalText(entry.location),
        start_date: optionalText(entry.start_date),
        end_date: optionalText(entry.end_date),
        bullets: entry.bullets.filter((item) => item.text.trim()).map((item) => ({ ...item, text: item.text.trim() })),
      }]
    }),
    projects: document.projects.flatMap((entry) => {
      const name = entry.name.trim()
      if (!name) return []
      return [{
        ...entry,
        name,
        subtitle: optionalText(entry.subtitle),
        location: optionalText(entry.location),
        start_date: optionalText(entry.start_date),
        end_date: optionalText(entry.end_date),
        summary: optionalText(entry.summary),
        links: entry.links.filter(validLink).map(cleanLink),
        technologies: entry.technologies.map((item) => item.trim()).filter(Boolean),
        bullets: entry.bullets.filter((item) => item.text.trim()).map((item) => ({ ...item, text: item.text.trim() })),
      }]
    }),
    achievements: document.achievements.flatMap((entry) => {
      const text = entry.text.trim()
      if (!text) return []
      return [{ ...entry, text, url: normalizeResumeUrl(entry.url) }]
    }),
    skills: document.skills.flatMap((group) => {
      const label = group.label.trim()
      const skills = group.skills.map((item) => item.trim()).filter(Boolean)
      if (!label || skills.length === 0) return []
      return [{ ...group, label, skills }]
    }),
    custom_sections: document.custom_sections?.map((section) => ({
      ...section,
      entries: section.entries.flatMap((entry) => {
        const cleaned = {
          ...entry,
          heading: optionalText(entry.heading),
          subheading: optionalText(entry.subheading),
          location: optionalText(entry.location),
          start_date: optionalText(entry.start_date),
          end_date: optionalText(entry.end_date),
          description: optionalText(entry.description),
          links: entry.links.filter(validLink).map(cleanLink),
          bullets: entry.bullets
            .filter((item) => item.text.trim())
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
      title: item.title.trim() || defaultSectionTitle(item.section_type),
    })),
  })
}

export function prepareResumeForSubmission(document: StructuredResume): ResumePreparationResult {
  const issue = firstDraftIssue(document)
  if (issue) return { document: null, issue }
  return { document: prepareResumeForPreview(document)!, issue: null }
}

function firstDraftIssue(document: StructuredResume): ResumeDraftIssue | null {
  if (!document.contact.full_name.trim()) {
    return issue('contact', 'Enter your full name before saving.')
  }
  if (document.contact.email && !validEmail(document.contact.email)) {
    return issue('contact', 'Enter a valid professional email or leave it blank.')
  }
  if (document.contact.phone && !validPhone(document.contact.phone)) {
    return issue('contact', 'Enter a valid phone number or leave it blank.')
  }
  if (document.contact.links.some((link) => !validLink(link))) {
    return issue('contact', 'Complete or remove the unfinished contact link.')
  }

  if (document.schema_version === '2') {
    for (const [index, item] of (document.section_layout ?? []).entries()) {
      if (!item.title.trim()) {
        return issue('sections', `Enter a title for Section ${index + 1}.`)
      }
    }
    for (const section of document.custom_sections ?? []) {
      const layout = document.section_layout?.find((item) => item.section_id === section.id)
      const sectionName = layout?.title.trim() || 'Custom section'
      if (section.entries.length === 0) {
        return issue('sections', `Add an entry to ${sectionName}, or remove the section.`)
      }
      for (const [index, entry] of section.entries.entries()) {
        if (!hasCustomEntryContent(entry)) {
          return issue('sections', `Complete or remove Entry ${index + 1} in ${sectionName}.`)
        }
        if (entry.links.some((link) => !validLink(link))) {
          return issue('sections', `Complete or remove the unfinished link in ${sectionName}, Entry ${index + 1}.`)
        }
        if (entry.bullets.some((bullet) => !bullet.text.trim())) {
          return issue('sections', `Complete or remove the empty bullet in ${sectionName}, Entry ${index + 1}.`)
        }
      }
    }
  }

  for (const [index, entry] of document.education.entries()) {
    if (!entry.institution.trim() || !entry.credential.trim()) {
      return issue('education', `Complete the institution and credential for Education ${index + 1}, or remove the entry.`)
    }
    if (entry.details.some((item) => !item.text.trim())) {
      return issue('education', `Complete or remove the empty detail in Education ${index + 1}.`)
    }
    if (entry.links?.some((link) => !validLink(link))) {
      return issue('education', `Complete or remove the unfinished link in Education ${index + 1}.`)
    }
  }

  for (const [index, entry] of document.experience.entries()) {
    if (!entry.title.trim()) {
      return issue('experience', `Enter a role for Experience ${index + 1}, or remove the entry.`)
    }
    if (entry.bullets.some((item) => !item.text.trim())) {
      return issue('experience', `Complete or remove the empty bullet in Experience ${index + 1}.`)
    }
  }

  for (const [index, entry] of document.projects.entries()) {
    if (!entry.name.trim()) {
      return issue('projects', `Enter a name for Project ${index + 1}, or remove the entry.`)
    }
    if (entry.links.some((link) => !validLink(link))) {
      return issue('projects', `Complete or remove the unfinished link in Project ${index + 1}.`)
    }
    if (entry.bullets.some((item) => !item.text.trim())) {
      return issue('projects', `Complete or remove the empty bullet in Project ${index + 1}.`)
    }
  }

  for (const [index, entry] of document.achievements.entries()) {
    if (!entry.text.trim()) {
      return issue('achievements', `Describe Achievement ${index + 1}, or remove the entry.`)
    }
    if (entry.url && !validUrl(entry.url)) {
      return issue('achievements', `Enter a valid evidence link for Achievement ${index + 1}, or leave it blank.`)
    }
  }

  for (const [index, group] of document.skills.entries()) {
    if (!group.label.trim() || group.skills.length === 0) {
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

function defaultSectionTitle(sectionType: NonNullable<StructuredResume['section_layout']>[number]['section_type']): string {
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
  return document[section].length > 0
}