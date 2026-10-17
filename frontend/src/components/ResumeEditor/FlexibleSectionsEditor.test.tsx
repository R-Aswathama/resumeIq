import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { StructuredResume } from '../../types'
import FlexibleSectionsEditor from './FlexibleSectionsEditor'

function flexibleDocument(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Jane Doe', links: [] },
    summary: 'Software engineer building secure systems.',
    education: [],
    experience: [],
    projects: [],
    achievements: [],
    skills: [],
    custom_sections: [],
    section_layout: [
      { section_id: 'summary', section_type: 'summary', title: 'Summary', visible: true },
      { section_id: 'education', section_type: 'education', title: 'Education', visible: true },
      { section_id: 'experience', section_type: 'experience', title: 'Experience', visible: true },
      { section_id: 'projects', section_type: 'projects', title: 'Projects', visible: true },
      { section_id: 'achievements', section_type: 'achievements', title: 'Achievements', visible: true },
      { section_id: 'skills', section_type: 'skills', title: 'Skills', visible: true },
    ],
    section_order: ['summary', 'education', 'experience', 'projects', 'achievements', 'skills'],
  }
}

function Harness() {
  const [document, setDocument] = useState(flexibleDocument())
  return (
    <>
      <FlexibleSectionsEditor document={document} onChange={setDocument} />
      <pre data-testid="document-state">{JSON.stringify(document)}</pre>
    </>
  )
}

function state(): StructuredResume {
  return JSON.parse(screen.getByTestId('document-state').textContent ?? '{}') as StructuredResume
}

describe('FlexibleSectionsEditor', () => {
  it('renames, hides, and reorders built-in sections without deleting content', () => {
    render(<Harness />)

    fireEvent.change(screen.getByLabelText('Section title 1'), { target: { value: 'Profile' } })
    fireEvent.click(screen.getByLabelText('Show Profile in PDF'))
    fireEvent.click(screen.getByRole('button', { name: 'Move Profile later' }))

    expect(state().summary).toBe('Software engineer building secure systems.')
    expect(state().section_layout?.[0]).toMatchObject({ section_id: 'education' })
    expect(state().section_layout?.[1]).toMatchObject({
      section_id: 'summary',
      title: 'Profile',
      visible: false,
    })
  })

  it('adds and edits a custom section with duplicate-safe entry IDs', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: 'Add custom section' }))
    fireEvent.change(screen.getByLabelText('Section title 7'), { target: { value: 'Certifications' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))
    fireEvent.change(screen.getByLabelText('Certifications entry 1 heading'), {
      target: { value: 'Cloud Developer Certification' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add bullet' }))
    fireEvent.change(screen.getByLabelText('Certifications entry 1 bullet 1'), {
      target: { value: 'Validated cloud application development skills.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate Certifications entry 1' }))

    const custom = state().custom_sections?.[0]
    expect(state().section_layout?.[6]).toMatchObject({
      section_type: 'custom',
      title: 'Certifications',
      visible: true,
    })
    expect(custom?.entries).toHaveLength(2)
    expect(custom?.entries[0].heading).toBe('Cloud Developer Certification')
    expect(custom?.entries[0].bullets[0].text).toBe('Validated cloud application development skills.')
    expect(custom?.entries[1].id).not.toBe(custom?.entries[0].id)
    expect(custom?.entries[1].bullets[0].id).not.toBe(custom?.entries[0].bullets[0].id)
  })

  it('labels custom entry fields with the section name', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: 'Add custom section' }))
    fireEvent.change(screen.getByLabelText('Section title 7'), { target: { value: 'ChildHood' } })
    fireEvent.click(screen.getByRole('button', { name: 'Add entry' }))

    expect(screen.getByLabelText('ChildHood entry 1 heading')).toBeInTheDocument()
    expect(screen.queryByLabelText('Custom entry 1 heading')).not.toBeInTheDocument()
  })

  it('allows clearing a section title to hide the header and renders helpful placeholder', () => {
    render(<Harness />)

    const titleInput = screen.getByLabelText('Section title 1')
    expect(titleInput).toHaveAttribute('placeholder', 'Summary (leave blank to hide header)')

    fireEvent.change(titleInput, { target: { value: '' } })
    expect(state().section_layout?.[0].title).toBe('')
  })

  it('toggles section heading omission via Hide header and Restore default buttons', () => {
    render(<Harness />)

    const hideButtons = screen.getAllByRole('button', { name: 'Hide header' })
    fireEvent.click(hideButtons[0]) // hide summary

    expect(state().section_layout?.[0].title).toBe('')
    expect(screen.getByRole('button', { name: 'Restore default' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Restore default' }))
    expect(state().section_layout?.[0].title).toBe('Summary')
  })
})

