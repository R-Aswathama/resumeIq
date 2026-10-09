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
})
