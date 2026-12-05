import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StructuredResume } from '../../types'
import CareerVaultDrawer from './CareerVaultDrawer'

const mocks = vi.hoisted(() => ({
  getCareerVault: vi.fn(),
}))

vi.mock('../../api/client', () => mocks)

function sampleDoc(): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: 'Jane Doe', email: 'jane@example.com', links: [] },
    summary: null,
    education: [],
    experience: [
      {
        id: 'exp-1',
        organization: 'Acme Corp',
        title: 'Software Engineer',
        bullets: [{ id: 'b-1', text: 'Built APIs.' }],
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'System Design Simulator',
        links: [],
        technologies: [],
        bullets: [],
      },
    ],
    achievements: [],
    skills: [],
    custom_sections: [],
    section_order: ['summary', 'education', 'experience', 'projects', 'achievements', 'skills'],
  }
}

describe('CareerVaultDrawer', () => {
  afterEach(() => vi.unstubAllGlobals())
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads Career Vault highlights, filters by search/metrics, and inserts into the active section', async () => {
    mocks.getCareerVault.mockResolvedValue({
      raw_content: `## Acme Corp (2023-2025)
- Scaled billing pipeline to 2M daily requests, cutting p99 latency by 45%.
- Mentored onboarding engineers across backend squads.

### System Design Simulator
- Built visual architecture latency simulator adopted by 400+ engineers.`,
      updated_at: '2026-01-01T00:00:00Z',
    })

    const onInsertSnippet = vi.fn()
    render(
      <CareerVaultDrawer
        open
        activeTab="experience"
        document={sampleDoc()}
        onInsertSnippet={onInsertSnippet}
        onOpenFullVault={vi.fn()}
        onClose={vi.fn()}
      />,
    )

    expect(await screen.findByText(/Scaled billing pipeline to 2M daily requests/)).toBeInTheDocument()
    expect(screen.getByText('Experience: Acme Corp')).toBeInTheDocument()

    // Filter by Metrics only hides non-metric bullet
    fireEvent.click(screen.getByRole('button', { name: 'Metrics' }))
    expect(screen.queryByText(/Mentored onboarding engineers/)).not.toBeInTheDocument()
    expect(screen.getByText(/Scaled billing pipeline to 2M daily requests/)).toBeInTheDocument()

    // Click Insert on the first highlight
    const insertButtons = screen.getAllByRole('button', { name: 'Insert' })
    fireEvent.click(insertButtons[0])
    expect(onInsertSnippet).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('Scaled billing pipeline to 2M daily requests'),
      }),
      expect.objectContaining({
        section: 'experience',
        entryId: 'exp-1',
      }),
    )
  })

  it('tracks existing notes per destination and preserves an explicitly empty filter', async () => {
    mocks.getCareerVault.mockResolvedValue({
      raw_content: '',
      records: [{ id: 'note-1', title: 'Engineering', bullet: 'Built APIs.', category: 'Experience' }],
    })
    const doc = sampleDoc()
    doc.experience.push({ id: 'exp-2', title: 'Second role', bullets: [] })
    const insert = vi.fn()
    render(<CareerVaultDrawer open activeTab="experience" document={doc} onInsertSnippet={insert}
      onOpenFullVault={vi.fn()} onClose={vi.fn()} />)

    expect(await screen.findByRole('button', { name: 'Already added' })).toBeDisabled()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Insert' }))
    expect(insert).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ entryId: 'exp-2' }))

    fireEvent.click(screen.getByRole('button', { name: 'Projects' }))
    const search = screen.getByRole('searchbox')
    fireEvent.change(search, { target: { value: 'API' } })
    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByRole('button', { name: 'Projects' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: /Show all/ }))
    expect(screen.getByText('Built APIs.')).toBeVisible()
  })

  it.each(['missing', 'denied', 'allowed'])('handles %s clipboard access for the selected note', async mode => {
    const writeText = vi.fn().mockImplementation(async () => {
      if (mode === 'denied') throw new Error('Access denied')
    })
    vi.stubGlobal('navigator', Object.create(navigator, {
      clipboard: { value: mode === 'missing' ? undefined : { writeText } },
    }))
    const text = 'Built the reporting pipeline.'
    mocks.getCareerVault.mockResolvedValue({
      records: [{ id: 'note-1', category: 'Experience', title: 'Engineering', bullet: text }],
    })
    render(<CareerVaultDrawer open activeTab="experience" document={sampleDoc()}
      onInsertSnippet={vi.fn()} onOpenFullVault={vi.fn()} onClose={vi.fn()} />)
    const button = await screen.findByRole('button', { name: 'Copy Vault highlight' })
    fireEvent.click(button)
    if (mode === 'allowed') {
      expect(await screen.findByRole('button', { name: 'Copied Vault highlight' })).toBe(button)
      expect(writeText).toHaveBeenCalledWith(text)
      return
    }
    const field = await screen.findByLabelText('Copy the selected text manually') as HTMLTextAreaElement
    expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe(text)
    expect(field).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(button).toHaveFocus()
  })

  it('shows an empty state with CTA when Career Vault has no saved notes', async () => {
    mocks.getCareerVault.mockResolvedValue({ raw_content: '', updated_at: null })
    const onOpenFullVault = vi.fn()
    const onClose = vi.fn()

    render(
      <CareerVaultDrawer
        open
        activeTab="projects"
        document={sampleDoc()}
        onInsertSnippet={vi.fn()}
        onOpenFullVault={onOpenFullVault}
        onClose={onClose}
      />,
    )

    expect(await screen.findByText('Your Career Vault is empty')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Open Career Vault' }))
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledOnce()
      expect(onOpenFullVault).toHaveBeenCalledOnce()
    })
  })
})
