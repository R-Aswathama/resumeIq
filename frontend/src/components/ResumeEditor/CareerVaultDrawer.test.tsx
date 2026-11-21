import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
