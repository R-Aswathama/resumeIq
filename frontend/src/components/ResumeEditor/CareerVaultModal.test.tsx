import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import * as client from '../../api/client'
import CareerVaultModal from './CareerVaultModal'

describe('CareerVaultModal', () => {
  it('loads and displays existing vault content', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Led search indexing pipeline at Microsoft. Scaled to 2.4M queries.',
      updated_at: '2026-10-09T10:00:00Z',
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    expect(await screen.findByDisplayValue(/Led search indexing pipeline at Microsoft/)).toBeInTheDocument()
    expect(screen.getByText(/10 words/)).toBeInTheDocument()
  })

  it('saves vault content when Save Vault button is clicked', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Initial notes',
      updated_at: null,
    })
    const updateSpy = vi.spyOn(client, 'updateCareerVault').mockResolvedValue({
      raw_content: 'Updated notes with $120k savings',
      updated_at: '2026-10-09T12:00:00Z',
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    const textarea = await screen.findByDisplayValue('Initial notes')
    fireEvent.change(textarea, { target: { value: 'Updated notes with $120k savings' } })

    const saveButton = screen.getByRole('button', { name: 'Save Vault' })
    fireEvent.click(saveButton)

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('Updated notes with $120k savings')
    })
    expect(await screen.findByText(/Vault saved securely!/)).toBeInTheDocument()
  })

  it('invokes onUpgradeWithVault when user clicks Upgrade Resume with Vault', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Ready vault notes',
      updated_at: null,
    })
    vi.spyOn(client, 'updateCareerVault').mockResolvedValue({
      raw_content: 'Ready vault notes',
      updated_at: '2026-10-09T12:00:00Z',
    })
    const onUpgrade = vi.fn()

    render(
      <CareerVaultModal
        open={true}
        onClose={vi.fn()}
        onUpgradeWithVault={onUpgrade}
      />,
    )

    const upgradeBtn = await screen.findByRole('button', { name: /Upgrade Resume with Vault/ })
    fireEvent.click(upgradeBtn)

    await waitFor(() => {
      expect(onUpgrade).toHaveBeenCalled()
    })
  })

  it('toggles maximize mode when maximize button is clicked', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Notes here',
      updated_at: null,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    const maximizeBtn = await screen.findByTitle('Expand full screen')
    expect(maximizeBtn).toBeInTheDocument()

    fireEvent.click(maximizeBtn)
    expect(screen.getByTitle('Restore normal size')).toBeInTheDocument()

    fireEvent.click(screen.getByTitle('Restore normal size'))
    expect(screen.getByTitle('Expand full screen')).toBeInTheDocument()
  })

  it('toggles font family between Sans and Mono', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Notes here',
      updated_at: null,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    const fontBtn = await screen.findByTitle('Switch to Monospace font')
    expect(fontBtn).toHaveTextContent('Sans')

    fireEvent.click(fontBtn)
    expect(screen.getByTitle('Switch to Proportional (Sans) font')).toHaveTextContent('Mono')
  })

  it('toggles search and reports match count', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Optimized Kubernetes cluster and deployed Kubernetes ingress',
      updated_at: null,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    // Wait for content to load
    await screen.findByDisplayValue(/Optimized Kubernetes/)

    const searchToggle = screen.getByTitle('Search notes')
    fireEvent.click(searchToggle)

    const searchInput = screen.getByPlaceholderText('Find in vault notes...')
    fireEvent.change(searchInput, { target: { value: 'Kubernetes' } })

    expect(screen.getByText('2 matches')).toBeInTheDocument()
  })

  it('inserts quick templates into vault content', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Existing text',
      updated_at: null,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    // Wait for content to load
    await screen.findByDisplayValue('Existing text')

    const projectTemplateBtn = screen.getByRole('button', { name: '+ Project Impact' })
    fireEvent.click(projectTemplateBtn)

    const textarea = screen.getByDisplayValue(/• \[Project Name\]/) as HTMLTextAreaElement
    expect(textarea).toBeInTheDocument()
    expect(textarea.value).toContain('Existing text')
    expect(textarea.value).toContain('Quantifiable Impact:')
  })


  it('saves vault on Cmd+S / Ctrl+S keyboard shortcut', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Initial text',
      updated_at: null,
    })
    const updateSpy = vi.spyOn(client, 'updateCareerVault').mockResolvedValue({
      raw_content: 'Modified text',
      updated_at: '2026-10-09T14:00:00Z',
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    const textarea = await screen.findByDisplayValue('Initial text')
    fireEvent.change(textarea, { target: { value: 'Modified text' } })

    fireEvent.keyDown(window, { key: 's', metaKey: true })

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('Modified text')
    })
    expect(await screen.findByText(/Vault saved securely!/)).toBeInTheDocument()
  })

  it('closes popup when backdrop is clicked', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Notes here',
      updated_at: null,
    })
    const onClose = vi.fn()

    render(<CareerVaultModal open={true} onClose={onClose} />)

    const dialog = await screen.findByRole('dialog')
    const backdrop = dialog.parentElement!

    fireEvent.click(backdrop)

    expect(onClose).toHaveBeenCalled()
  })

  it('renders outline drawer with parsed headings and section count', async () => {
    const raw = `## Microsoft (2022-2025)
Led indexing.

### Search Pipeline Project
Redesigned architecture.

### Sev-1 Outage Post-Mortem
Mitigated database connection leak.`

    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: raw,
      updated_at: null,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    expect(await screen.findByText('Document Outline')).toBeInTheDocument()
    expect(screen.getByText('Microsoft (2022-2025)')).toBeInTheDocument()
    expect(screen.getByText('Search Pipeline Project')).toBeInTheDocument()
    expect(screen.getByText('Sev-1 Outage Post-Mortem')).toBeInTheDocument()
  })

  it('jumps to section in textarea when outline item is clicked', async () => {
    const raw = `Introduction notes here.

## Project Cosmos
Details about Cosmos distributed storage.`

    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: raw,
      updated_at: null,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    const sectionBtn = await screen.findByRole('button', { name: /Project Cosmos/ })
    fireEvent.click(sectionBtn)

    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement
    expect(document.activeElement).toBe(textarea)
    expect(textarea.selectionStart).toBe(raw.indexOf('## Project Cosmos'))
  })

  it('filters outline sections when category chips are clicked', async () => {
    const raw = `## Microsoft (2022-2025)
Work notes.

### Sev-1 Incident MTTR
Mitigation notes.`

    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: raw,
      updated_at: null,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    await screen.findByText('Document Outline')
    expect(screen.getByText('Microsoft (2022-2025)')).toBeInTheDocument()
    expect(screen.getByText('Sev-1 Incident MTTR')).toBeInTheDocument()

    // Filter by incident (count 1)
    const incidentFilter = screen.getByTestId('outline-filter-incident')
    fireEvent.click(incidentFilter)
    expect(screen.getByText('Sev-1 Incident MTTR')).toBeInTheDocument()
    expect(screen.queryByText('Microsoft (2022-2025)')).not.toBeInTheDocument()
  })

  it('toggles outline drawer visibility when outline button is clicked', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: '## Microsoft\nNotes',
      updated_at: null,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    expect(await screen.findByText('Document Outline')).toBeInTheDocument()

    const toggleBtn = screen.getByTitle('Hide Document Outline')
    fireEvent.click(toggleBtn)

    expect(screen.queryByText('Document Outline')).not.toBeInTheDocument()

    const showBtn = screen.getByTitle('Show Document Outline')
    fireEvent.click(showBtn)

    expect(screen.getByText('Document Outline')).toBeInTheDocument()
  })
})



