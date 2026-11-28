import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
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
  appendVaultDocument,
  createVaultRecord,
  deleteVaultRecord,
  disconnectVaultPlatform,
  getCareerVault,
  syncVaultPlatform,
  updateVaultRecord,
} from '../api/client'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import { useAuth } from '../auth/AuthContext'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import { extractVaultSnippets } from '../components/ResumeEditor/vaultOutline'
import type {
  CareerVaultResponse,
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
  'github',
  'codechef',
  'atcoder',
  'hackerrank',
  'hackerearth',
  'gfg',
]

interface PlatformUiMeta {
  name: string
  placeholder: string
  supportsManual: boolean
  stats: (p: PlatformProfileStats) => Array<{ label: string; value: string }>
}

const PLATFORM_UI_META: Record<PlatformKey, PlatformUiMeta> = {
  codeforces: {
    name: 'Codeforces',
    placeholder: 'Codeforces handle (e.g. tourist)',
    supportsManual: false,
    stats: (p) => [
      { label: 'Rating', value: String(p.rating ?? 'Unrated') },
      { label: 'Rank', value: p.rank || 'Rated' },
      { label: 'Solved', value: String(p.solved_count) },
    ],
  },
  leetcode: {
    name: 'LeetCode',
    placeholder: 'LeetCode username',
    supportsManual: false,
    stats: (p) => [
      { label: 'Total Solved', value: String(p.solved_count) },
      { label: 'Med / Hard', value: `${p.medium ?? 0} / ${p.hard ?? 0}` },
      { label: 'Contest', value: String(p.contest_rating ?? 'Unrated') },
    ],
  },
  github: {
    name: 'GitHub',
    placeholder: 'GitHub username (imports top repos)',
    supportsManual: false,
    stats: (p) => [
      { label: 'Public Repos', value: String(p.public_repos ?? 0) },
      { label: 'Total Stars', value: `${p.total_stars ?? 0}★` },
      { label: 'Top Language', value: p.top_language || 'Multi' },
    ],
  },
  codechef: {
    name: 'CodeChef',
    placeholder: 'CodeChef username',
    supportsManual: true,
    stats: (p) => [
      { label: 'Rating', value: String(p.rating ?? 'Unrated') },
      { label: 'Stars', value: p.rank || 'Rated' },
      { label: 'Solved', value: String(p.solved_count) },
    ],
  },
  atcoder: {
    name: 'AtCoder',
    placeholder: 'AtCoder username',
    supportsManual: false,
    stats: (p) => [
      { label: 'Rating', value: String(p.rating ?? 'Unrated') },
      { label: 'Color Tier', value: p.rank || 'Unrated' },
      { label: 'AC Count', value: String(p.solved_count) },
    ],
  },
  hackerrank: {
    name: 'HackerRank',
    placeholder: 'HackerRank username',
    supportsManual: true,
    stats: (p) => [
      { label: 'Top Badge', value: p.rank || 'Verified' },
      { label: 'Summary', value: p.badges_summary || 'Active' },
      { label: 'Solved', value: String(p.solved_count) },
    ],
  },
  hackerearth: {
    name: 'HackerEarth',
    placeholder: 'HackerEarth @handle',
    supportsManual: true,
    stats: (p) => [
      { label: 'Rating', value: String(p.rating ?? 'Unrated') },
      { label: 'Status / Tier', value: p.rank || 'Active' },
      { label: 'Solved', value: String(p.solved_count) },
    ],
  },
  gfg: {
    name: 'GeeksforGeeks',
    placeholder: 'GeeksforGeeks username',
    supportsManual: true,
    stats: (p) => [
      { label: 'Coding Score', value: String(p.coding_score ?? '—') },
      { label: 'Inst. Rank', value: p.institute_rank ? `#${p.institute_rank}` : '—' },
      { label: 'Solved', value: String(p.solved_count) },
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

function makeClientAccountId(platform: PlatformKey, handle: string): string {
  return `${platform}:${handle.trim().replace(/^@+/, '').toLowerCase()}`
}

function getAccountKey(profile: PlatformProfileStats): string {
  return profile.account_id || makeClientAccountId(profile.platform, profile.handle)
}

function slugifyHandle(handle: string): string {
  return handle
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'repo'
}

function extractConnectedAccounts(data: CareerVaultResponse): PlatformProfileStats[] {
  if (Array.isArray(data.accounts)) {
    return data.accounts
      .filter((acc) => acc && acc.connected && acc.handle?.trim())
      .map((acc) => ({
        ...acc,
        account_id: acc.account_id || makeClientAccountId(acc.platform, acc.handle),
      }))
  }
  const fallback: PlatformProfileStats[] = []
  for (const key of PLATFORM_ORDER) {
    const item = data.platforms?.[key]
    if (item && item.connected && item.handle?.trim()) {
      fallback.push({
        ...item,
        account_id: item.account_id || makeClientAccountId(item.platform, item.handle),
      })
    }
  }
  return fallback
}

function formatSyncTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Synced'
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
  const fileInput = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  const [rawContent, setRawContent] = useState('')
  const [records, setRecords] = useState<VaultRecord[]>([])
  const [accounts, setAccounts] = useState<PlatformProfileStats[]>([])
  const [topicMastery, setTopicMastery] = useState<Record<string, number>>({})

  const [selectedPlatform, setSelectedPlatform] = useState<PlatformKey>('codeforces')
  const [handleInput, setHandleInput] = useState('')
  const [connectingNew, setConnectingNew] = useState(false)
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null)
  const [connectError, setConnectError] = useState<string | null>(null)
  const [manualOpen, setManualOpen] = useState(false)
  const [manualDraft, setManualDraft] = useState<ManualDraft>({ ...EMPTY_MANUAL })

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
      const nextAccounts = extractConnectedAccounts(data)
      setRawContent(nextRaw)
      setRecords(nextRecords)
      setAccounts(nextAccounts)
      setTopicMastery(data.topic_mastery || {})
      const hasAny = nextRaw.trim().length > 0 || nextRecords.length > 0 || nextAccounts.length > 0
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
      accounts.reduce(
        (sum, acc) =>
          sum + (acc.connected && acc.platform !== 'github' ? Math.max(0, acc.solved_count || 0) : 0),
        0,
      ),
    [accounts],
  )

  const totalGithubRepos = useMemo(
    () =>
      accounts.reduce(
        (sum, acc) =>
          sum + (acc.connected && acc.platform === 'github' ? Math.max(0, acc.public_repos || 0) : 0),
        0,
      ),
    [accounts],
  )

  function applySyncResponse(key: PlatformKey, res: Awaited<ReturnType<typeof syncVaultPlatform>>) {
    const syncedProfile: PlatformProfileStats = {
      ...res.profile,
      account_id: res.profile.account_id || makeClientAccountId(res.profile.platform, res.profile.handle),
    }

    if (Array.isArray(res.accounts)) {
      setAccounts(
        res.accounts.map((acc) => ({
          ...acc,
          account_id: acc.account_id || makeClientAccountId(acc.platform, acc.handle),
        })),
      )
    } else {
      setAccounts((prev) => {
        const idx = prev.findIndex((a) => getAccountKey(a) === getAccountKey(syncedProfile))
        if (idx >= 0) {
          const copy = [...prev]
          copy[idx] = syncedProfile
          return copy
        }
        return [syncedProfile, ...prev]
      })
    }

    setTopicMastery(res.topic_mastery)

    const incomingRecords = [
      ...(res.dsa_record ? [res.dsa_record] : []),
      ...(res.synced_records || []),
    ]
    if (incomingRecords.length > 0 || key === 'github') {
      const ghPrefix = `v-gh-${slugifyHandle(syncedProfile.handle)}-`
      setRecords((prev) => {
        const incomingById = new Map(incomingRecords.map((r) => [r.id, r]))
        const base =
          key === 'github'
            ? prev.filter(
                (r) =>
                  !r.id.startsWith(ghPrefix) &&
                  r.id !== 'v-gh-portfolio' &&
                  !r.id.startsWith('v-gh-repo-'),
              )
            : prev
        const updatedExisting = base.map((r) => incomingById.get(r.id) ?? r)
        const existingIds = new Set(updatedExisting.map((r) => r.id))
        const brandNew = incomingRecords.filter((r) => !existingIds.has(r.id))
        const next = [...brandNew, ...updatedExisting]
        emitVaultUpdated(true)
        return next
      })
    } else {
      emitVaultUpdated(true)
    }
  }

  async function handleConnectAccount(event?: FormEvent) {
    event?.preventDefault()
    const cleanHandle = handleInput.trim()
    const meta = PLATFORM_UI_META[selectedPlatform]
    if (!cleanHandle) {
      setConnectError(`Enter a ${meta.name} handle first.`)
      return
    }
    setConnectingNew(true)
    setConnectError(null)

    const payload: PlatformSyncRequest = {
      handle: cleanHandle,
      allow_resync: false,
    }

    if (manualOpen && meta.supportsManual) {
      if (selectedPlatform === 'codechef' || selectedPlatform === 'hackerearth') {
        if (manualDraft.rating.trim()) payload.manual_rating = Number(manualDraft.rating)
        if (manualDraft.stars.trim()) payload.manual_stars = manualDraft.stars.trim()
        if (manualDraft.solved.trim()) payload.manual_solved_count = Number(manualDraft.solved)
      } else if (selectedPlatform === 'hackerrank') {
        if (manualDraft.stars.trim()) payload.manual_stars = manualDraft.stars.trim()
        if (manualDraft.solved.trim()) payload.manual_solved_count = Number(manualDraft.solved)
      } else if (selectedPlatform === 'gfg') {
        if (manualDraft.solved.trim()) payload.manual_solved_count = Number(manualDraft.solved)
        if (manualDraft.score.trim()) payload.manual_coding_score = Number(manualDraft.score)
        if (manualDraft.rank.trim()) payload.manual_institute_rank = Number(manualDraft.rank)
      }
    }

    try {
      const res = await syncVaultPlatform(selectedPlatform, payload)
      applySyncResponse(selectedPlatform, res)
      setHandleInput('')
      setManualOpen(false)
      setManualDraft({ ...EMPTY_MANUAL })
      showToast(
        res.warning || `${res.profile.name} connected for @${res.profile.handle}`,
        res.warning ? 'warning' : 'success',
      )
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : `Could not connect ${meta.name}.`
      setConnectError(message)
      if (meta.supportsManual && !message.toLowerCase().includes('already connected')) {
        setManualOpen(true)
      }
      showToast(message, 'warning')
    } finally {
      setConnectingNew(false)
    }
  }

  async function handleResyncAccount(account: PlatformProfileStats) {
    const accKey = getAccountKey(account)
    setBusyAccountId(accKey)
    try {
      const res = await syncVaultPlatform(account.platform, {
        handle: account.handle,
        allow_resync: true,
      })
      applySyncResponse(account.platform, res)
      showToast(
        res.warning || `${res.profile.name} (@${res.profile.handle}) refreshed`,
        res.warning ? 'warning' : 'success',
      )
    } catch (caught) {
      showToast(
        caught instanceof Error ? caught.message : `Could not refresh ${account.name}.`,
        'warning',
      )
    } finally {
      setBusyAccountId(null)
    }
  }

  async function handleDisconnectAccount(account: PlatformProfileStats) {
    const accKey = getAccountKey(account)
    setBusyAccountId(accKey)
    try {
      const updated = await disconnectVaultPlatform(account.platform, account.handle)
      const nextAccounts = extractConnectedAccounts(updated)
      setAccounts(nextAccounts)
      setRecords(updated.records || [])
      setTopicMastery(updated.topic_mastery || {})
      emitVaultUpdated(
        rawContent.trim().length > 0 || (updated.records?.length ?? 0) > 0 || nextAccounts.length > 0,
      )
      showToast(`${account.name} (@${account.handle}) disconnected`, 'info')
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not disconnect account.', 'warning')
    } finally {
      setBusyAccountId(null)
    }
  }

  function handleSelectPlatform(nextPlatform: PlatformKey) {
    setSelectedPlatform(nextPlatform)
    setConnectError(null)
    setManualOpen(false)
    setManualDraft({ ...EMPTY_MANUAL })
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
        emitVaultUpdated(rawContent.trim().length > 0 || next.length > 0 || accounts.length > 0)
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

  async function importNotes(file?: File) {
    if (!file || loading || loadError || importing) return
    const validationError = getResumeFileError(file)
    if (validationError) return showToast(validationError, 'warning')
    setImporting(true)
    try {
      const saved = await appendVaultDocument(file)
      setRawContent(saved.raw_content)
      emitVaultUpdated(Boolean(saved.raw_content.trim() || records.length || accounts.length), saved.raw_content)
      showToast(saved.already_imported ? `"${file.name}" was already imported.` : `Imported "${file.name}" into Career Vault.`, 'success')
    } catch (caught) {
      showToast(caught instanceof Error ? caught.message : 'Could not import the document.', 'warning')
    } finally {
      setImporting(false)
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
              Sync public Codeforces, LeetCode, GitHub, CodeChef, AtCoder, HackerRank, HackerEarth, and GeeksforGeeks accounts alongside hackathons and system design labs. Every Resume Analysis and Builder rewrite draws from your real numbers.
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

  const currentPlatformMeta = PLATFORM_UI_META[selectedPlatform]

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
            {totalGithubRepos > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                <GitBranch className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                {totalGithubRepos} GitHub repos
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-zinc-400">
            Sync your coding and GitHub profiles, and organize hackathons, system design labs, projects, and impact records in one place.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          <input hidden ref={fileInput} type="file" accept={RESUME_FILE_ACCEPT} aria-label="Import resume file into Career Vault"
            onChange={event => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              void importNotes(file)
            }} />
          <button type="button" disabled={loading || Boolean(loadError) || importing}
            onClick={() => fileInput.current?.click()}
            onDragOver={event => event.preventDefault()}
            onDrop={event => { event.preventDefault(); void importNotes(event.dataTransfer.files[0]) }}
            className="min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-medium hover:bg-slate-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800">
            {importing ? 'Importing…' : 'Import document'}
          </button>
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
          {loadError} <button type="button" className="ml-2 min-h-11 font-semibold underline" onClick={() => void loadVault()}>Retry loading Vault</button>
        </div>
      )}

      {/* Multi-Account Platform Connect Bar + Clean Connected Profile Cards */}
      <section aria-label="Coding platform sync" className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Connect coding &amp; GitHub profiles
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Select a platform and enter your public handle. You can connect multiple accounts per platform.
              </p>
            </div>
            {currentPlatformMeta.supportsManual && !manualOpen && (
              <button
                type="button"
                onClick={() => setManualOpen(true)}
                className="text-xs font-medium text-brand-700 hover:underline dark:text-brand-400"
              >
                Manual stats fallback
              </button>
            )}
          </div>

          <form onSubmit={handleConnectAccount} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="sm:w-52 shrink-0">
              <label htmlFor="vault-platform-select" className="sr-only">
                Select platform
              </label>
              <select
                id="vault-platform-select"
                value={selectedPlatform}
                onChange={(e) => handleSelectPlatform(e.target.value as PlatformKey)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white"
              >
                {PLATFORM_ORDER.map((key) => (
                  <option key={key} value={key}>
                    {PLATFORM_UI_META[key].name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex-1 min-w-0">
              <label htmlFor="vault-platform-handle" className="sr-only">
                Platform handle
              </label>
              <input
                id="vault-platform-handle"
                value={handleInput}
                onChange={(e) => {
                  setHandleInput(e.target.value)
                  if (connectError) setConnectError(null)
                }}
                placeholder={currentPlatformMeta.placeholder}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:outline-none focus:ring-1 focus:ring-brand-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white dark:placeholder:text-zinc-500"
              />
            </div>

            <button
              type="submit"
              disabled={connectingNew}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-brand-700 disabled:opacity-50 transition-colors"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${connectingNew ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Connect &amp; Sync</span>
            </button>
          </form>

          {currentPlatformMeta.supportsManual && manualOpen && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2.5 dark:border-amber-800/60 dark:bg-amber-950/25">
              <div className="flex items-center justify-between text-xs font-medium text-amber-900 dark:text-amber-200">
                <span>Manual {currentPlatformMeta.name} Snapshot</span>
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="text-amber-700 hover:underline dark:text-amber-300"
                >
                  Hide
                </button>
              </div>
              {selectedPlatform === 'codechef' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={manualDraft.rating}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, rating: e.target.value }))}
                    placeholder="Rating"
                    aria-label="Manual CodeChef rating"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                  <input
                    type="text"
                    maxLength={8}
                    value={manualDraft.stars}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, stars: e.target.value }))}
                    placeholder="e.g. 5★"
                    aria-label="Manual CodeChef stars"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={manualDraft.solved}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, solved: e.target.value }))}
                    placeholder="Problems solved"
                    aria-label="Manual CodeChef problems solved"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                </div>
              )}
              {selectedPlatform === 'hackerrank' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    maxLength={24}
                    value={manualDraft.stars}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, stars: e.target.value }))}
                    placeholder="e.g. 5★ Problem Solving"
                    aria-label="Manual HackerRank badge"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={manualDraft.solved}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, solved: e.target.value }))}
                    placeholder="Problems solved"
                    aria-label="Manual HackerRank problems solved"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                </div>
              )}
              {selectedPlatform === 'hackerearth' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={manualDraft.rating}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, rating: e.target.value }))}
                    placeholder="Rating"
                    aria-label="Manual HackerEarth rating"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                  <input
                    type="text"
                    maxLength={20}
                    value={manualDraft.stars}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, stars: e.target.value }))}
                    placeholder="Tier / Rank"
                    aria-label="Manual HackerEarth tier"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={manualDraft.solved}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, solved: e.target.value }))}
                    placeholder="Problems solved"
                    aria-label="Manual HackerEarth problems solved"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                </div>
              )}
              {selectedPlatform === 'gfg' && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={manualDraft.solved}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, solved: e.target.value }))}
                    placeholder="Problems solved"
                    aria-label="Manual GFG problems solved"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={manualDraft.score}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, score: e.target.value }))}
                    placeholder="Coding score"
                    aria-label="Manual GFG coding score"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                  <input
                    type="number"
                    min={1}
                    value={manualDraft.rank}
                    onChange={(e) => setManualDraft((prev) => ({ ...prev, rank: e.target.value }))}
                    placeholder="Institute rank #"
                    aria-label="Manual GFG institute rank"
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                </div>
              )}
            </div>
          )}

          {connectError && (
            <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">
              {connectError}
            </p>
          )}
        </div>

        {accounts.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" aria-label="Connected accounts">
            {accounts.map((account) => {
              const accKey = getAccountKey(account)
              const meta = PLATFORM_UI_META[account.platform] ?? PLATFORM_UI_META.codeforces
              const stats = meta.stats(account)
              const isBusy = busyAccountId === accKey

              return (
                <article
                  key={accKey}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 gap-3.5 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {account.name || meta.name}
                      </h3>
                      {account.profile_url ? (
                        <a
                          href={account.profile_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${account.name || meta.name} profile for ${account.handle}`}
                          className="mt-0.5 inline-flex max-w-full items-center gap-1 text-xs font-medium text-slate-600 hover:text-brand-600 dark:text-zinc-400 dark:hover:text-brand-400"
                        >
                          <span className="truncate">@{account.handle}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                        </a>
                      ) : (
                        <p className="mt-0.5 text-xs font-medium text-slate-600 dark:text-zinc-400 truncate">
                          @{account.handle}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500 mr-1">
                        {formatSyncTimestamp(account.last_synced_at)}
                      </span>
                      <button
                        type="button"
                        aria-label={`Re-sync ${account.name || meta.name} ${account.handle}`}
                        disabled={isBusy}
                        onClick={() => void handleResyncAccount(account)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 transition-colors"
                        title="Refresh stats"
                      >
                        <RefreshCw className={`h-3.5 w-3.5 ${isBusy ? 'animate-spin' : ''}`} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Disconnect ${account.name || meta.name} ${account.handle}`}
                        disabled={isBusy}
                        onClick={() => void handleDisconnectAccount(account)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/40 dark:hover:text-rose-400 transition-colors"
                        title="Disconnect account"
                      >
                        <Unlink className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-100 bg-slate-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/60">
                    {stats.map((stat) => (
                      <div key={stat.label} className="min-w-0">
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">{stat.label}</div>
                        <div
                          className="text-sm font-semibold tabular-nums truncate text-slate-900 dark:text-white"
                          title={stat.value}
                        >
                          {stat.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </article>
              )
            })}
          </div>
        )}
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
          onVaultUpdated={(hasContent) => emitVaultUpdated(hasContent || records.length > 0 || accounts.length > 0)}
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
