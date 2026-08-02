import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import AnalyzeForm from './AnalyzeForm'

vi.mock('../auth/AuthContext', () => ({ useAuth: () => ({ loading: false }) }))
vi.mock('../api/client', () => ({ analyze: vi.fn() }))

function renderForm() {
  return render(
    <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AnalyzeForm />
    </MemoryRouter>,
  )
}

describe('AnalyzeForm', () => {
  it('associates visible labels with each native input', () => {
    renderForm()

    expect(screen.getByLabelText('Your resume')).toHaveAttribute('type', 'file')
    expect(screen.getByLabelText('Your resume')).toHaveAttribute('accept', '.pdf,.docx,.txt,.md')
    expect(screen.getByLabelText('Job description')).toHaveAttribute('id', 'job-description-text')
    expect(screen.getByRole('button', { name: 'Analyze my readiness →' })).toHaveAccessibleDescription('Add a resume and job description to continue.')
  })

  it('updates the associated job-description field when the input method changes', () => {
    renderForm()

    fireEvent.click(screen.getByRole('button', { name: 'Job link' }))

    expect(screen.getByRole('button', { name: 'Job link' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Job description')).toHaveAttribute('id', 'job-description-url')
  })
})