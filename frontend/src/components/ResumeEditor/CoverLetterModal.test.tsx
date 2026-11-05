import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { CoverLetter } from '../../types'
import CoverLetterModal from './CoverLetterModal'

const letter: CoverLetter = { body: 'Dear Hiring Manager,\n\nI am excited to apply.\n\nSincerely,\nRahul' }

describe('CoverLetterModal', () => {
  it('generates with the chosen tone and length from a job link', () => {
    const onGenerate = vi.fn()
    render(<CoverLetterModal loading={false} letter={null} error={null} onGenerate={onGenerate} onClose={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'https://careers.example.com/job/1' } })
    fireEvent.change(screen.getByLabelText('Tone'), { target: { value: 'conversational' } })
    fireEvent.change(screen.getByLabelText('Length'), { target: { value: 'long' } })
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))

    expect(onGenerate).toHaveBeenCalledWith({ jdUrl: 'https://careers.example.com/job/1', tone: 'conversational', length: 'long', useVault: true })
  })

  it('can toggle off Career Vault inclusion', () => {
    const onGenerate = vi.fn()
    render(<CoverLetterModal loading={false} letter={null} error={null} onGenerate={onGenerate} onClose={vi.fn()} />)

    fireEvent.change(screen.getByLabelText('Job description'), { target: { value: 'https://careers.example.com/job/1' } })
    fireEvent.click(screen.getByLabelText(/Weave Career Vault war stories/))
    fireEvent.click(screen.getByRole('button', { name: 'Generate' }))

    expect(onGenerate).toHaveBeenCalledWith({ jdUrl: 'https://careers.example.com/job/1', tone: 'formal', length: 'medium', useVault: false })
  })

  it('shows the generated letter with copy and download actions and Career Vault story badge', () => {
    const enrichedLetter: CoverLetter = {
      ...letter,
      vault_story_used: 'Architected Kafka event streaming handling 2.4M QPS',
    }
    render(<CoverLetterModal loading={false} letter={enrichedLetter} error={null} onGenerate={vi.fn()} onClose={vi.fn()} />)

    expect(screen.getByText(/I am excited to apply/)).toBeInTheDocument()
    expect(screen.getByText(/Enhanced with Career Vault Story:/)).toBeInTheDocument()
    expect(screen.getByText(/"Architected Kafka event streaming handling 2.4M QPS"/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download .txt' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download .md' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download .pdf' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Download .docx' })).toBeInTheDocument()
  })

  it('copies the letter to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.assign(navigator, { clipboard: { writeText } })
    render(<CoverLetterModal loading={false} letter={letter} error={null} onGenerate={vi.fn()} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Copy' }))

    await waitFor(() => expect(writeText).toHaveBeenCalledWith(letter.body))
  })

  it('saves the letter to the resume when onSave is provided', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined)
    render(<CoverLetterModal loading={false} letter={letter} error={null} onGenerate={vi.fn()} onSave={onSave} onClose={vi.fn()} />)

    fireEvent.click(screen.getByRole('button', { name: 'Save cover letter' }))

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(letter.body))
    expect(await screen.findByRole('button', { name: 'Saved' })).toBeInTheDocument()
  })

  it('hides the save action when onSave is not provided', () => {
    render(<CoverLetterModal loading={false} letter={letter} error={null} onGenerate={vi.fn()} onClose={vi.fn()} />)

    expect(screen.queryByRole('button', { name: 'Save cover letter' })).not.toBeInTheDocument()
  })

  it('closes when pressing Escape or clicking backdrop', () => {
    const onClose = vi.fn()
    const { container } = render(<CoverLetterModal loading={false} letter={letter} error={null} onGenerate={vi.fn()} onClose={onClose} />)

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)

    // Click backdrop
    const backdrop = container.firstChild as HTMLElement
    fireEvent.click(backdrop)
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
