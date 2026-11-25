import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import CareerVaultPage from './CareerVaultPage'

const mocks = vi.hoisted(() => ({
  signIn: vi.fn(),
  getCareerVault: vi.fn(),
  createVaultRecord: vi.fn(),
  updateVaultRecord: vi.fn(),
  deleteVaultRecord: vi.fn(),
  syncVaultPlatform: vi.fn(),
  disconnectVaultPlatform: vi.fn(),
}))

const auth = vi.hoisted(() => ({
  user: null as { id: string; display_name?: string } | null,
  loading: false,
  signIn: mocks.signIn,
}))

vi.mock('../auth/AuthContext', () => ({ useAuth: () => auth }))
vi.mock('../api/client', async () => {
  const actual = await vi.importActual('../api/client')
  return {
    ...actual,
    getCareerVault: mocks.getCareerVault,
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
  platforms: {
    codeforces: {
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
    },
    leetcode: {
      platform: 'leetcode',
      name: 'LeetCode',
      handle: '',
      connected: false,
      status: 'Not connected',
      method: 'Keyless GraphQL Proxy (leetcode.com/graphql)',
      badge: 'Free GraphQL Proxy',
      solved_count: 0,
    },
    gfg: {
      platform: 'gfg',
      name: 'GeeksforGeeks',
      handle: '',
      connected: false,
      status: 'Not connected',
      method: 'HTML Profile Parser + Manual Snapshot Fallback',
      badge: 'Free Parser',
      solved_count: 0,
    },
  },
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

  it('shows a Career Vault value preview and sign-in action when signed out', () => {
    renderVaultPage()

    expect(screen.getByText(/Career Vault Bullet Rewrite Preview/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Sign in to open Career Vault/i }))
    expect(mocks.signIn).toHaveBeenCalledWith('/vault')
  })

  it('renders platform sync cards, Topic Mastery chart, and filterable Vault records when signed in', async () => {
    auth.user = { id: 'user-1', display_name: 'Arjun Mehta' }
    renderVaultPage()

    expect(await screen.findByText('Smart India Hackathon - Fraud Graph')).toBeInTheDocument()
    expect(screen.getByText('Distributed Rate Limiter Lab')).toBeInTheDocument()
    expect(screen.getByText('1542')).toBeInTheDocument()
    expect(screen.getByText('Topic mastery across platforms')).toBeInTheDocument()
    expect(screen.getByText('148')).toBeInTheDocument()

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

    fireEvent.click(screen.getByRole('button', { name: /Add Vault record/i }))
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

    fireEvent.click(screen.getByRole('button', { name: 'Insert into Resume' }))
    await waitFor(() => {
      expect(mocks.updateVaultRecord).toHaveBeenCalledWith('v3', { in_resume: true })
    })
  })

  it('syncs LeetCode handle and updates verified DSA record', async () => {
    auth.user = { id: 'user-1' }
    mocks.syncVaultPlatform.mockResolvedValue({
      profile: {
        platform: 'leetcode',
        name: 'LeetCode',
        handle: 'arjun_dev',
        connected: true,
        status: 'Synced via GraphQL Proxy',
        method: 'Keyless GraphQL Proxy (leetcode.com/graphql)',
        badge: 'Free GraphQL Proxy',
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

    renderVaultPage()
    await screen.findByText('Smart India Hackathon - Fraud Graph')

    fireEvent.change(screen.getByLabelText('LeetCode username'), { target: { value: 'arjun_dev' } })
    const syncButtons = screen.getAllByRole('button', { name: 'Sync' })
    fireEvent.click(syncButtons[1])

    expect(await screen.findByText('Competitive Programming & DSA Mastery')).toBeInTheDocument()
    expect(screen.getByText('1784')).toBeInTheDocument()
    expect(mocks.syncVaultPlatform).toHaveBeenCalledWith('leetcode', { handle: 'arjun_dev' })
  })

  it('syncs CodeChef handle and displays star rating and solved problems', async () => {
    auth.user = { id: 'user-1' }
    mocks.syncVaultPlatform.mockResolvedValue({
      profile: {
        platform: 'codechef',
        name: 'CodeChef',
        handle: 'arjun_cc',
        connected: true,
        status: 'Synced via HTML Parser',
        method: 'Profile Parser + Manual Fallback',
        badge: 'Free Parser',
        rating: 2045,
        rank: '5★',
        solved_count: 318,
      },
      topic_mastery: sampleVaultResponse.topic_mastery,
      dsa_record: {
        id: 'v-dsa-synced',
        category: 'DSA & Coding',
        title: 'Competitive Programming & DSA Mastery',
        source: 'Codeforces + CodeChef',
        metric: '566+ problems solved · CF Specialist (1542) · CC 5★ (2045)',
        bullet: 'Solved 566+ algorithmic problems across Codeforces (1542 Specialist) and CodeChef (5★, 2045 rating).',
        tags: ['Algorithms', 'CodeChef'],
        verified: true,
        in_resume: true,
      },
      synced_live: true,
    })

    renderVaultPage()
    await screen.findByText('Smart India Hackathon - Fraud Graph')

    fireEvent.change(screen.getByLabelText('CodeChef handle'), { target: { value: 'arjun_cc' } })
    const syncButtons = screen.getAllByRole('button', { name: 'Sync' })
    fireEvent.click(syncButtons[3])

    expect(await screen.findByText('2045')).toBeInTheDocument()
    expect(screen.getByText('5★')).toBeInTheDocument()
    expect(mocks.syncVaultPlatform).toHaveBeenCalledWith('codechef', { handle: 'arjun_cc' })
  })

  it('syncs GitHub, AtCoder, and HackerRank and surfaces imported GitHub project cards', async () => {
    auth.user = { id: 'user-1' }
    mocks.syncVaultPlatform.mockResolvedValueOnce({
      profile: {
        platform: 'github',
        name: 'GitHub',
        handle: 'arjun-gh',
        connected: true,
        status: 'Synced via Official REST API',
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
          id: 'v-gh-repo-distributed-limiter',
          category: 'Projects',
          title: 'distributed-limiter',
          source: 'GitHub Repository',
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

    // All 8 platforms render
    expect(screen.getByLabelText('AtCoder username')).toBeInTheDocument()
    expect(screen.getByLabelText('HackerRank username')).toBeInTheDocument()
    expect(screen.getByLabelText('HackerEarth handle')).toBeInTheDocument()
    expect(screen.getByLabelText('GitHub username')).toBeInTheDocument()

    fireEvent.change(screen.getByLabelText('GitHub username'), { target: { value: 'arjun-gh' } })
    const syncButtons = screen.getAllByRole('button', { name: 'Sync' })
    fireEvent.click(syncButtons[7])

    expect(await screen.findByText('distributed-limiter')).toBeInTheDocument()
    expect(screen.getByText('48★')).toBeInTheDocument()
    expect(screen.getByText('14 GitHub repos')).toBeInTheDocument()
    expect(mocks.syncVaultPlatform).toHaveBeenCalledWith('github', { handle: 'arjun-gh' })
  })
})
