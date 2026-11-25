import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  FileText,
  GitBranch,
  LoaderCircle,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlink,
  X,
} from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import {
  createVaultRecord,
  deleteVaultRecord,
  disconnectVaultPlatform,
  getCareerVault,
  syncVaultPlatform,
  updateVaultRecord,
} from '../api/client'
import { useAuth } from '../auth/AuthContext'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import { extractVaultSnippets } from '../components/ResumeEditor/vaultOutline'
import type {
  PlatformKey,
  PlatformProfileStats,
  PlatformSyncRequest,
  VaultRecord,
  VaultRecordCategory,
} from '../types'

const RECORD_CATEGORIES: Array<'all' | VaultRecordCategory> = [
  'all',
  'DSA & Coding',
  'Hackathons',
  'System Design',
  'Projects',
  'Experience',
  'General',
]

const TOPIC_ORDER = [
  'Arrays & Hashing',
  'Dynamic Programming',
  'Graphs & BFS/DFS',
  'Trees & Tries',
  'Binary Search',
  'System Design',
]

const PLATFORM_ORDER: PlatformKey[] = [
  'codeforces',
  'leetcode',
  'atcoder',
  'codechef',
  'hackerrank',
  'hackerearth',
  'gfg',
  'github',
]

const DEFAULT_PLATFORMS: Record<PlatformKey, PlatformProfileStats> = {
  codeforces: {
    platform: 'codeforces',
    name: 'Codeforces',
    handle: '',
    connected: false,
    status: 'Not connected',
    method: 'Official Public REST API',
    badge: 'Free Official API',
    solved_count: 0,
  },
  leetcode: {
    platform: 'leetcode',
    name: 'LeetCode',
    handle: '',
    connected: false,
    status: 'Not connected',
    method: 'Keyless GraphQL Proxy',
    badge: 'Free GraphQL Proxy',
    solved_count: 0,
  },
  atcoder: {
    platform: 'atcoder',
    name: 'AtCoder',
    handle: '',
    connected: false,
    status: 'Not connected',
    method: 'Official JSON + Kenkoooo AC API',
    badge: 'Free Public JSON',
    solved_count: 0,
  },
  codechef: {
    platform: 'codechef',
    name: 'CodeChef',
    handle: '',
    connected: false,
    status: 'Not connected',
    method: 'Profile Parser + Manual Fallback',
    badge: 'Free Parser',
    solved_count: 0,
  },
  hackerrank: {
    platform: 'hackerrank',
    name: 'HackerRank',
    handle: '',
    connected: false,
    status: 'Not connected',
    method: 'Public Badges JSON + Manual Fallback',
    badge: 'Free REST JSON',
    solved_count: 0,
  },
  hackerearth: {
    platform: 'hackerearth',
    name: 'HackerEarth',
    handle: '',
    connected: false,
    status: 'Not connected',
    method: 'Pagelet Parser + Manual Fallback',
    badge: 'Free Pagelet',
    solved_count: 0,
  },
  gfg: {
    platform: 'gfg',
    name: 'GeeksforGeeks',
    handle: '',
    connected: false,
    status: 'Not connected',
    method: 'Profile Parser + Manual Fallback',
    badge: 'Free Parser',
    solved_count: 0,
  },
  github: {
    platform: 'github',
    name: 'GitHub',
    handle: '',
    connected: false,
    status: 'Not connected',
    method: 'Official GitHub REST API',
    badge: 'Free Official API',
    solved_count: 0,
  },
}

interface PlatformUiMeta {
  inputLabel: string
  placeholder: string
  badgeTone: 'emerald' | 'slate' | 'amber'
  supportsManual: boolean
  stats: (p: PlatformProfileStats) => Array<{ label: string; value: string }>
}

const PLATFORM_UI_META: Record<PlatformKey, PlatformUiMeta> = {
  codeforces: {
    inputLabel: 'Codeforces handle',
    placeholder: 'Codeforces handle (e.g. tourist)',
    badgeTone: 'emerald',
    supportsManual: false,
    stats: (p) => [
      { label: 'Rating', value: p.connected ? String(p.rating ?? 'Unrated') : '—' },
      { label: 'Rank', value: p.connected ? (p.rank || 'Rated') : '—' },
      { label: 'Solved', value: p.connected ? String(p.solved_count) : '—' },
    ],
  },
  leetcode: {
    inputLabel: 'LeetCode username',
    placeholder: 'LeetCode username',
    badgeTone: 'slate',
    supportsManual: false,
    stats: (p) => [
      { label: 'Total Solved', value: p.connected ? String(p.solved_count) : '—' },
      { label: 'Med / Hard', value: p.connected ? `${p.medium ?? 0} / ${p.hard ?? 0}` : '—' },
      { label: 'Contest', value: p.connected ? String(p.contest_rating ?? 'Unrated') : '—' },
    ],
  },
  atcoder: {
    inputLabel: 'AtCoder username',
    placeholder: 'AtCoder username',
    badgeTone: 'emerald',
    supportsManual: false,
    stats: (p) => [
      { label: 'Rating', value: p.connected ? String(p.rating ?? 'Unrated') : '—' },
      { label: 'Color Tier', value: p.connected ? (p.rank || 'Unrated') : '—' },
      { label: 'AC Count', value: p.connected ? String(p.solved_count) : '—' },
    ],
  },
  codechef: {
    inputLabel: 'CodeChef handle',
    placeholder: 'CodeChef username',
    badgeTone: 'amber',
    supportsManual: true,
    stats: (p) => [
      { label: 'Rating', value: p.connected ? String(p.rating ?? 'Unrated') : '—' },
      { label: 'Stars', value: p.connected ? (p.rank || 'Rated') : '—' },
      { label: 'Solved', value: p.connected ? String(p.solved_count) : '—' },
    ],
  },
  hackerrank: {
    inputLabel: 'HackerRank username',
    placeholder: 'HackerRank username',
    badgeTone: 'emerald',
    supportsManual: true,
    stats: (p) => [
      { label: 'Top Badge', value: p.connected ? (p.rank || 'Verified') : '—' },
      { label: 'Summary', value: p.connected ? (p.badges_summary || 'Active') : '—' },
      { label: 'Solved', value: p.connected ? String(p.solved_count) : '—' },
    ],
  },
  hackerearth: {
    inputLabel: 'HackerEarth handle',
    placeholder: 'HackerEarth @handle',
    badgeTone: 'amber',
    supportsManual: true,
    stats: (p) => [
      { label: 'Rating', value: p.connected ? String(p.rating ?? 'Unrated') : '—' },
      { label: 'Status / Tier', value: p.connected ? (p.rank || 'Active') : '—' },
      { label: 'Solved', value: p.connected ? String(p.solved_count) : '—' },
    ],
  },
  gfg: {
    inputLabel: 'GeeksforGeeks username',
    placeholder: 'GFG username',
    badgeTone: 'amber',
    supportsManual: true,
    stats: (p) => [
      { label: 'Coding Score', value: p.connected ? String(p.coding_score ?? '—') : '—' },
      { label: 'Inst. Rank', value: p.connected && p.institute_rank ? `#${p.institute_rank}` : '—' },
      { label: 'Solved', value: p.connected ? String(p.solved_count) : '—' },
    ],
  },
  github: {
    inputLabel: 'GitHub username',
    placeholder: 'GitHub username (imports top repos)',
    badgeTone: 'emerald',
    supportsManual: false,
    stats: (p) => [
      { label: 'Public Repos', value: p.connected ? String(p.public_repos ?? 0) : '—' },
      { label: 'Total Stars', value: p.connected ? `${p.total_stars ?? 0}★` : '—' },
      { label: 'Top Language', value: p.connected ? (p.top_language || 'Multi') : '—' },
    ],
  },
}

interface ManualDraft {
  rating: string
  stars: string
  solved: string
  score: string
  rank: string
}

const EMPTY_MANUAL: ManualDraft = { rating: '', stars: '', solved: '', score: '', rank: '' }

function formatSyncTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never synced'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Recently synced'
  const diffMs = Date.now() - date.getTime()
  const diffMin = Math.floor(diffMs / 60_000)
  if (diffMin < 1) return 'Just now'
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

function emitVaultUpdated(hasContent: boolean, rawContent?: string) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(
    new CustomEvent('tryresumeiq:vault-updated', {
      detail: {
        hasContent,
        ...(rawContent !== undefined ? { raw_content: rawContent } : {}),
      },
    }),
  )
}

interface ToastState {
  id: number
  message: string
  tone: 'success' | 'warning' | 'info'
}

export default function CareerVaultPage() {
  const { user, loading: authLoading, signIn } = useAuth()
  const location = useLocation()

  const [loading, setLoading] = useState(true)
  const [rawContent, setRawContent] = useState('')
  const [records, setRecords] = useState<VaultRecord[]>([])
  const [platforms, setPlatforms] = useState<Record<PlatformKey, PlatformProfileStats>>(DEFAULT_PLATFORMS)
  const [topicMastery, setTopicMastery] = useState<Record<string, number>>({})
  const [handleInputs, setHandleInputs] = useState<Record<PlatformKey, string>>({
    codeforces: '',
    leetcode: '',
    atcoder: '',
    codechef: '',
    hackerrank: '',
    hackerearth: '',
    gfg: '',
    github: '',
  })
  const [syncingPlatform, setSyncingPlatform] = useState<PlatformKey | null>(null)
  const [platformErrors, setPlatformErrors] = useState<Partial<Record<PlatformKey, string>>>({})
  const [manualOpenMap, setManualOpenMap] = useState<Partial<Record<PlatformKey, boolean>>>({})
  const [manualDrafts, setManualDrafts] = useState<Record<PlatformKey, ManualDraft>>({
    codeforces: { ...EMPTY_MANUAL },
    leetcode: { ...EMPTY_MANUAL },
    atcoder: { ...EMPTY_MANUAL },
    codechef: { ...EMPTY_MANUAL },
    hackerrank: { ...EMPTY_MANUAL },
    hackerearth: { ...EMPTY_MANUAL },
    gfg: { ...EMPTY_MANUAL },
    github: { ...EMPTY_MANUAL },
  })

  const [categoryFilter, setCategoryFilter] = useState<'all' | VaultRecordCategory>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [rawModalOpen, setRawModalOpen] = useState(false)
  const [submittingRecord, setSubmittingRecord] = useState(false)
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [toast, setToast] = useState<ToastState | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [newCategory, setNewCategory] = useState<VaultRecordCategory>('Hackathons')
  const [newTitle, setNewTitle] = useState('')
  const [newSource, setNewSource] = useState('')
  const [newMetric, setNewMetric] = useState('')
  const [newBullet, setNewBullet] = useState('')
  const [newTags, setNewTags] = useState('')

  const showToast = useCallback((message: string, tone: ToastState['tone'] = 'info') => {
    const id = Date.now()
    setToast({ id, message, tone })
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current))
    }, 3200)
  }, [])

  const loadVault = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const data = await getCareerVault()
      const nextRaw = data.raw_content || ''
      const nextRecords = data.records || []
      const nextPlatforms = { ...DEFAULT_PLATFORMS }
      const nextHandles: Record<PlatformKey, string> = {
        codeforces: '',
        leetcode: '',
        atcoder: '',
        codechef: '',
        hackerrank: '',
        hackerearth: '',
        gfg: '',
        github: '',
      }
      for (const key of PLATFORM_ORDER) {
        if (data.platforms?.[key]) {
          nextPlatforms[key] = data.platforms[key]
        }
        nextHandles[key] = nextPlatforms[key].handle || ''
      }
      setRawContent(nextRaw)
      setRecords(nextRecords)
      setPlatforms(nextPlatforms)
      setTopicMastery(data.topic_mastery || {})
      setHandleInputs(nextHandles)
      const hasAny = nextRaw.trim().length > 0 || nextRecords.length > 0
      emitVaultUpdated(hasAny, nextRaw)
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Could not load your Career Vault.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!authLoading && user) {
      void loadVault()
    } else if (!authLoading) {
      setLoading(false)
    }
  }, [authLoading, user, loadVault])

  useEffect(() => {
    if (!addModalOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAddModalOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [addModalOpen])

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return records.filter((item) => {
      const catMatch = categoryFilter === 'all' || item.category === categoryFilter
      const textMatch =
        !q ||
        item.title.toLowerCase().includes(q) ||
        item.bullet.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.metric.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      return catMatch && textMatch
    })
  }, [records, categoryFilter, searchQuery])

  const rawSnippets = useMemo(() => {
    if (!rawContent.trim()) return []
    const recordBulletSet = new Set(records.map((r) => r.bullet.trim().toLowerCase()))
    return extractVaultSnippets(rawContent)
      .filter((s) => !recordBulletSet.has(s.text.trim().toLowerCase()))
      .slice(0, 6)
  }, [rawContent, records])

  const topicRows = useMemo(() => {
    const entries = TOPIC_ORDER.map((topic) => ({
      topic,
      count: topicMastery[topic] ?? 0,
    }))
    const maxCount = Math.max(1, ...entries.map((e) => e.count))
    const totalCount = entries.reduce((sum, e) => sum + e.count, 0)
    return { entries, maxCount, totalCount }
  }, [topicMastery])

  const totalSolvedAcrossPlatforms = useMemo(
    () =>
      Object.values(platforms).reduce(
        (sum, p) =>
          sum + (p.connected && p.platform !== 'github' ? Math.max(0, p.solved_count || 0) : 0),
        0,
      ),
    [platforms],
  )

  async function handleSyncPlatform(key: PlatformKey) {
    const handle = handleInputs[key].trim()
    if (!handle) {
      setPlatformErrors((prev) => ({ ...prev, [key]: `Enter a ${platforms[key].name} handle first.` }))
      return
    }
    setSyncingPlatform(key)
    setPlatformErrors((prev) => ({ ...prev, [key]: undefined }))

    const isManualOpen = Boolean(manualOpenMap[key])
    const draft = manualDrafts[key]
    const payload: PlatformSyncRequest = { handle }

    if (isManualOpen) {
      if (key === 'codechef' || key === 'hackerearth') {
        if (draft.rating.trim()) payload.manual_rating = Number(draft.rating)
        if (draft.stars.trim()) payload.manual_stars = draft.stars.trim()
        if (draft.solved.trim()) payload.manual_solved_count = Number(draft.solved)
      } else if (key === 'hackerrank') {
        if (draft.stars.trim()) payload.manual_stars = draft.stars.trim()
        if (draft.solved.trim()) payload.manual_solved_count = Number(draft.solved)
      } else if (key === 'gfg') {
        if (draft.solved.trim()) payload.manual_solved_count = Number(draft.solved)
        if (draft.score.trim()) payload.manual_coding_score = Number(draft.score)
        if (draft.rank.trim()) payload.manual_institute_rank = Number(draft.rank)
      }
    }

    try {
      const res = await syncVaultPlatform(key, payload)
      setPlatforms((prev) => ({ ...prev, [key]: res.profile }))
      setTopicMastery(res.topic_mastery)

      const incomingRecords = [
        ...(res.dsa_record ? [res.dsa_record] : []),
        ...(res.synced_records || []),
      ]
      if (incomingRecords.length > 0 || key === 'github') {
        setRecords((prev) => {
          const incomingById = new Map(incomingRecords.map((r) => [r.id, r]))
          const base = key === 'github' ? prev.filter((r) => !r.id.startsWith('v-gh-')) : prev
          const updatedExisting = base.map((r) => incomingById.get(r.id) ?? r)
          const existingIds = new Set(updatedExisting.map((r) => r.id))
          const brandNew = incomingRecords.filter((r) => !existingIds.has(r.id))
          const next = [...brandNew, ...updatedExisting]
          emitVaultUpdated(rawContent.trim().length > 0 || next.length > 0)
          return next
        })
      }

      if (isManualOpen) {
        setManualOpenMap((prev) => ({ ...prev, [key]: false }))
      }
      showToast(
        res.warning || `${res.profile.name} synced for ${res.profile.handle}`,
        res.warning ? 'warning' : 'success',
      )
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : `Could not sync ${platforms[key].name}.`
      setPlatformErrors((prev) => ({ ...prev, [key]: message }))
      if (PLATFORM_UI_META[key].supportsManual) {
        setManualOpenMap((prev) => ({ ...prev, [key]: true }))
      }
      showToast(message, 'warning')
    } finally {
      setSyncingPlatform(null)
    }
  }

  async function handleDisconnectPlatform(key: PlatformKey) {
    setSyncingPlatform(key)
    setPlatformErrors((prev) => ({ ...prev, [key]: undefined }))
    try {
      const updated = await disconnectVaultPlatform(key)
      const nextPlatforms = { ...DEFAULT_PLATFORMS }
      for (const k of PLATFORM_ORDER) {
        if (updated.platforms?.[k]) nextPlatforms[k] = updated.platforms[k]
      }
      setPlatforms(nextPlatforms)
      setRecords(updated.records || [])
      setTopicMastery(updated.topic_mastery || {})
      setHandleInputs((prev) => ({ ...prev, [key]: '' }))
      emitVaultUpdated(rawContent.trim().length > 0 || (updated.records?.length ?? 0) > 0)
      showToast(`${DEFAULT_PLATFORMS[key].name} disconnected`, 'info')
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not disconnect platform.', 'warning')
    } finally {
      setSyncingPlatform(null)
    }
  }

  function updateManualField(key: PlatformKey, field: keyof ManualDraft, value: string) {
    setManualDrafts((prev) => ({
      ...prev,
      [key]: { ...prev[key], [field]: value },
    }))
  }

  async function handleCreateRecord(event: FormEvent) {
    event.preventDefault()
    if (!newTitle.trim() || !newBullet.trim() || submittingRecord) return
    setSubmittingRecord(true)
    try {
      const tags = newTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
      const created = await createVaultRecord({
        category: newCategory,
        title: newTitle.trim(),
        source: newSource.trim() || 'Manual Entry',
        metric: newMetric.trim(),
        bullet: newBullet.trim(),
        tags,
        in_resume: true,
      })
      setRecords((prev) => {
        const next = [created, ...prev]
        emitVaultUpdated(true)
        return next
      })
      setNewTitle('')
      setNewSource('')
      setNewMetric('')
      setNewBullet('')
      setNewTags('')
      setAddModalOpen(false)
      showToast('New record saved to Career Vault', 'success')
      void getCareerVault().then((v) => setTopicMastery(v.topic_mastery || {})).catch(() => {})
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not save record.', 'warning')
    } finally {
      setSubmittingRecord(false)
    }
  }

  async function handleToggleInResume(record: VaultRecord) {
    setBusyRecordId(record.id)
    try {
      const updated = await updateVaultRecord(record.id, { in_resume: !record.in_resume })
      setRecords((prev) => prev.map((r) => (r.id === updated.id ? updated : r)))
      showToast(
        updated.in_resume ? 'Marked for Resume Builder' : 'Removed from active resume list',
        'info',
      )
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not update record.', 'warning')
    } finally {
      setBusyRecordId(null)
    }
  }

  async function handleDeleteRecord(recordId: string) {
    setBusyRecordId(recordId)
    try {
      await deleteVaultRecord(recordId)
      setRecords((prev) => {
        const next = prev.filter((r) => r.id !== recordId)
        emitVaultUpdated(rawContent.trim().length > 0 || next.length > 0)
        return next
      })
      showToast('Record removed from Career Vault', 'info')
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not delete record.', 'warning')
    } finally {
      setBusyRecordId(null)
    }
  }

  async function handlePromoteSnippet(snippetText: string, sectionTitle: string, metrics: string[]) {
    setSubmittingRecord(true)
    try {
      const created = await createVaultRecord({
        category: 'Experience',
        title: sectionTitle || 'Career Highlight',
        source: 'Brag Sheet Notes',
        metric: metrics.join(' · '),
        bullet: snippetText,
        tags: metrics.length > 0 ? ['Quantified', 'Experience'] : ['Experience'],
        in_resume: true,
      })
      setRecords((prev) => [created, ...prev])
      showToast('Promoted note into a Career Vault card', 'success')
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not promote note.', 'warning')
    } finally {
      setSubmittingRecord(false)
    }
  }

  async function handleCopyBullet(id: string, text: string) {
    try {
      await navigator.clipboard?.writeText(text)
      setCopiedId(id)
      showToast('Resume bullet copied', 'success')
      window.setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1600)
    } catch {
      showToast('Could not copy to clipboard', 'warning')
    }
  }

  if (authLoading) {
    return (
      <div className="grid place-items-center py-24 text-slate-500">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-slate-200 border-t-brand-600" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="mx-auto w-full max-w-6xl py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-800 dark:border-brand-800/70 dark:bg-brand-950/40 dark:text-brand-300">
              <Database className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              <span>Career Vault Studio</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              One Career Vault that turns coding practice and projects into verified resume proof.
            </h1>
            <p className="text-base text-slate-600 dark:text-zinc-400 leading-relaxed">
              Sync public Codeforces, LeetCode, AtCoder, CodeChef, HackerRank, GeeksforGeeks, and GitHub profiles alongside hackathons and system design labs. Every Resume Analysis and Builder rewrite draws from your real numbers.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => signIn(location.pathname + location.search)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 transition-colors"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Sign in to open Career Vault</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <Link
                to="/resume-editor/guest"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
              >
                <span>Build a guest resume first</span>
              </Link>
            </div>
            <p className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>Public handles only. TryResumeIQ never asks for coding platform passwords.</span>
            </p>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-zinc-800">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-brand-500" aria-hidden="true" />
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                    Career Vault Bullet Rewrite Preview
                  </span>
                </div>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300">
                  8 platforms supported
                </span>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400 mb-1">Before (generic line)</div>
                <p className="text-sm text-slate-600 line-through decoration-slate-400 dark:text-zinc-400">
                  "Practiced DSA on LeetCode and Codeforces and built open-source projects on GitHub."
                </p>
              </div>

              <div className="rounded-lg border border-brand-200 bg-brand-50/60 p-4 space-y-2.5 dark:border-brand-800/60 dark:bg-brand-950/25">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-brand-900 dark:text-brand-200">
                    After (grounded in Career Vault)
                  </span>
                  <span className="text-xs font-semibold text-brand-700 dark:text-brand-300">Verified metrics</span>
                </div>
                <p className="text-sm font-medium leading-relaxed text-slate-900 dark:text-zinc-100">
                  "Solved 835+ algorithmic problems across Codeforces (1542 Specialist), LeetCode (1784 rating), AtCoder, and CodeChef (5★); maintained 14 public Go and Python repositories on GitHub."
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {['Codeforces', 'LeetCode', 'AtCoder', 'CodeChef', 'HackerRank', 'GitHub'].map((label) => (
                    <span
                      key={label}
                      className="rounded border border-brand-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const ghProfile = platforms.github

  return (
    <div className="mx-auto w-full max-w-7xl space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Career Vault</h1>
            {totalSolvedAcrossPlatforms > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                {totalSolvedAcrossPlatforms}+ synced problems
              </span>
            )}
            {ghProfile.connected && (ghProfile.public_repos ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                <GitBranch className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                {ghProfile.public_repos} GitHub repos
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Sync your coding and GitHub profiles, and organize hackathons, system design labs, projects, and impact records in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setRawModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors"
          >
            <FileText className="h-4 w-4 text-slate-500 dark:text-zinc-400" aria-hidden="true" />
            <span>Raw Notes &amp; AI Polish</span>
          </button>
          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-brand-700 transition-colors"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Vault record</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {loadError}
        </div>
      )}

      {/* Equal-Height Platform Sync Grid (All 8 Platforms in Balanced 2-Column Layout) */}
      <section aria-label="Coding platform sync" className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PLATFORM_ORDER.map((key) => {
          const profile = platforms[key]
          const meta = PLATFORM_UI_META[key]
          const stats = meta.stats(profile)
          const isManualOpen = Boolean(manualOpenMap[key])
          const draft = manualDrafts[key]
          const errorMsg = platformErrors[key]
          const badgeClass =
            meta.badgeTone === 'emerald'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300'
              : meta.badgeTone === 'amber'
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-300'
                : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'

          return (
            <article
              key={key}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 gap-4 dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-semibold text-slate-900 dark:text-white">{profile.name}</h2>
                      {profile.connected && profile.profile_url && (
                        <a
                          href={profile.profile_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${profile.name} profile`}
                          className="text-slate-400 hover:text-brand-600 dark:hover:text-brand-400"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">{profile.method}</p>
                  </div>
                  <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}>
                    {profile.badge}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                  {stats.map((stat) => (
                    <div key={stat.label} className="min-w-0">
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">{stat.label}</div>
                      <div className="text-sm font-semibold tabular-nums truncate text-slate-900 dark:text-white" title={stat.value}>
                        {stat.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <label htmlFor={`handle-${key}`} className="sr-only">
                    {meta.inputLabel}
                  </label>
                  <input
                    id={`handle-${key}`}
                    value={handleInputs[key]}
                    onChange={(e) => setHandleInputs((prev) => ({ ...prev, [key]: e.target.value }))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        void handleSyncPlatform(key)
                      }
                    }}
                    placeholder={meta.placeholder}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500"
                  />
                  <button
                    type="button"
                    disabled={syncingPlatform === key}
                    onClick={() => void handleSyncPlatform(key)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700 transition-colors"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingPlatform === key ? 'animate-spin' : ''}`} aria-hidden="true" />
                    <span>Sync</span>
                  </button>
                  {profile.connected && (
                    <button
                      type="button"
                      aria-label={`Disconnect ${profile.name}`}
                      disabled={syncingPlatform === key}
                      onClick={() => void handleDisconnectPlatform(key)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors"
                      title={`Disconnect ${profile.name}`}
                    >
                      <Unlink className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {meta.supportsManual && isManualOpen && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2.5 dark:border-amber-800/60 dark:bg-amber-950/25">
                    <div className="flex items-center justify-between text-xs font-medium text-amber-900 dark:text-amber-200">
                      <span>Manual {profile.name} Snapshot</span>
                      <button
                        type="button"
                        onClick={() => setManualOpenMap((prev) => ({ ...prev, [key]: false }))}
                        className="text-amber-700 hover:underline dark:text-amber-300"
                      >
                        Hide
                      </button>
                    </div>
                    {key === 'codechef' && (
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={0}
                          value={draft.rating}
                          onChange={(e) => updateManualField('codechef', 'rating', e.target.value)}
                          placeholder="Rating"
                          aria-label="Manual CodeChef rating"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                        <input
                          type="text"
                          maxLength={8}
                          value={draft.stars}
                          onChange={(e) => updateManualField('codechef', 'stars', e.target.value)}
                          placeholder="e.g. 5★"
                          aria-label="Manual CodeChef stars"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={draft.solved}
                          onChange={(e) => updateManualField('codechef', 'solved', e.target.value)}
                          placeholder="Solved"
                          aria-label="Manual CodeChef problems solved"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                      </div>
                    )}
                    {key === 'hackerrank' && (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          maxLength={24}
                          value={draft.stars}
                          onChange={(e) => updateManualField('hackerrank', 'stars', e.target.value)}
                          placeholder="e.g. 5★ Problem Solving"
                          aria-label="Manual HackerRank badge"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={draft.solved}
                          onChange={(e) => updateManualField('hackerrank', 'solved', e.target.value)}
                          placeholder="Solved"
                          aria-label="Manual HackerRank problems solved"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                      </div>
                    )}
                    {key === 'hackerearth' && (
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={0}
                          value={draft.rating}
                          onChange={(e) => updateManualField('hackerearth', 'rating', e.target.value)}
                          placeholder="Rating"
                          aria-label="Manual HackerEarth rating"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                        <input
                          type="text"
                          maxLength={20}
                          value={draft.stars}
                          onChange={(e) => updateManualField('hackerearth', 'stars', e.target.value)}
                          placeholder="Tier / Rank"
                          aria-label="Manual HackerEarth tier"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={draft.solved}
                          onChange={(e) => updateManualField('hackerearth', 'solved', e.target.value)}
                          placeholder="Solved"
                          aria-label="Manual HackerEarth problems solved"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                      </div>
                    )}
                    {key === 'gfg' && (
                      <div className="grid grid-cols-3 gap-2">
                        <input
                          type="number"
                          min={0}
                          value={draft.solved}
                          onChange={(e) => updateManualField('gfg', 'solved', e.target.value)}
                          placeholder="Solved"
                          aria-label="Manual GFG problems solved"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          value={draft.score}
                          onChange={(e) => updateManualField('gfg', 'score', e.target.value)}
                          placeholder="Score"
                          aria-label="Manual GFG coding score"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                        <input
                          type="number"
                          min={1}
                          value={draft.rank}
                          onChange={(e) => updateManualField('gfg', 'rank', e.target.value)}
                          placeholder="Rank #"
                          aria-label="Manual GFG institute rank"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                        />
                      </div>
                    )}
                  </div>
                )}

                {errorMsg && (
                  <p role="alert" className="text-xs text-rose-700 dark:text-rose-400">
                    {errorMsg}
                  </p>
                )}

                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                  <span className="truncate">{profile.status}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {meta.supportsManual && !isManualOpen && (
                      <button
                        type="button"
                        onClick={() => setManualOpenMap((prev) => ({ ...prev, [key]: true }))}
                        className="font-medium text-brand-700 hover:underline dark:text-brand-400"
                      >
                        Manual entry
                      </button>
                    )}
                    <span>{formatSyncTimestamp(profile.last_synced_at)}</span>
                  </div>
                </div>
              </div>
            </article>
          )
        })}
      </section>

      {/* Topic Mastery Chart + Unified Career Vault Records */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section
          aria-labelledby="topic-mastery-heading"
          className="lg:col-span-4 rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div>
            <h2 id="topic-mastery-heading" className="text-base font-semibold text-slate-900 dark:text-white">
              Topic mastery across platforms
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
              Aggregated from synced coding handles and tagged Career Vault records.
            </p>
          </div>

          <div className="space-y-3.5" role="list" aria-label="Topic mastery counts">
            {topicRows.entries.map(({ topic, count }) => {
              const pct = topicRows.totalCount > 0 ? Math.max(count > 0 ? 6 : 0, Math.round((count / topicRows.maxCount) * 100)) : 0
              return (
                <div key={topic} role="listitem" className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 dark:text-zinc-300">{topic}</span>
                    <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{count}</span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                    <div
                      className="h-full rounded-full bg-brand-500 transition-[width] duration-300 ease-out motion-reduce:transition-none"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {topicRows.totalCount === 0 && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-400">
              Sync a coding handle above or tag your Vault records (Graphs, DP, System Design) to visualize topic depth.
            </p>
          )}
        </section>

        <section aria-label="Career Vault records" className="lg:col-span-8 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter records by category">
              {RECORD_CATEGORIES.map((cat) => {
                const active = categoryFilter === cat
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCategoryFilter(cat)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {cat === 'all' ? 'All records' : cat}
                  </button>
                )
              })}
            </div>

            <div className="relative sm:w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              <label htmlFor="vault-record-search" className="sr-only">Filter Career Vault records</label>
              <input
                id="vault-record-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by skill, title, or tag..."
                className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white dark:placeholder:text-zinc-500"
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-white p-12 text-sm text-slate-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
              <LoaderCircle className="mr-2 h-4 w-4 animate-spin text-brand-600" aria-hidden="true" />
              Loading your Career Vault...
            </div>
          ) : filteredRecords.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <p className="text-sm font-medium text-slate-800 dark:text-zinc-200">
                {records.length === 0
                  ? 'No structured Career Vault records yet.'
                  : 'No Career Vault records match that filter.'}
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-md mx-auto">
                {records.length === 0
                  ? 'Add a hackathon, system design lab, project, or internship highlight, or sync your coding and GitHub handles above.'
                  : 'Clear your search query or switch back to All records.'}
              </p>
              {records.length === 0 && (
                <button
                  type="button"
                  onClick={() => setAddModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add your first record</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRecords.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-zinc-800 dark:text-zinc-300">
                          {item.category}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-zinc-400">{item.source}</span>
                        {item.verified && (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Verified
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                    </div>
                    {item.metric && (
                      <span className="shrink-0 self-start rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
                        {item.metric}
                      </span>
                    )}
                  </div>

                  <p className="text-sm leading-relaxed text-slate-700 dark:text-zinc-300">{item.bullet}</p>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-2.5 dark:border-zinc-800">
                    <div className="flex flex-wrap gap-1.5">
                      {item.tags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busyRecordId === item.id}
                        onClick={() => void handleToggleInResume(item)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                          item.in_resume
                            ? 'border-brand-200 bg-brand-50 text-brand-900 dark:border-brand-800/70 dark:bg-brand-950/40 dark:text-brand-200'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700'
                        }`}
                      >
                        {item.in_resume ? 'Included in Resume' : 'Insert into Resume'}
                      </button>
                      <button
                        type="button"
                        aria-label={`Copy bullet for ${item.title}`}
                        onClick={() => void handleCopyBullet(item.id, item.bullet)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 transition-colors"
                        title="Copy resume bullet"
                      >
                        {copiedId === item.id ? (
                          <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${item.title}`}
                        disabled={busyRecordId === item.id}
                        onClick={() => void handleDeleteRecord(item.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors"
                        title="Delete record"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          {rawSnippets.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Highlights detected in your Raw Brag Sheet Notes
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Promote any saved note bullet into a structured Career Vault card.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRawModalOpen(true)}
                  className="text-xs font-semibold text-brand-700 hover:underline dark:text-brand-400"
                >
                  Edit full notes
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-zinc-800">
                {rawSnippets.map((snippet) => (
                  <div key={snippet.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        {snippet.sectionTitle}
                      </span>
                      <p className="text-sm text-slate-700 dark:text-zinc-300">{snippet.text}</p>
                    </div>
                    <button
                      type="button"
                      disabled={submittingRecord}
                      onClick={() => void handlePromoteSnippet(snippet.text, snippet.sectionTitle, snippet.metrics)}
                      className="shrink-0 self-start sm:self-center inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 transition-colors"
                    >
                      <Sparkles className="h-3 w-3 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                      <span>Promote to card</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Add Vault Record Modal */}
      {addModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-vault-record-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddModalOpen(false)
          }}
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-center justify-between mb-4">
              <h2 id="add-vault-record-title" className="text-lg font-semibold text-slate-900 dark:text-white">
                Add record to Career Vault
              </h2>
              <button
                type="button"
                aria-label="Close add record modal"
                onClick={() => setAddModalOpen(false)}
                className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className="space-y-4">
              <div>
                <label htmlFor="new-vault-cat" className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Category
                </label>
                <select
                  id="new-vault-cat"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as VaultRecordCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
                >
                  <option value="DSA & Coding">DSA &amp; Coding</option>
                  <option value="Hackathons">Hackathons</option>
                  <option value="System Design">System Design</option>
                  <option value="Projects">Projects</option>
                  <option value="Experience">Experience</option>
                  <option value="General">General</option>
                </select>
              </div>

              <div>
                <label htmlFor="new-vault-title" className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Title
                </label>
                <input
                  id="new-vault-title"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Smart India Hackathon, Distributed Rate Limiter"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="new-vault-source" className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Source
                  </label>
                  <input
                    id="new-vault-source"
                    required
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value)}
                    placeholder="e.g. Hackathon / GitHub / Internship"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500"
                  />
                </div>
                <div>
                  <label htmlFor="new-vault-metric" className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Key metric
                  </label>
                  <input
                    id="new-vault-metric"
                    value={newMetric}
                    onChange={(e) => setNewMetric(e.target.value)}
                    placeholder="e.g. Top 5 / 240 teams, -38% p95"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="new-vault-bullet" className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Resume-ready bullet
                </label>
                <textarea
                  id="new-vault-bullet"
                  rows={3}
                  required
                  value={newBullet}
                  onChange={(e) => setNewBullet(e.target.value)}
                  placeholder="Accomplished [X] as measured by [Y], by building [Z]..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500"
                />
              </div>

              <div>
                <label htmlFor="new-vault-tags" className="block text-sm font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  id="new-vault-tags"
                  value={newTags}
                  onChange={(e) => setNewTags(e.target.value)}
                  placeholder="FastAPI, Graphs, PostgreSQL, Redis"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRecord}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 transition-colors"
                >
                  {submittingRecord && <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  <span>Save to Career Vault</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {rawModalOpen && (
        <CareerVaultModal
          open={rawModalOpen}
          onClose={() => {
            setRawModalOpen(false)
            void loadVault()
          }}
          onVaultUpdated={(hasContent) => emitVaultUpdated(hasContent || records.length > 0)}
        />
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-lg border px-4 py-3 text-sm font-medium shadow-md ${
            toast.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200'
              : toast.tone === 'warning'
                ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200'
                : 'border-slate-200 bg-white text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  )
}
