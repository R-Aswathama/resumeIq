import type { StructuredResume, StructuredResumeBullet } from '../../types'

export const MAX_HISTORY_STEPS = 20
export const DEFAULT_COALESCE_MS = 900

export interface DraftHistoryTarget {
  section: string
  entryId?: string
  bulletId?: string
}

export interface DraftHistoryEntry {
  draft: StructuredResume
  label: string
  isAi: boolean
  timestamp: number
  target?: DraftHistoryTarget | null
}

export interface DraftHistoryState {
  past: DraftHistoryEntry[]
  future: DraftHistoryEntry[]
}

export interface PushHistoryOptions {
  label?: string
  isAi?: boolean
  now?: number
  coalesceMs?: number
  nextDraft?: StructuredResume
  target?: DraftHistoryTarget | null
}

export function createEmptyDraftHistory(): DraftHistoryState {
  return { past: [], future: [] }
}

const BUILTIN_SECTION_LABELS: Record<string, string> = {
  contact: 'Contact',
  summary: 'Summary',
  experience: 'Experience',
  projects: 'Projects',
  education: 'Education',
  skills: 'Skills',
  achievements: 'Achievements',
  sections: 'Layout',
}

export function formatHistorySectionLabel(
  section: string | undefined | null,
  draft?: StructuredResume | null,
): string | null {
  if (!section) return null
  if (BUILTIN_SECTION_LABELS[section]) {
    return BUILTIN_SECTION_LABELS[section]
  }
  const layoutTitle = draft?.section_layout
    ?.find((item) => item.section_id === section)
    ?.title?.trim()
  return layoutTitle || 'Custom section'
}

function diffBullets(
  prevBullets: StructuredResumeBullet[],
  nextBullets: StructuredResumeBullet[],
): { bulletId: string; verb: 'Added' | 'Removed' | 'Edited' } | null {
  if (prevBullets === nextBullets) return null
  const prevMap = new Map(prevBullets.map((b) => [b.id, b]))
  const nextMap = new Map(nextBullets.map((b) => [b.id, b]))

  for (const bullet of nextBullets) {
    const before = prevMap.get(bullet.id)
    if (!before) return { bulletId: bullet.id, verb: 'Added' }
    if (before === bullet) continue
    if (before.text !== bullet.text) return { bulletId: bullet.id, verb: 'Edited' }
  }
  for (const bullet of prevBullets) {
    if (!nextMap.has(bullet.id)) return { bulletId: bullet.id, verb: 'Removed' }
  }
  if (prevBullets.length === nextBullets.length) {
    for (let i = 0; i < nextBullets.length; i += 1) {
      if (prevBullets[i]?.id !== nextBullets[i]?.id) {
        return { bulletId: nextBullets[i].id, verb: 'Edited' }
      }
    }
  }
  return null
}

function diffEntrySection<T extends { id: string }>(
  section: string,
  sectionLabel: string,
  prevList: T[],
  nextList: T[],
  getBullets?: (item: T) => StructuredResumeBullet[],
): { target: DraftHistoryTarget; label: string } | null {
  if (prevList === nextList) return null
  const prevMap = new Map(prevList.map((entry) => [entry.id, entry]))
  const nextMap = new Map(nextList.map((entry) => [entry.id, entry]))

  for (const entry of nextList) {
    const before = prevMap.get(entry.id)
    if (!before) {
      return {
        target: { section, entryId: entry.id },
        label: `Added ${sectionLabel}`,
      }
    }
    if (before === entry) continue
    if (getBullets) {
      const bulletDiff = diffBullets(getBullets(before), getBullets(entry))
      if (bulletDiff) {
        return {
          target: { section, entryId: entry.id, bulletId: bulletDiff.bulletId },
          label: `${bulletDiff.verb} ${sectionLabel} bullet`,
        }
      }
    }
    if (JSON.stringify(before) !== JSON.stringify(entry)) {
      return {
        target: { section, entryId: entry.id },
        label: `Edited ${sectionLabel}`,
      }
    }
  }

  for (const entry of prevList) {
    if (!nextMap.has(entry.id)) {
      return {
        target: { section, entryId: entry.id },
        label: `Removed ${sectionLabel}`,
      }
    }
  }

  if (prevList.length === nextList.length) {
    for (let i = 0; i < nextList.length; i += 1) {
      if (prevList[i]?.id !== nextList[i]?.id) {
        return {
          target: { section, entryId: nextList[i].id },
          label: `Reordered ${sectionLabel}`,
        }
      }
    }
  }

  return null
}

/**
 * Detect which section, entry, and bullet changed between two resume drafts
 * so Undo/Redo can jump directly to the edited location and highlight it.
 */
export function detectDraftChange(
  previousDraft: StructuredResume,
  nextDraft: StructuredResume,
): { target: DraftHistoryTarget; label: string } | null {
  const expDiff = diffEntrySection(
    'experience',
    'Experience',
    previousDraft.experience ?? [],
    nextDraft.experience ?? [],
    (item) => item.bullets ?? [],
  )
  if (expDiff) return expDiff

  const projDiff = diffEntrySection(
    'projects',
    'Project',
    previousDraft.projects ?? [],
    nextDraft.projects ?? [],
    (item) => item.bullets ?? [],
  )
  if (projDiff) return projDiff

  const eduDiff = diffEntrySection(
    'education',
    'Education',
    previousDraft.education ?? [],
    nextDraft.education ?? [],
    (item) => item.details ?? [],
  )
  if (eduDiff) return eduDiff

  const skillsDiff = diffEntrySection(
    'skills',
    'Skills',
    previousDraft.skills ?? [],
    nextDraft.skills ?? [],
  )
  if (skillsDiff) return skillsDiff

  const prevAch = previousDraft.achievements ?? []
  const nextAch = nextDraft.achievements ?? []
  if (prevAch !== nextAch) {
    const prevAchMap = new Map(prevAch.map((item) => [item.id, item]))
    const nextAchMap = new Map(nextAch.map((item) => [item.id, item]))
    for (const item of nextAch) {
      const before = prevAchMap.get(item.id)
      if (!before) {
        return {
          target: { section: 'achievements', entryId: item.id, bulletId: item.id },
          label: 'Added Achievement',
        }
      }
      if (before === item) continue
      if (before.text !== item.text || (before.url ?? null) !== (item.url ?? null)) {
        return {
          target: { section: 'achievements', entryId: item.id, bulletId: item.id },
          label: 'Edited Achievement',
        }
      }
    }
    for (const item of prevAch) {
      if (!nextAchMap.has(item.id)) {
        return {
          target: { section: 'achievements', entryId: item.id, bulletId: item.id },
          label: 'Removed Achievement',
        }
      }
    }
  }

  if ((previousDraft.summary ?? '') !== (nextDraft.summary ?? '')) {
    return {
      target: { section: 'summary', entryId: 'summary-body' },
      label: 'Edited Summary',
    }
  }

  if (
    previousDraft.contact !== nextDraft.contact &&
    JSON.stringify(previousDraft.contact) !== JSON.stringify(nextDraft.contact)
  ) {
    return {
      target: { section: 'contact' },
      label: 'Edited Contact',
    }
  }

  const prevCustom = previousDraft.custom_sections ?? []
  const nextCustom = nextDraft.custom_sections ?? []
  if (prevCustom !== nextCustom) {
    const prevCustomMap = new Map(prevCustom.map((sec) => [sec.id, sec]))
    const nextCustomMap = new Map(nextCustom.map((sec) => [sec.id, sec]))

    for (const sec of nextCustom) {
      const title = formatHistorySectionLabel(sec.id, nextDraft) || 'Custom section'
      const before = prevCustomMap.get(sec.id)
      if (!before) {
        return {
          target: { section: sec.id },
          label: `Added ${title}`,
        }
      }
      if (before === sec) continue
      const entryDiff = diffEntrySection(
        sec.id,
        title,
        before.entries ?? [],
        sec.entries ?? [],
        (item) => item.bullets ?? [],
      )
      if (entryDiff) return entryDiff
    }

    for (const sec of prevCustom) {
      if (!nextCustomMap.has(sec.id)) {
        const title = formatHistorySectionLabel(sec.id, previousDraft) || 'Custom section'
        return {
          target: { section: 'sections' },
          label: `Removed ${title}`,
        }
      }
    }
  }

  if (
    (previousDraft.section_layout !== nextDraft.section_layout &&
      JSON.stringify(previousDraft.section_layout ?? []) !== JSON.stringify(nextDraft.section_layout ?? [])) ||
    (previousDraft.section_order !== nextDraft.section_order &&
      JSON.stringify(previousDraft.section_order ?? []) !== JSON.stringify(nextDraft.section_order ?? []))
  ) {
    return {
      target: { section: 'sections' },
      label: 'Updated section layout',
    }
  }

  return null
}

function sameHistoryTarget(
  a: DraftHistoryTarget | null | undefined,
  b: DraftHistoryTarget | null | undefined,
): boolean {
  if (!a && !b) return true
  if (!a || !b) return false
  return a.section === b.section && a.entryId === b.entryId && a.bulletId === b.bulletId
}

/**
 * Push a snapshot of the previous draft onto the undo stack.
 * Rapid consecutive typing edits on the same target coalesce into a single checkpoint,
 * while AI actions always create their own distinct checkpoint.
 */
export function pushDraftHistory(
  state: DraftHistoryState,
  previousDraft: StructuredResume,
  options: PushHistoryOptions = {},
): DraftHistoryState {
  const detected = options.nextDraft
    ? detectDraftChange(previousDraft, options.nextDraft)
    : null
  const explicitLabel = options.label?.trim()
  const label =
    explicitLabel && explicitLabel !== 'Edit resume'
      ? explicitLabel
      : detected?.label ?? explicitLabel ?? 'Edit resume'
  const target = options.target !== undefined ? options.target : (detected?.target ?? null)
  const isAi = Boolean(options.isAi)
  const now = options.now ?? Date.now()
  const coalesceMs = options.coalesceMs ?? DEFAULT_COALESCE_MS

  const lastEntry = state.past[state.past.length - 1]
  if (
    !isAi &&
    lastEntry &&
    !lastEntry.isAi &&
    lastEntry.label === label &&
    sameHistoryTarget(lastEntry.target, target) &&
    now - lastEntry.timestamp <= coalesceMs
  ) {
    // Keep the earlier draft snapshot so one Undo rolls back the entire continuous typing burst,
    // and just refresh the timestamp while clearing redo future.
    const nextPast = [...state.past.slice(0, -1), { ...lastEntry, timestamp: now }]
    return { past: nextPast, future: [] }
  }

  const entry: DraftHistoryEntry = {
    draft: structuredClone(previousDraft),
    label,
    isAi,
    timestamp: now,
    target,
  }
  const nextPast = [...state.past, entry].slice(-MAX_HISTORY_STEPS)
  return {
    past: nextPast,
    future: [],
  }
}

export function stepDraftUndo(
  state: DraftHistoryState,
  currentDraft: StructuredResume,
  now = Date.now(),
): {
  nextHistory: DraftHistoryState
  restoredDraft: StructuredResume
  entry: DraftHistoryEntry
} | null {
  if (state.past.length === 0) return null
  const entry = state.past[state.past.length - 1]
  const nextPast = state.past.slice(0, -1)
  const redoEntry: DraftHistoryEntry = {
    draft: structuredClone(currentDraft),
    label: entry.label,
    isAi: entry.isAi,
    timestamp: now,
    target: entry.target ?? null,
  }
  const nextFuture = [...state.future, redoEntry].slice(-MAX_HISTORY_STEPS)
  return {
    nextHistory: { past: nextPast, future: nextFuture },
    restoredDraft: structuredClone(entry.draft),
    entry,
  }
}

export function stepDraftRedo(
  state: DraftHistoryState,
  currentDraft: StructuredResume,
  now = Date.now(),
): {
  nextHistory: DraftHistoryState
  restoredDraft: StructuredResume
  entry: DraftHistoryEntry
} | null {
  if (state.future.length === 0) return null
  const entry = state.future[state.future.length - 1]
  const nextFuture = state.future.slice(0, -1)
  const undoEntry: DraftHistoryEntry = {
    draft: structuredClone(currentDraft),
    label: entry.label,
    isAi: entry.isAi,
    timestamp: now,
    target: entry.target ?? null,
  }
  const nextPast = [...state.past, undoEntry].slice(-MAX_HISTORY_STEPS)
  return {
    nextHistory: { past: nextPast, future: nextFuture },
    restoredDraft: structuredClone(entry.draft),
    entry,
  }
}

/**
 * Jump directly to a specific checkpoint index in `state.past` (0 = oldest, past.length - 1 = most recent).
 * Intermediate states are preserved on `future` so Redo can still step back forward.
 */
export function jumpDraftHistory(
  state: DraftHistoryState,
  currentDraft: StructuredResume,
  targetPastIndex: number,
  now = Date.now(),
): {
  nextHistory: DraftHistoryState
  restoredDraft: StructuredResume
  entry: DraftHistoryEntry
  stepsUndone: number
} | null {
  if (targetPastIndex < 0 || targetPastIndex >= state.past.length) return null
  const steps = state.past.length - targetPastIndex
  let history = state
  let draft = currentDraft
  let lastEntry: DraftHistoryEntry | null = null

  for (let i = 0; i < steps; i += 1) {
    const stepped = stepDraftUndo(history, draft, now)
    if (!stepped) return null
    history = stepped.nextHistory
    draft = stepped.restoredDraft
    lastEntry = stepped.entry
  }

  if (!lastEntry) return null
  return {
    nextHistory: history,
    restoredDraft: draft,
    entry: lastEntry,
    stepsUndone: steps,
  }
}
