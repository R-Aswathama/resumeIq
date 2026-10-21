import { describe, expect, it } from 'vitest'
import type { AnalysisResult, PlacementSuggestion, ResumeReview, StructuredResume } from '../../types'
import { getResumeSectionGuidance, isCleanSkill, documentHasSkill } from './resumeGuidance'

function document(): StructuredResume {
  return {
    schema_version: '1',
    contact: { full_name: 'Jane Doe', links: [] },
    summary: 'Backend engineer building reliable systems.',
    education: [{
      id: 'education-1',
      institution: 'Example University',
      credential: 'B.S. Computer Science',
      details: [{ id: 'education-detail-1', text: 'Completed distributed systems coursework.' }],
    }],
    experience: [{
      id: 'experience-1',
      organization: 'Example Corp',
      title: 'Software Engineer',
      bullets: [{ id: 'experience-bullet-1', text: 'Built backend services.' }],
    }],
    projects: [{
      id: 'project-1',
      name: 'Campus Planner',
      summary: 'Created a scheduling application.',
      links: [],
      technologies: ['React'],
      bullets: [{ id: 'project-bullet-1', text: 'Deployed the application.' }],
    }],
    achievements: [{ id: 'achievement-1', text: 'Won a regional hackathon.' }],
    skills: [{ id: 'skills-1', label: 'Languages', skills: ['Python'] }],
    section_order: ['summary', 'experience', 'projects', 'education', 'achievements', 'skills'],
  }
}

function guidance(): AnalysisResult {
  return {
    resume_score: 70,
    ats_score: 65,
    experience_match: 66,
    overall_match: 65,
    interview_probability: 60,
    interview_risk: 'Medium',
    referral_ready: false,
    referral_recommendation: 'Not Yet',
    referral_reason: 'Add stronger evidence.',
    strengths: ['Python'],
    missing_skills: ['Kubernetes'],
    missing_projects: ['Build a queue-backed API project.'],
    bullet_improvements: [
      {
        original: '• Built   backend services.',
        improved: 'Built backend services handling verified production traffic.',
      },
      {
        original: 'Created a scheduling application.',
        improved: 'Created a scheduling application used by verified campus groups.',
      },
      {
        original: 'Completed distributed systems coursework.',
        improved: 'Completed distributed systems coursework with a consensus-system project.',
      },
      {
        original: 'Won a regional hackathon.',
        improved: 'Won a regional hackathon among a verified number of teams.',
      },
      {
        original: 'This text is no longer in the draft.',
        improved: 'This rewrite must not be routed to an unrelated section.',
      },
    ],
    resume_additions: [
      { section: 'Summary', add: 'Name the target backend role.', reason: 'Clarifies focus.' },
      { section: 'Education', add: 'Add relevant coursework.', reason: 'Supports the role.' },
      { section: 'Projects', add: 'Add a deployed project link.', reason: 'Shows evidence.' },
    ],
    roadmap: [],
    interview_questions: [],
    summary: 'The draft partially matches the role.',
  }
}

describe('resume section guidance', () => {
  it('routes additions and bullet rewrites only to matching sections', () => {
    const resume = document()
    const result = guidance()

    expect(getResumeSectionGuidance(result, resume, 'contact').count).toBe(0)
    expect(getResumeSectionGuidance(result, resume, 'summary')).toMatchObject({
      count: 1,
      additions: [expect.objectContaining({ section: 'Summary' })],
      bulletImprovements: [],
    })
    expect(getResumeSectionGuidance(result, resume, 'experience')).toMatchObject({
      count: 1,
      bulletImprovements: [expect.objectContaining({ original: '• Built   backend services.' })],
    })
    expect(getResumeSectionGuidance(result, resume, 'education')).toMatchObject({
      count: 2,
      additions: [expect.objectContaining({ section: 'Education' })],
      bulletImprovements: [expect.objectContaining({ original: 'Completed distributed systems coursework.' })],
    })
    expect(getResumeSectionGuidance(result, resume, 'achievements')).toMatchObject({
      count: 1,
      bulletImprovements: [expect.objectContaining({ original: 'Won a regional hackathon.' })],
    })
  })

  it('combines project additions, matched rewrites, and missing project ideas', () => {
    const projects = getResumeSectionGuidance(guidance(), document(), 'projects')

    expect(projects.count).toBe(3)
    expect(projects.additions).toHaveLength(1)
    expect(projects.bulletImprovements).toEqual([
      expect.objectContaining({ original: 'Created a scheduling application.' }),
    ])
    expect(projects.missingProjects).toEqual(['Build a queue-backed API project.'])
  })

  it('counts missing skills only in Skills', () => {
    const result = guidance()
    const resume = document()

    expect(getResumeSectionGuidance(result, resume, 'skills')).toMatchObject({
      count: 1,
      missingSkills: ['Kubernetes'],
    })
    expect(getResumeSectionGuidance(result, resume, 'experience').missingSkills).toEqual([])
  })

  it('surfaces placement suggestions in the target section only', () => {
    const result: AnalysisResult = {
      ...guidance(),
      placement_suggestions: [{
        source_section: 'Achievements',
        target_section: 'Experience',
        source_text: 'Completed a software engineering internship at Microsoft.',
        action: 'expand',
        recommendation: 'Create an Experience entry with role, dates, and bullets.',
        reason: 'An internship is work experience.',
      }],
    }
    const resume = document()

    const experience = getResumeSectionGuidance(result, resume, 'experience')
    expect(experience.placementSuggestions).toHaveLength(1)
    expect(experience.placementSuggestions[0].source_section).toBe('Achievements')
    expect(experience.count).toBe(2)

    expect(getResumeSectionGuidance(result, resume, 'achievements').placementSuggestions).toEqual([])
  })

  it('folds review suggestions into the matching section without a job description', () => {
    const resume = document()
    const review: ResumeReview = {
      strengths: [],
      fixes: [{ section: 'Summary', add: 'Add a 1-2 line summary.', reason: 'Orients the reader.' }],
      bullet_improvements: [{ original: 'Built backend services.', improved: 'Built backend services handling <X> req/s.', reason: 'Quantify.' }],
      placement_suggestions: [{
        source_section: 'Achievements',
        target_section: 'Experience',
        source_text: 'Interned at Microsoft.',
        action: 'expand',
        recommendation: 'Create an Experience entry.',
        reason: 'It is work experience.',
      }],
      summary: 'Solid.',
    }

    const summary = getResumeSectionGuidance(null, resume, 'summary', review)
    expect(summary.additions).toEqual([expect.objectContaining({ add: 'Add a 1-2 line summary.' })])

    const experience = getResumeSectionGuidance(null, resume, 'experience', review)
    expect(experience.placementSuggestions).toHaveLength(1)
    expect(experience.bulletImprovements).toEqual([expect.objectContaining({ original: 'Built backend services.' })])
    expect(experience.count).toBe(2)
  })

  it('does not duplicate a suggestion present in both guidance and review', () => {
    const resume = document()
    const placement: PlacementSuggestion = {
      source_section: 'Achievements',
      target_section: 'Experience',
      source_text: 'Interned at Microsoft.',
      action: 'expand',
      recommendation: 'Create an Experience entry.',
      reason: 'It is work experience.',
    }
    const withGuidance: AnalysisResult = { ...guidance(), placement_suggestions: [placement] }
    const review: ResumeReview = {
      strengths: [], fixes: [], bullet_improvements: [], placement_suggestions: [placement], summary: 'x',
    }

    const experience = getResumeSectionGuidance(withGuidance, resume, 'experience', review)
    const matches = experience.placementSuggestions.filter((suggestion) => suggestion.source_text === 'Interned at Microsoft.')
    expect(matches).toHaveLength(1)
  })

  it('validates clean skills versus observational notes', () => {
    expect(isCleanSkill('Docker')).toBe(true)
    expect(isCleanSkill('Node.js')).toBe(true)
    expect(isCleanSkill('FastAPI')).toBe(true)
    expect(isCleanSkill('Kubernetes')).toBe(true)
    expect(isCleanSkill('.NET Core')).toBe(true)
    expect(isCleanSkill('Professional proficiency in German is not shown')).toBe(false)
    expect(isCleanSkill('Evidence of distributed caching')).toBe(false)
    expect(isCleanSkill('Language: fluent German')).toBe(false)
    expect(isCleanSkill('5+ years experience with Kubernetes')).toBe(false)
    expect(isCleanSkill('Demonstrates active security clearance.')).toBe(false)
    expect(isCleanSkill('A very long skill requirement that exceeds forty characters in total length')).toBe(false)
  })

  it('checks if a document contains a skill case-insensitively', () => {
    const resume = document()
    expect(documentHasSkill(resume, 'Python')).toBe(true)
    expect(documentHasSkill(resume, 'python')).toBe(true)
    expect(documentHasSkill(resume, 'PYTHON')).toBe(true)
    expect(documentHasSkill(resume, 'Kubernetes')).toBe(false)
    expect(documentHasSkill(null, 'Python')).toBe(false)
  })
})

