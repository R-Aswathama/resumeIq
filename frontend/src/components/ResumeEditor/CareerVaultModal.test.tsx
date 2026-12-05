import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as client from '../../api/client'
import CareerVaultModal from './CareerVaultModal'

describe('CareerVaultModal', () => {
  afterEach(() => vi.restoreAllMocks())

  it('loads and displays existing vault content', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      revision: 'loaded-revision',
      raw_content: 'Led search indexing pipeline at Microsoft. Scaled to 2.4M queries.',
      updated_at: '2026-10-09T10:00:00Z',
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    expect(await screen.findByDisplayValue(/Led search indexing pipeline at Microsoft/)).toBeInTheDocument()
    expect(screen.getByText(/10 words/)).toBeInTheDocument()
  })

  it('saves vault content when Save Vault button is clicked', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      revision: 'loaded-revision',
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
      expect(updateSpy).toHaveBeenCalledWith('Updated notes with $120k savings', 'loaded-revision')
    })
    expect(await screen.findByText(/Vault saved securely!/)).toBeInTheDocument()
  })

  it('preserves the draft through a conflict and saves the reviewed text against the latest revision', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      raw_content: 'Original notes', updated_at: null, revision: 'first',
    })
    const save = vi.spyOn(client, 'updateCareerVault')
      .mockRejectedValueOnce(new client.VaultConflictError('Notes saved by the other tab', 'second'))
      .mockResolvedValueOnce({ raw_content: 'Merged notes', updated_at: null, revision: 'third' })
    render(<CareerVaultModal open onClose={vi.fn()} />)
    const draft = await screen.findByDisplayValue('Original notes')
    fireEvent.change(draft, { target: { value: 'My local draft' } })
    const button = screen.getByRole('button', { name: 'Save Vault' })
    fireEvent.click(button)
    expect(await screen.findByText('Notes saved by the other tab')).toBeInTheDocument()
    expect(draft).toHaveValue('My local draft')
    expect(button).toBeDisabled()
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    expect(save).toHaveBeenCalledTimes(1)
    fireEvent.change(draft, { target: { value: 'Merged notes' } })
    fireEvent.click(screen.getByRole('button', { name: /reviewed the saved notes/ }))
    fireEvent.click(button)
    await waitFor(() => expect(save).toHaveBeenLastCalledWith('Merged notes', 'second'))
  })

  it('blocks saving after a failed read and allows the user to retry', async () => {
    vi.spyOn(client, 'getCareerVault').mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({
      raw_content: 'Existing notes', updated_at: null, revision: 'first',
    })
    const save = vi.spyOn(client, 'updateCareerVault')
    render(<CareerVaultModal open onClose={vi.fn()} />)
    const retry = await screen.findByRole('button', { name: 'Retry loading Vault' })
    expect(screen.getByRole('button', { name: 'Save Vault' })).toBeDisabled()
    fireEvent.keyDown(window, { key: 's', ctrlKey: true })
    expect(save).not.toHaveBeenCalled()
    fireEvent.click(retry)
    expect(await screen.findByDisplayValue('Existing notes')).toBeInTheDocument()
  })

  it('invokes onUpgradeWithVault when user clicks Upgrade Resume with Vault', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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
      expect(updateSpy).toHaveBeenCalledWith('Modified text', 'loaded-revision')
    })
    expect(await screen.findByText(/Vault saved securely!/)).toBeInTheDocument()
  })

  it('closes popup when backdrop is clicked', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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
      revision: 'loaded-revision',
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

  it('imports text from an uploaded document and appends it to vault content', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      revision: 'loaded-revision',
      raw_content: 'Existing initial notes.',
      updated_at: null,
    })
    const importSpy = vi.spyOn(client, 'importVaultDocument').mockResolvedValue({
      extracted_text: 'Imported brag sheet text with $150k metrics.',
      filename: 'brag_sheet.docx',
      character_count: 44,
      word_count: 7,
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    await screen.findByDisplayValue('Existing initial notes.')

    const fileInput = screen.getByTestId('vault-file-input')
    const file = new File(['dummy content'], 'brag_sheet.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })

    fireEvent.change(fileInput, { target: { files: [file] } })

    await waitFor(() => {
      expect(importSpy).toHaveBeenCalledWith(file)
    })

    expect(await screen.findByText(/Imported "brag_sheet.docx" \(7 words\)/)).toBeInTheDocument()
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement
    expect(textarea.value).toContain('Existing initial notes.')
    expect(textarea.value).toContain('Imported from brag_sheet.docx')
    expect(textarea.value).toContain('Imported brag sheet text with $150k metrics.')
  })

  it('polishes vault content with AI, reviews comparison, and applies polished notes', async () => {
    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      revision: 'loaded-revision',
      raw_content: 'Raw messy notes with def foo(): pass and 2.4M queries.',
      updated_at: null,
    })
    const polishSpy = vi.spyOn(client, 'polishCareerVault').mockResolvedValue({
      polished_content: '## 🏢 Microsoft\n### 🚀 Search Pipeline\n- Scaled queries to 2.4M.',
      original_word_count: 50,
      polished_word_count: 20,
      reduction_percentage: 60.0,
      removed_code_blocks_count: 2,
      summary: 'Stripped 2 code blocks and organized into standard sections.',
    })
    const updateSpy = vi.spyOn(client, 'updateCareerVault').mockResolvedValue({
      raw_content: '## 🏢 Microsoft\n### 🚀 Search Pipeline\n- Scaled queries to 2.4M.',
      updated_at: '2026-10-22T21:00:00Z',
    })

    render(<CareerVaultModal open={true} onClose={vi.fn()} />)

    await screen.findByDisplayValue(/Raw messy notes/)

    const polishBtn = screen.getByRole('button', { name: /Polish with AI/ })
    fireEvent.click(polishBtn)

    await waitFor(() => {
      expect(polishSpy).toHaveBeenCalledWith('Raw messy notes with def foo(): pass and 2.4M queries.')
    })

    // Polish dialog should appear
    expect(await screen.findByText('AI Career Vault Polish & Code Reducer')).toBeInTheDocument()
    expect(screen.getByText(/50 → 20 words/)).toBeInTheDocument()
    expect(screen.getByText(/2 code blocks \/ traces stripped/)).toBeInTheDocument()
    expect(screen.getByText('Stripped 2 code blocks and organized into standard sections.')).toBeInTheDocument()

    // Apply to Career Vault
    const applyBtn = screen.getByRole('button', { name: 'Apply to Career Vault' })
    fireEvent.click(applyBtn)

    await waitFor(() => {
      expect(updateSpy).toHaveBeenCalledWith('## 🏢 Microsoft\n### 🚀 Search Pipeline\n- Scaled queries to 2.4M.', 'loaded-revision')
    })

    // Dialog should be dismissed and textarea updated
    expect(screen.queryByText('AI Career Vault Polish & Code Reducer')).not.toBeInTheDocument()
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement
    expect(textarea.value).toBe('## 🏢 Microsoft\n### 🚀 Search Pipeline\n- Scaled queries to 2.4M.')
  })

  it('surfaces weak accomplishments missing metrics, previews an XYZ rewrite, and saves it back to Vault (#157)', async () => {
    const raw = `## Acme Cloud\n- Improved database query speed across billing endpoints.\n- Cut search latency by 45% across 2M daily queries.`
    const enrichedBullet = 'Accelerated database query speed across billing endpoints, achieving 40% faster p99 latency across 3M daily queries.'
    const expectedSaved = `## Acme Cloud\n- ${enrichedBullet}\n- Cut search latency by 45% across 2M daily queries.`

    vi.spyOn(client, 'getCareerVault').mockResolvedValue({
      revision: 'loaded-revision',
      raw_content: raw,
      updated_at: '2026-10-22T20:00:00Z',
    })
    const scanSpy = vi.spyOn(client, 'scanVaultWeakMetrics').mockResolvedValue({
      weak_bullets: [
        {
          id: 'vault-weak-1',
          line_index: 1,
          section_title: 'Acme Cloud',
          original: 'Improved database query speed across billing endpoints.',
          reason: 'No measurable outcome detected yet.',
          questions: [
            {
              id: 'speed',
              question: 'By what percentage or time did speed or latency improve?',
              placeholder: 'e.g., 40% faster queries',
              metric_type: 'Performance',
            },
            {
              id: 'scale',
              question: 'What was the request, data, or user scale?',
              placeholder: 'e.g., 2M daily queries',
              metric_type: 'Scale',
            },
          ],
        },
      ],
      total_bullets_scanned: 2,
      quantified_count: 1,
      summary: 'Found 1 accomplishment that can be strengthened with metrics.',
    })
    const enrichSpy = vi.spyOn(client, 'enrichVaultMetricBullet').mockResolvedValue({
      original: 'Improved database query speed across billing endpoints.',
      enriched: enrichedBullet,
      metrics_incorporated: ['40%', '3M'],
      xyz_breakdown: 'X/Z: Accelerated database query speed | Y: 40% faster p99 latency',
      reason: 'Upgraded into Google XYZ format using only your verified metrics.',
    })
    const updateSpy = vi.spyOn(client, 'updateCareerVault').mockResolvedValue({
      raw_content: expectedSaved,
      updated_at: '2026-10-22T21:00:00Z',
    })
    const onBulletEnriched = vi.fn()

    render(<CareerVaultModal open={true} onClose={vi.fn()} onBulletEnriched={onBulletEnriched} />)

    // Inline alert highlights 1 accomplishment missing metrics
    const alertBar = await screen.findByRole('region', { name: 'Accomplishments missing metrics' })
    expect(alertBar).toHaveTextContent('1 accomplishment can be strengthened with metrics.')

    // Open Impact Metric Prompter modal
    fireEvent.click(screen.getByRole('button', { name: 'Add metrics' }))
    await waitFor(() => expect(scanSpy).toHaveBeenCalledWith(raw))

    const speedInput = await screen.findByLabelText('By what percentage or time did speed or latency improve?')
    const scaleInput = screen.getByLabelText('What was the request, data, or user scale?')
    fireEvent.change(speedInput, { target: { value: '40% faster p99 latency' } })
    fireEvent.change(scaleInput, { target: { value: '3M daily queries' } })

    fireEvent.click(screen.getByRole('button', { name: 'Preview XYZ rewrite' }))
    await waitFor(() => expect(enrichSpy).toHaveBeenCalledWith({
      original_bullet: 'Improved database query speed across billing endpoints.',
      section_title: 'Acme Cloud',
      answers: [
        { question: 'By what percentage or time did speed or latency improve?', answer: '40% faster p99 latency' },
        { question: 'What was the request, data, or user scale?', answer: '3M daily queries' },
      ],
    }))

    const preview = await screen.findByRole('region', { name: 'XYZ bullet preview' })
    expect(preview).toHaveTextContent(enrichedBullet)

    fireEvent.click(screen.getByRole('button', { name: 'Apply & save to Vault' }))
    await waitFor(() => expect(updateSpy).toHaveBeenCalledWith(expectedSaved, 'loaded-revision'))
    expect(onBulletEnriched).toHaveBeenCalledWith(
      'Improved database query speed across billing endpoints.',
      enrichedBullet,
    )
  })
})




