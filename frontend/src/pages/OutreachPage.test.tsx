import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import OutreachPage from './OutreachPage'

const mocks = vi.hoisted(() => ({
  getManualResumes: vi.fn(),
  getManualResume: vi.fn(),
  getResumeDocument: vi.fn(),
  importManualResume: vi.fn(),
  generateOutreach: vi.fn(),
  generateReportOutreach: vi.fn(),
  signIn: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  user: { id: 'user-1', display_name: 'Rahul Sharma' } as { id: string; display_name?: string } | null,
  status: {
    sign_in_available: true,
    enforcement_mode: 'observe' as const,
  },
  loading: false,
  signIn: mocks.signIn,
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../api/client', () => ({
  getManualResumes: mocks.getManualResumes,
  getManualResume: mocks.getManualResume,
  getResumeDocument: mocks.getResumeDocument,
  importManualResume: mocks.importManualResume,
  generateOutreach: mocks.generateOutreach,
  generateReportOutreach: mocks.generateReportOutreach,
}))

function renderPage(initialEntry = '/outreach') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/outreach" element={<OutreachPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const mockDoc = {
  contact: { full_name: 'Rahul Sharma', email: 'rahul@example.com' },
  experiences: [{ company: 'Acme', role: 'Developer', bullets: ['Built things'] }],
}

const mockKit = {
  linkedin_connection_note: 'Hi [Name], noticed your team at Acme is hiring for Backend Engineer. I recently built high-throughput APIs. Just applied and would love to connect!',
  linkedin_inmail: 'Hi [Name], noticed you lead the backend team at Acme. Would love a 5-minute chat.',
  email_subject: 'Application follow-up: Backend Engineer - Rahul Sharma',
  cold_email_body: 'Hi [Name], I recently applied for Backend Engineer at Acme. Resume attached. Open to a 5-min call?',
  follow_up_email_body: 'Hi [Name], following up on my application. Would love to know if my background fits.',
  search_query_linkedin: 'site:linkedin.com/in "Acme" recruiter "Backend Engineer"',
  vault_story_used: 'Built 2.4M QPS Kafka pipeline',
}

describe('OutreachPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.user = { id: 'user-1', display_name: 'Rahul Sharma' }
    mocks.getManualResumes.mockResolvedValue([
      { id: 'resume-1', display_name: 'Backend Engineer Resume', updated_at: '2026-09-20T00:00:00Z' },
    ])
    mocks.getManualResume.mockResolvedValue({
      id: 'resume-1',
      display_name: 'Backend Engineer Resume',
      document: mockDoc,
    })
    mocks.generateOutreach.mockResolvedValue(mockKit)
  })

  it('prompts signed-out visitors to sign in', () => {
    auth.user = null
    renderPage()

    expect(screen.getByRole('heading', { name: 'Sign in for Recruiter Outreach' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue to sign in' }))
    expect(mocks.signIn).toHaveBeenCalledWith('/outreach')
  })

  it('renders the header and form controls correctly when signed in', async () => {
    renderPage()

    expect(screen.getByText(/RECRUITER OUTREACH STUDIO/i)).toBeInTheDocument()
    expect(screen.getByText(/Direct pitches that get read in 20 seconds/i)).toBeInTheDocument()
    expect(screen.getByLabelText('Target Company')).toBeInTheDocument()
    expect(screen.getByLabelText('Target Role')).toBeInTheDocument()
    expect(screen.getByText(/In-House Recruiter/i)).toBeInTheDocument()
    expect(screen.getByText(/Hiring Manager/i)).toBeInTheDocument()
  })

  it('generates and displays outreach kit with live personalization and character counter', async () => {
    renderPage()

    await waitFor(() => {
      expect(screen.getByDisplayValue(/Backend Engineer Resume/i)).toBeInTheDocument()
    })

    // Fill in target role & company
    fireEvent.change(screen.getByPlaceholderText(/e.g. Acme Corp/i), { target: { value: 'Acme Corp' } })
    fireEvent.change(screen.getByPlaceholderText(/e.g. Software Engineer/i), { target: { value: 'Backend Engineer' } })

    // Fill in job URL
    fireEvent.change(screen.getByPlaceholderText(/https:\/\/jobs.lever.co/i), {
      target: { value: 'https://jobs.lever.co/acme/backend' },
    })

    // Click generate
    fireEvent.click(screen.getByRole('button', { name: /Generate Recruiter Outreach Suite/i }))

    // Expect API call
    await waitFor(() => {
      expect(mocks.generateOutreach).toHaveBeenCalledWith(
        'resume-1',
        mockDoc,
        expect.objectContaining({
          jdUrl: 'https://jobs.lever.co/acme/backend',
          recipientRole: 'recruiter',
          useVault: true,
        }),
      )
    })

    // Output should display LinkedIn connection note
    await waitFor(() => {
      expect(screen.getByText(/LinkedIn Connection Request Note/i)).toBeInTheDocument()
    })

    // Check character count indicator
    expect(screen.getByText(/chars/i)).toBeInTheDocument()

    // Test real-time personalization
    const recipientNameInput = screen.getByPlaceholderText(/Recruiter Name \(e\.g\. Maneet\)/i)
    fireEvent.change(recipientNameInput, { target: { value: 'Maneet' } })

    // Preview should now show Maneet instead of [Name]
    expect(screen.getByText(/Hi Maneet,/i)).toBeInTheDocument()
    expect(screen.getByText(/To: Maneet/i)).toBeInTheDocument()

    // Switch to Cold Email tab
    fireEvent.click(screen.getByRole('button', { name: /Cold Email/i }))
    expect(screen.getByText(/Subject:/i)).toBeInTheDocument()
    expect(screen.getByText(/Application follow-up: Backend Engineer/i)).toBeInTheDocument()
    expect(screen.getByText(/Open in Gmail/i)).toBeInTheDocument()
    expect(screen.getByText(/Copy Full Email/i)).toBeInTheDocument()

    // Switch to Day 4 Follow-Up tab
    fireEvent.click(screen.getByRole('button', { name: /Day 4 Follow-Up/i }))
    expect(screen.getByText(/Send 3-5 days after initial note/i)).toBeInTheDocument()

    // Verify Career Vault story badge is rendered
    expect(screen.getByText(/Built 2.4M QPS Kafka pipeline/i)).toBeInTheDocument()
  })

  it('renders smart LinkedIn search helper button', () => {
    renderPage()

    const searchLink = screen.getByRole('link', { name: /Find on LinkedIn/i })
    expect(searchLink).toBeInTheDocument()
    expect(searchLink).toHaveAttribute('href', expect.stringContaining('linkedin.com/search'))
  })
})
