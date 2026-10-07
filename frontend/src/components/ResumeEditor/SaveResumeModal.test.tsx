import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import SaveResumeModal from './SaveResumeModal'

describe('SaveResumeModal', () => {
  it('does not render when isOpen is false', () => {
    render(
      <SaveResumeModal
        isOpen={false}
        initialName="My Resume"
        saving={false}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders with initialName and autofocuses input when open', () => {
    render(
      <SaveResumeModal
        isOpen={true}
        initialName="Jane Doe's resume"
        saving={false}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    )
    expect(screen.getByRole('dialog', { name: 'Name your resume' })).toBeInTheDocument()
    const input = screen.getByLabelText('Resume name')
    expect(input).toHaveValue("Jane Doe's resume")
  })

  it('submits trimmed name on save', () => {
    const onSave = vi.fn()
    render(
      <SaveResumeModal
        isOpen={true}
        initialName="Jane Doe's resume"
        saving={false}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    )
    const input = screen.getByLabelText('Resume name')
    fireEvent.change(input, { target: { value: '  Software Engineer 2026  ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    expect(onSave).toHaveBeenCalledWith('Software Engineer 2026')
  })

  it('shows error if submitted with empty name', () => {
    const onSave = vi.fn()
    render(
      <SaveResumeModal
        isOpen={true}
        initialName=""
        saving={false}
        onClose={vi.fn()}
        onSave={onSave}
      />,
    )
    const input = screen.getByLabelText('Resume name')
    fireEvent.change(input, { target: { value: '   ' } })
    fireEvent.submit(input.closest('form')!)

    expect(screen.getByRole('alert')).toHaveTextContent('Please give your resume a name.')
    expect(onSave).not.toHaveBeenCalled()
  })

  it('calls onClose when cancel or escape is pressed', () => {
    const onClose = vi.fn()
    render(
      <SaveResumeModal
        isOpen={true}
        initialName="My Resume"
        saving={false}
        onClose={onClose}
        onSave={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledOnce()

    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('disables controls while saving is in progress', () => {
    render(
      <SaveResumeModal
        isOpen={true}
        initialName="My Resume"
        saving={true}
        onClose={vi.fn()}
        onSave={vi.fn()}
      />,
    )
    expect(screen.getByLabelText('Resume name')).toBeDisabled()
    expect(screen.getByRole('button', { name: /Saving.../ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
  })
})
