import { describe, expect, it } from 'vitest'
import type { StructuredResume } from '../../types'
import {
  prepareResumeForPreview,
  prepareResumeForSubmission,
  synchronizeResumeSectionOrder,
} from './resumeDraft'

function document(): StructuredResume {
  return {
    schema_version: '1',
    contact: { full_name: ' Jane Doe ', email: ' jane@example.com ', links: [] },
    summary: null,
    education: [],
    experience: [],
    projects: [],
    achievements: [],
    skills: [],
    section_order: ['education', 'experience', 'projects', 'skills', 'achievements', 'summary'],
  }
}

describe('resume draft preparation', () => {
  it('keeps unfinished rows and blank items out of live preview', () => {
    const source = document()
    source.contact.links.push({ id: 'link-1', label: '', url: '' })
    source.education.push({ id: 'education-1', institution: '', credential: '', details: [] })
    source.experience.push({ id: 'experience-1', organization: '', title: '', bullets: [] })
    source.projects.push({ id: 'project-1', name: '', summary: null, links: [], technologies: [], bullets: [] })
    source.achievements.push({ id: 'achievement-1', text: '' })
    source.skills.push({ id: 'skills-1', label: '', skills: [] })

    const preview = prepareResumeForPreview(source)

    expect(preview?.contact).toEqual({
      full_name: 'Jane Doe',
      email: 'jane@example.com',
      phone: null,
      location: null,
      links: [],
    })
    expect(preview?.education).toEqual([])
    expect(preview?.experience).toEqual([])
    expect(preview?.projects).toEqual([])
    expect(preview?.achievements).toEqual([])
    expect(preview?.skills).toEqual([])
  })

  it('returns an actionable section error instead of silently dropping draft content', () => {
    const source = document()
    source.experience.push({ id: 'experience-1', organization: '', title: '', bullets: [] })

    expect(prepareResumeForSubmission(source)).toEqual({
      document: null,
      issue: {
        section: 'experience',
        message: 'Enter a role for Experience 1, or remove the entry.',
      },
    })
  })

  it('keeps an experience with a role when the organization is blank', () => {
    const source = document()
    source.experience.push({
      id: 'experience-1',
      organization: '   ',
      title: ' Software Engineering Consultant ',
      title_bold: true,
      bullets: [],
    })

    const preview = prepareResumeForPreview(source)
    const submission = prepareResumeForSubmission(source)

    expect(preview?.experience[0]).toMatchObject({
      organization: null,
      title: 'Software Engineering Consultant',
      title_bold: true,
    })
    expect(submission.issue).toBeNull()
    expect(submission.document?.experience[0]).toMatchObject({
      organization: null,
      title: 'Software Engineering Consultant',
      title_bold: true,
    })
  })

  it('appends populated sections missing from an imported resume order', () => {
    const source = document()
    source.section_order = ['education', 'experience', 'projects', 'skills']
    source.summary = 'Software engineer building reliable systems.'
    source.achievements.push({ id: 'achievement-1', text: 'Won a regional hackathon.' })

    const synchronized = synchronizeResumeSectionOrder(source)
    const preview = prepareResumeForPreview(source)

    expect(synchronized.section_order).toEqual([
      'education',
      'experience',
      'projects',
      'skills',
      'summary',
      'achievements',
    ])
    expect(preview?.section_order).toEqual(synchronized.section_order)
  })

  it('adds a newly started blank section to the editor order without rendering blank content', () => {
    const source = document()
    source.section_order = ['education', 'experience', 'projects', 'skills']
    source.achievements.push({ id: 'achievement-1', text: '' })

    const synchronized = synchronizeResumeSectionOrder(source)
    const preview = prepareResumeForPreview(synchronized)

    expect(synchronized.section_order).toContain('achievements')
    expect(preview?.achievements).toEqual([])
  })
})