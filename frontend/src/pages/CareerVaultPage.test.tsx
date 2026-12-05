import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CareerVaultPage from './CareerVaultPage'

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  getCareerVault: vi.fn(),
  appendVaultDocument: vi.fn(),
  createVaultRecord: vi.fn(),
  updateVaultRecord: vi.fn(),
  deleteVaultRecord: vi.fn(),
  syncVaultPlatform: vi.fn(),
  disconnectVaultPlatform: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  user: null as { id: string; display_name?: string } | null,
  status: { resume_editor_available: true },
  loading: false,
  signIn: mocks.signIn,
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client')
  return {
    ...actual,
    getCareerVault: mocks.getCareerVault,
    appendVaultDocument: mocks.appendVaultDocument,
    createVaultRecord: mocks.createVaultRecord,
    updateVaultRecord: mocks.updateVaultRecord,
    deleteVaultRecord: mocks.deleteVaultRecord,
    syncVaultPlatform: mocks.syncVaultPlatform,
    disconnectVaultPlatform: mocks.disconnectVaultPlatform,
  }
})

function renderVaultPage() {
  return render(
    <MemoryRouter initialEntries={['/vault']}>
      <Routes>
        <Route path="/vault" element={<CareerVaultPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

const sampleVaultResponse = {
  raw_content: '',
  updated_at: '2026-11-24T12:00:00Z',
  records: [
    {
      id: 'v2',
      category: 'Hackathons',
      title: 'Smart India Hackathon - Fraud Graph',
      source: 'Hackathon Finalist',
      metric: 'Top 5 / 240 teams',
      bullet: 'Built a real-time transaction anomaly detector using Graph BFS and FastAPI.',
      tags: ['FastAPI', 'Graphs'],
      verified: true,
      in_resume: true,
    },
    {
      id: 'v3',
      category: 'System Design',
      title: 'Distributed Rate Limiter Lab',
      source: 'System Design Track',
      metric: '12k req/sec',
      bullet: 'Designed a Redis sliding-window rate limiter handling 12,000 req/s.',
      tags: ['Redis', 'System Design'],
      verified: false,
      in_resume: false,
    },
  ],
  accounts: [
    {
      account_id: 'codeforces:arjun_cf',
      platform: 'codeforces',
      name: 'Codeforces',
      handle: 'arjun_cf',
      connected: true,
      status: 'Synced via Official REST API',
      method: 'Official Public REST API (codeforces.com/api)',
      badge: 'Free Official API',
      rating: 1542,
      rank: 'Specialist',
      solved_count: 248,
      profile_url: 'https://codeforces.com/profile/arjun_cf',
    },
  ],
  topic_mastery: {
    'Arrays & Hashing': 148,
    'Dynamic Programming': 76,
    'Graphs & BFS/DFS': 84,
    'Trees & Tries': 92,
    'Binary Search': 64,
    'System Design': 18,
  },
}

describe('CareerVaultPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    auth.user = null
    auth.loading = false
    mocks.getCareerVault.mockResolvedValue(sampleVaultResponse)
  })

  it('supports dropping a document after retrying a failed Vault read and identifies repeated imports', async () => {
    auth.user = { id: 'owner' }
    mocks.getCareerVault.mockRejectedValueOnce(new Error('Vault offline'))
    mocks.appendVaultDocument.mockResolvedValue({ raw_content: 'Existing notes', already_imported: true })
    renderVaultPage()
    await screen.findByText('Vault offline')
    const upload = screen.getByRole('button', { name: 'Import document' })
    expect(upload).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Retry loading Vault' }))
    await waitFor(() => expect(upload).toBeEnabled())
    const file = new File(['fixture'], 'resume.pdf', { type: 'application/pdf' })
    fireEvent.drop(upload, { dataTransfer: { files: [file] } })
    expect(await screen.findByText('"resume.pdf" was already imported.')).toBeVisible()
    expect(mocks.appendVaultDocument).toHaveBeenCalledWith(file)
  })

  it('shows a Career Vault value preview and sign-in action when signed out', () => {
    renderVaultPage()

    expect(screen.getByRole('heading', { name: 'Sign in to open Career Vault' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Continue to sign in/i }))
    expect(mocks.signIn).toHaveBeenCalledWith('/vault')
  })

  it('renders clean connected account cards without API jargon, Topic Mastery chart, and filterable Vault records', async () => {
    auth.user = { id: 'user-1', display_name: 'Arjun Mehta' }
    renderVaultPage()

    expect(await screen.findByText('Smart India Hackathon - Fraud Graph')).toBeInTheDocument()
    expect(screen.getByText('Distributed Rate Limiter Lab')).toBeInTheDocument()
    expect(screen.getByText('@arjun_cf')).toBeInTheDocument()
    expect(screen.getByText('1542')).toBeInTheDocument()
    expect(screen.getByText('Specialist')).toBeInTheDocument()
    expect(screen.getByText('Topic mastery across platforms')).toBeInTheDocument()
    expect(screen.getByText('148')).toBeInTheDocument()

    // Ensure technical API method/badge/status labels are hidden from UI cards
    expect(screen.queryByText(/Official Public REST API/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Free Official API/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/Synced via Official REST API/i)).not.toBeInTheDocument()

    // Filter by category
    fireEvent.click(screen.getByRole('button', { name: 'Hackathons' }))
    expect(screen.getByText('Smart India Hackathon - Fraud Graph')).toBeInTheDocument()
    expect(screen.queryByText('Distributed Rate Limiter Lab')).not.toBeInTheDocument()

    // Search filter
    fireEvent.click(screen.getByRole('button', { name: 'All records' }))
    fireEvent.change(screen.getByPlaceholderText(/Filter by skill, title, or tag/i), {
      target: { value: 'Redis' },
    })
    expect(screen.getByText('Distributed Rate Limiter Lab')).toBeInTheDocument()
    expect(screen.queryByText('Smart India Hackathon - Fraud Graph')).not.toBeInTheDocument()
  })

  it('creates a new Vault record via the Add Record modal and toggles resume inclusion', async () => {
    auth.user = { id: 'user-1' }
    mocks.createVaultRecord.mockResolvedValue({
      id: 'vr_new',
      category: 'Projects',
      title: 'VaultSync Worker Queue',
      source: 'GitHub',
      metric: '99.2% cache hit rate',
      bullet: 'Engineered a unified worker queue synchronizing Codeforces and LeetCode profiles.',
      tags: ['Redis', 'Node.js'],
      verified: false,
      in_resume: true,
    })
    mocks.updateVaultRecord.mockResolvedValue({
      ...sampleVaultResponse.records[1],
      in_resume: true,
    })

    renderVaultPage()
    await screen.findByText('Smart India Hackathon - Fraud Graph')

    fireEvent.click(screen.getByRole('button', { name: /Add an achievement/i }))
    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Projects' } })
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'VaultSync Worker Queue' } })
    fireEvent.change(screen.getByLabelText('Source'), { target: { value: 'GitHub' } })
    fireEvent.change(screen.getByLabelText('Key metric'), { target: { value: '99.2% cache hit rate' } })
    fireEvent.change(screen.getByLabelText('Resume-ready bullet'), {
      target: { value: 'Engineered a unified worker queue synchronizing Codeforces and LeetCode profiles.' },
    })
    fireEvent.change(screen.getByLabelText('Tags (comma-separated)'), { target: { value: 'Redis, Node.js' } })
    fireEvent.click(screen.getByRole('button', { name: /Save to Career Vault/i }))

    expect(await screen.findByText('VaultSync Worker Queue')).toBeInTheDocument()
    expect(mocks.createVaultRecord).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'Projects',
        title: 'VaultSync Worker Queue',
        tags: ['Redis', 'Node.js'],
      }),
    )

    fireEvent.click(screen.getByRole('button', { name: 'Include in resume', pressed: false }))
    await waitFor(() => {
      expect(mocks.updateVaultRecord).toHaveBeenCalledWith('v3', { in_resume: true })
    })
  })

  it('names the achievement before deletion and allows cancel or retry', async () => {
    auth.user = { id: 'owner' }
    mocks.deleteVaultRecord.mockRejectedValueOnce(new Error('Try again')).mockResolvedValueOnce(undefined)
    renderVaultPage()
    const title = sampleVaultResponse.records[0].title
    const trigger = await screen.findByRole('button', { name: 'Delete ' + title })
    fireEvent.click(trigger)
    const dialog = screen.getByRole('dialog', { name: 'Delete “' + title + '”?' })
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(mocks.deleteVaultRecord).not.toHaveBeenCalled()
    fireEvent.click(trigger)
    fireEvent.click(screen.getByRole('button', { name: 'Delete achievement' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Try again')
    expect(screen.getByText(title)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Delete achievement' }))
    await waitFor(() => expect(screen.queryByText(title)).not.toBeInTheDocument())
    expect(mocks.deleteVaultRecord).toHaveBeenLastCalledWith('v2')
  })

  it('identifies manually entered profile stats and the source of a missing date', async () => {
    auth.user = { id: 'owner' }
    mocks.getCareerVault.mockResolvedValue({ ...sampleVaultResponse, accounts: [{
      ...sampleVaultResponse.accounts[0], status: 'Synced (Manual Snapshot)',
    }] })
    renderVaultPage()
    expect(await screen.findByText('Manually entered')).toBeInTheDocument()
    expect(screen.getByText('Last entered · Date unavailable')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Use in resume' })).toHaveAttribute('href', '/resume-editor/new?start=vault')
  })

  it('connects multiple accounts across dropdown platforms and supports per-account re-sync and disconnect', async () => {
    auth.user = { id: 'user-1' }
    mocks.syncVaultPlatform
      .mockResolvedValueOnce({
        profile: {
          account_id: 'leetcode:arjun_dev',
          platform: 'leetcode',
          name: 'LeetCode',
          handle: 'arjun_dev',
          connected: true,
          status: 'Synced',
          method: 'GraphQL',
          badge: 'Free',
          solved_count: 372,
          easy: 142,
          medium: 186,
          hard: 44,
          contest_rating: 1784,
        },
        topic_mastery: {
          ...sampleVaultResponse.topic_mastery,
          'Arrays & Hashing': 200,
        },
        dsa_record: {
          id: 'v-dsa-synced',
          category: 'DSA & Coding',
          title: 'Competitive Programming & DSA Mastery',
          source: 'Codeforces + LeetCode',
          metric: '620+ problems solved · CF Specialist (1542) · LC 1784',
          bullet: 'Solved 620+ algorithmic problems across Codeforces (1542 Specialist) and LeetCode (1784 rating).',
          tags: ['Algorithms', 'LeetCode'],
          verified: true,
          in_resume: true,
        },
        synced_live: true,
      })
      .mockResolvedValueOnce({
        profile: {
          account_id: 'leetcode:arjun_contest',
          platform: 'leetcode',
          name: 'LeetCode',
          handle: 'arjun_contest',
          connected: true,
          status: 'Synced',
          method: 'GraphQL',
          badge: 'Free',
          solved_count: 150,
          medium: 90,
          hard: 35,
          contest_rating: 1920,
        },
        topic_mastery: sampleVaultResponse.topic_mastery,
        dsa_record: null,
        synced_live: true,
      })
      .mockResolvedValueOnce({
        profile: {
          ...sampleVaultResponse.accounts[0],
          solved_count: 260,
        },
        topic_mastery: sampleVaultResponse.topic_mastery,
        dsa_record: null,
        synced_live: true,
      })

    mocks.disconnectVaultPlatform.mockResolvedValue({
      ...sampleVaultResponse,
      accounts: [],
    })

    renderVaultPage()
    await screen.findByText('Smart India Hackathon - Fraud Graph')

    fireEvent.click(screen.getByRole('button', { name: 'Coding profiles (1)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Connect a coding profile' }))
    // Select LeetCode from dropdown and connect first LeetCode account
    fireEvent.change(screen.getByLabelText('Select platform'), { target: { value: 'leetcode' } })
    fireEvent.change(screen.getByLabelText('Platform handle'), { target: { value: 'arjun_dev' } })
    fireEvent.click(screen.getByRole('button', { name: /Connect & Sync/i }))

    expect(await screen.findByText('@arjun_dev')).toBeInTheDocument()
    expect(screen.getByText('1784')).toBeInTheDocument()
    expect(mocks.syncVaultPlatform).toHaveBeenCalledWith('leetcode', {
      handle: 'arjun_dev',
      allow_resync: false,
    })

    // Connect a second LeetCode account and verify both stay visible
    fireEvent.click(screen.getByRole('button', { name: 'Connect a coding profile' }))
    fireEvent.change(screen.getByLabelText('Platform handle'), { target: { value: 'arjun_contest' } })
    fireEvent.click(screen.getByRole('button', { name: /Connect & Sync/i }))

    expect(await screen.findByText('@arjun_contest')).toBeInTheDocument()
    expect(screen.getByText('@arjun_dev')).toBeInTheDocument()
    expect(screen.getByText('1920')).toBeInTheDocument()

    // Re-sync existing Codeforces account
    fireEvent.click(screen.getByText('@arjun_cf'))
    fireEvent.click(screen.getByRole('button', { name: 'Re-sync Codeforces arjun_cf' }))
    await waitFor(() => {
      expect(mocks.syncVaultPlatform).toHaveBeenCalledWith('codeforces', {
        handle: 'arjun_cf',
        allow_resync: true,
      })
    })
    expect(await screen.findByText('260')).toBeInTheDocument()

    // Disconnect specific account passes platform + handle
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect Codeforces arjun_cf' }))
    await waitFor(() => {
      expect(mocks.disconnectVaultPlatform).toHaveBeenCalledWith('codeforces', 'arjun_cf')
    })
  })

  it('connects GitHub from dropdown and surfaces imported GitHub project cards', async () => {
    auth.user = { id: 'user-1' }
    mocks.syncVaultPlatform.mockResolvedValueOnce({
      profile: {
        account_id: 'github:arjun-gh',
        platform: 'github',
        name: 'GitHub',
        handle: 'arjun-gh',
        connected: true,
        status: 'Synced',
        method: 'Official GitHub REST API',
        badge: 'Free Official API',
        solved_count: 0,
        public_repos: 14,
        total_stars: 48,
        top_language: 'Go',
      },
      topic_mastery: sampleVaultResponse.topic_mastery,
      dsa_record: null,
      synced_records: [
        {
          id: 'v-gh-arjun-gh-repo-distributed-limiter',
          category: 'Projects',
          title: 'distributed-limiter',
          source: 'GitHub (@arjun-gh)',
          metric: '48★ · Go',
          bullet: 'High-throughput Redis sliding-window rate limiter (Go), earning 48 stars on GitHub.',
          tags: ['Go', 'GitHub'],
          verified: true,
          in_resume: false,
        },
      ],
      synced_live: true,
    })

    renderVaultPage()
    await screen.findByText('Smart India Hackathon - Fraud Graph')

    fireEvent.click(screen.getByRole('button', { name: 'Coding profiles (1)' }))
    fireEvent.click(screen.getByRole('button', { name: 'Connect a coding profile' }))
    const select = screen.getByLabelText('Select platform') as HTMLSelectElement
    const optionValues = Array.from(select.options).map((o) => o.value)
    expect(optionValues).toEqual([
      'codeforces',
      'leetcode',
      'github',
      'codechef',
      'atcoder',
      'hackerrank',
      'hackerearth',
      'gfg',
    ])

    fireEvent.change(select, { target: { value: 'github' } })
    fireEvent.change(screen.getByLabelText('Platform handle'), { target: { value: 'arjun-gh' } })
    fireEvent.click(screen.getByRole('button', { name: /Connect & Sync/i }))

    expect(await screen.findByText('distributed-limiter')).toBeInTheDocument()
    expect(screen.getByText('@arjun-gh')).toBeInTheDocument()
    expect(screen.getByText('48★')).toBeInTheDocument()
    expect(screen.getByText('Public Repos')).toBeInTheDocument()
    expect(screen.getByText('14')).toBeInTheDocument()
    expect(mocks.syncVaultPlatform).toHaveBeenCalledWith('github', {
      handle: 'arjun-gh',
      allow_resync: false,
    })
  })
})
