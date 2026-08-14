import { useState } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { StructuredResume } from '../../types'
import type { BuiltInEditorTab } from './types'
import ResumeSectionEditor from './ResumeSectionEditor'

function baseDocument(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Test User', email: null, links: [] },
    summary: null,
    education: [{ id: 'edu-1', institution: 'Example University', credential: 'B.S.', coursework: [], honors: [], links: [], details: [] }],
    experience: [],
    projects: [{ id: 'proj-1', name: 'Demo', summary: null, links: [], technologies: [], bullets: [] }],
    achievements: [],
    skills: [{ id: 'skill-1', label: 'Languages', skills: [] }],
    section_order: ['summary', 'experience', 'projects', 'education', 'achievements', 'skills'],
  }
}

function Harness({ tab }: { tab: BuiltInEditorTab }) {
  const [document, setDocument] = useState<StructuredResume>(baseDocument)
  return <ResumeSectionEditor activeTab={tab} document={document} onChange={setDocument} guidance={null} flexible />
}

describe('ResumeSectionEditor comma-separated fields', () => {
  it('keeps spaces and commas while typing Technologies', () => {
    render(<Harness tab="projects" />)
    const input = screen.getByLabelText('Technologies (comma separated)')

    fireEvent.change(input, { target: { value: 'React ' } })
    expect(input).toHaveValue('React ')

    fireEvent.change(input, { target: { value: 'React, ' } })
    expect(input).toHaveValue('React, ')

    fireEvent.change(input, { target: { value: 'React, Node' } })
    expect(input).toHaveValue('React, Node')
  })

  it('keeps spaces while typing Relevant coursework', () => {
    render(<Harness tab="education" />)
    const input = screen.getByLabelText('Relevant coursework (comma separated)')

    fireEvent.change(input, { target: { value: 'Operating ' } })
    expect(input).toHaveValue('Operating ')

    fireEvent.change(input, { target: { value: 'Operating system' } })
    expect(input).toHaveValue('Operating system')
  })

  it('keeps spaces and commas while typing Skills', () => {
    render(<Harness tab="skills" />)
    const input = screen.getByLabelText('Skills')

    fireEvent.change(input, { target: { value: 'Operating ' } })
    expect(input).toHaveValue('Operating ')

    fireEvent.change(input, { target: { value: 'Operating system, ' } })
    expect(input).toHaveValue('Operating system, ')
  })
})
