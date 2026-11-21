import { describe, expect, it } from 'vitest'
import type { StructuredResume } from '../../types'
import {
  applyAdditionToResume,
  applyBulletImprovementToResume,
  prepareResumeForPreview,
  prepareResumeForSubmission,
  synchronizeResumeSectionOrder,
} from './resumeDraft'

function document(): StructuredResume {
  return {
    schema_version: '2',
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

  it('normalizes bare public link domains to HTTPS for preview and save', () => {
    const source = document()
    source.contact.links = [
      { id: 'linkedin', label: ' LinkedIn ', url: ' www.linkedin.com/in/jane-doe ' },
      { id: 'github', label: ' GitHub ', url: 'github.com/jane-doe' },
    ]

    const preview = prepareResumeForPreview(source)
    const submission = prepareResumeForSubmission(source)

    expect(preview?.contact.links).toEqual([
      { id: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/in/jane-doe' },
      { id: 'github', label: 'GitHub', url: 'https://github.com/jane-doe' },
    ])
    expect(submission.issue).toBeNull()
    expect(submission.document?.contact.links).toEqual(preview?.contact.links)
  })

  it('continues to reject non-HTTP resume links', () => {
    const source = document()
    source.contact.links = [
      { id: 'unsafe', label: 'Portfolio', url: 'javascript:alert(1)' },
    ]

    expect(prepareResumeForPreview(source)?.contact.links).toEqual([])
    expect(prepareResumeForSubmission(source)).toEqual({
      document: null,
      issue: {
        section: 'contact',
        message: 'Complete or remove the unfinished contact link.',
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

  it('preserves flexible layout and normalizes custom and optional content', () => {
    const source: StructuredResume = {
      ...document(),
      schema_version: '2',
      education: [{
        id: 'education-1',
        institution: ' Example University ',
        credential: ' B.S. Computer Science ',
        gpa: ' 3.8/4.0 ',
        honors: [' Dean\'s List '],
        coursework: [' Distributed Systems '],
        links: [],
        details: [],
      }],
      custom_sections: [{
        id: 'custom-certifications',
        entries: [{
          id: 'certification-1',
          heading: ' Cloud Certification ',
          description: ' Verified cloud skills. ',
          links: [],
          bullets: [],
        }],
      }],
      section_layout: [
        { section_id: 'summary', section_type: 'summary', title: 'Profile', visible: true },
        { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
        { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
        { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
        { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
        { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: false },
        { section_id: 'custom-certifications', section_type: 'custom', title: 'Certifications', visible: true },
      ],
    }

    const preview = prepareResumeForPreview(source)

    expect(preview?.section_layout).toEqual(source.section_layout)
    expect(preview?.education[0]).toMatchObject({
      institution: 'Example University',
      credential: 'B.S. Computer Science',
      gpa: '3.8/4.0',
      honors: ["Dean's List"],
      coursework: ['Distributed Systems'],
    })
    expect(preview?.custom_sections?.[0].entries[0]).toMatchObject({
      heading: 'Cloud Certification',
      description: 'Verified cloud skills.',
    })
  })

  it('returns actionable errors for unfinished flexible section content', () => {
    const source: StructuredResume = {
      ...document(),
      schema_version: '2',
      custom_sections: [{
        id: 'custom-certifications',
        entries: [{ id: 'custom-entry-1', heading: '', links: [], bullets: [] }],
      }],
      section_layout: [
        { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
        { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
        { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
        { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
        { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
        { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
        { section_id: 'custom-certifications', section_type: 'custom', title: 'Certifications', visible: true },
      ],
    }

    expect(prepareResumeForSubmission(source)).toEqual({
      document: null,
      issue: {
        section: 'sections',
        message: 'Complete or remove Entry 1 in Certifications.',
      },
    })
  })

  it('blocks an empty custom section before save', () => {
    const source: StructuredResume = {
      ...document(),
      schema_version: '2',
      custom_sections: [{ id: 'custom-leadership', entries: [] }],
      section_layout: [
        { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
        { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
        { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
        { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
        { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
        { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
        { section_id: 'custom-leadership', section_type: 'custom', title: 'Leadership', visible: true },
      ],
    }

    expect(prepareResumeForSubmission(source)).toEqual({
      document: null,
      issue: {
        section: 'sections',
        message: 'Add an entry to Leadership, or remove the section.',
      },
    })
  })

  it('allows blank section titles for preview and submission without reverting to defaults', () => {
    const source: StructuredResume = {
      ...document(),
      schema_version: '2',
      summary: 'Experienced developer.',
      section_layout: [
        { section_id: 'summary', section_type: 'summary', title: '', visible: true },
        { section_id: 'education', section_type: 'education', title: '   ', visible: true },
        { section_id: 'experience', section_type: 'experience', title: 'Work History', visible: true },
        { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
        { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
        { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
      ],
    }

    const preview = prepareResumeForPreview(source)
    expect(preview?.section_layout?.[0].title).toBe('')
    expect(preview?.section_layout?.[1].title).toBe('')

    const submission = prepareResumeForSubmission(source)
    expect(submission.issue).toBeNull()
    expect(submission.document?.section_layout?.[0].title).toBe('')
    expect(submission.document?.section_layout?.[1].title).toBe('')
  })
})

describe('1-Click Apply Suggestion to Resume', () => {
  it('applies bullet improvement to matching experience bullet', () => {
    const doc = document()
    doc.experience.push({
      id: 'exp-1',
      organization: 'Microsoft',
      title: 'Software Engineer',
      bullets: [
        { id: 'b-1', text: 'Worked on backend APIs.' },
        { id: 'b-2', text: 'Built user authentication service.' },
      ],
    })

    const result = applyBulletImprovementToResume(doc, {
      original: 'Worked on backend APIs.',
      improved: 'Architected high-throughput REST APIs handling 10k req/sec with 99.9% uptime.',
      reason: 'Quantify metrics.',
    })

    expect(result.applied).toBe(true)
    expect(result.section).toBe('experience')
    expect(result.parentTitle).toBe('Microsoft')
    expect(result.bulletId).toBe('b-1')
    expect(result.message).toBe('Applied to Experience: Microsoft')
    expect(result.updated.experience[0].bullets[0].text).toBe(
      'Architected high-throughput REST APIs handling 10k req/sec with 99.9% uptime.',
    )
    expect(result.updated.experience[0].bullets[1].text).toBe('Built user authentication service.')
  })

  it('applies bullet improvement to matching project bullet', () => {
    const doc = document()
    doc.projects.push({
      id: 'proj-1',
      name: 'Distributed Cache',
      technologies: ['Go', 'Redis'],
      links: [],
      bullets: [{ id: 'pb-1', text: 'Created a cache in Go.' }],
    })

    const result = applyBulletImprovementToResume(doc, {
      original: 'Created a cache in Go.',
      improved: 'Engineered in-memory distributed LRU cache in Go with sub-millisecond retrieval.',
    })

    expect(result.applied).toBe(true)
    expect(result.section).toBe('projects')
    expect(result.parentTitle).toBe('Distributed Cache')
    expect(result.bulletId).toBe('pb-1')
    expect(result.message).toBe('Applied to Projects: Distributed Cache')
    expect(result.updated.projects[0].bullets[0].text).toBe(
      'Engineered in-memory distributed LRU cache in Go with sub-millisecond retrieval.',
    )
  })

  it('matches bullet with token similarity even when punctuation or casing differs', () => {
    const doc = document()
    doc.experience.push({
      id: 'exp-1',
      organization: 'Stripe',
      title: 'Infrastructure Intern',
      bullets: [{ id: 'b-stripe', text: '• Built automated CI/CD pipeline using GitHub Actions and Docker.' }],
    })

    const result = applyBulletImprovementToResume(doc, {
      original: 'Built automated CI/CD pipeline with GitHub Actions & Docker',
      improved: 'Automated CI/CD workflows across 14 services via GitHub Actions and Docker, reducing build times by 40%.',
    })

    expect(result.applied).toBe(true)
    expect(result.bulletId).toBe('b-stripe')
    expect(result.parentTitle).toBe('Stripe')
    expect(result.updated.experience[0].bullets[0].text).toContain('Automated CI/CD workflows')
  })

  it('appends new bullet to experience if original text is not found', () => {
    const doc = document()
    doc.experience.push({
      id: 'exp-1',
      organization: 'Amazon',
      title: 'SDE',
      bullets: [{ id: 'b-1', text: 'Existing unrelated bullet.' }],
    })

    const result = applyBulletImprovementToResume(doc, {
      original: 'Completely different bullet not in resume.',
      improved: 'Spearheaded event-driven AWS Lambda microservice processing 2M events daily.',
    })

    expect(result.applied).toBe(true)
    expect(result.section).toBe('experience')
    expect(result.parentTitle).toBe('Amazon')
    expect(result.updated.experience[0].bullets).toHaveLength(2)
    expect(result.updated.experience[0].bullets[1].text).toContain('Spearheaded event-driven AWS Lambda')
  })

  it('applies skills addition to existing skills group without duplicates', () => {
    const doc = document()
    doc.skills.push({
      id: 'skill-grp-1',
      label: 'Languages & Frameworks',
      skills: ['TypeScript', 'React'],
    })

    const result = applyAdditionToResume(doc, {
      section: 'Skills',
      add: 'Docker, Kubernetes, React',
      reason: 'Required for DevOps roles.',
    })

    expect(result.applied).toBe(true)
    expect(result.section).toBe('skills')
    expect(result.message).toBe('Added to Skills')
    expect(result.updated.skills[0].skills).toEqual(['TypeScript', 'React', 'Docker', 'Kubernetes'])
  })

  it('creates a new skills group when resume has no skills', () => {
    const doc = document()

    const result = applyAdditionToResume(doc, {
      section: 'Skills',
      add: 'Python, FastAPI, PostgreSQL',
      reason: 'Key technologies required for backend roles.',
    })

    expect(result.applied).toBe(true)
    expect(result.section).toBe('skills')
    expect(result.updated.skills).toHaveLength(1)
    expect(result.updated.skills[0].skills).toEqual(['Python', 'FastAPI', 'PostgreSQL'])
  })

  it('applies summary addition by appending to summary', () => {
    const doc = document()
    doc.summary = 'Passionate software engineer.'

    const result = applyAdditionToResume(doc, {
      section: 'Summary',
      add: 'Track record of architecting scalable distributed systems.',
      reason: 'Highlights system design background.',
    })

    expect(result.applied).toBe(true)
    expect(result.section).toBe('summary')
    expect(result.updated.summary).toBe(
      'Passionate software engineer. Track record of architecting scalable distributed systems.',
    )
  })

  it('applies experience addition as a new bullet to top experience entry', () => {
    const doc = document()
    doc.experience.push({
      id: 'exp-1',
      organization: 'Google',
      title: 'SWE Intern',
      bullets: [{ id: 'b-1', text: 'Bullet 1.' }],
    })

    const result = applyAdditionToResume(doc, {
      section: 'Experience',
      add: 'Optimized BigQuery ETL queries, trimming pipeline runtimes by 35%.',
      reason: 'Adds measurable scope to project work.',
    })

    expect(result.applied).toBe(true)
    expect(result.section).toBe('experience')
    expect(result.parentTitle).toBe('Google')
    expect(result.message).toBe('Added to Experience: Google')
    expect(result.updated.experience[0].bullets).toHaveLength(2)
    expect(result.updated.experience[0].bullets[1].text).toBe(
      'Optimized BigQuery ETL queries, trimming pipeline runtimes by 35%.',
    )
  })
})