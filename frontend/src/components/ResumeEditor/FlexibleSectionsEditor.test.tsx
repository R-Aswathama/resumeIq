import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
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

function Harness({ onSelectTab }: { onSelectTab?: (tab: string) => void }) {
  const [document, setDocument] = useState(flexibleDocument())
  return (
    <>
      <FlexibleSectionsEditor document={document} onChange={setDocument} onSelectTab={onSelectTab} />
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

  it('adds and renames a custom section in the layout and provides Edit content button', () => {
    const onSelectTab = vi.fn()
    render(<Harness onSelectTab={onSelectTab} />)

    fireEvent.click(screen.getByRole('button', { name: 'Add custom section' }))
    expect(onSelectTab).toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Section title 7'), { target: { value: 'Certifications' } })

    const custom = state().custom_sections?.[0]
    expect(state().section_layout?.[6]).toMatchObject({
      section_type: 'custom',
      title: 'Certifications',
      visible: true,
    })
    expect(custom).toBeDefined()

    const editBtn = screen.getByRole('button', { name: 'Edit content →' })
    expect(editBtn).toBeInTheDocument()
    fireEvent.click(editBtn)
    expect(onSelectTab).toHaveBeenLastCalledWith(custom?.id)
  })

  it('removes custom section from layout and custom_sections list', () => {
    render(<Harness />)

    fireEvent.click(screen.getByRole('button', { name: 'Add custom section' }))
    expect(state().custom_sections).toHaveLength(1)
    expect(state().section_layout).toHaveLength(7)

    fireEvent.click(screen.getByRole('button', { name: 'Remove Custom section' }))
    expect(state().custom_sections).toHaveLength(0)
    expect(state().section_layout).toHaveLength(6)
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
    expect(screen.getByRole('button', { name: /Restore default/i })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /Restore default/i }))
    expect(state().section_layout?.[0].title).toBe('Summary')
  })
})
