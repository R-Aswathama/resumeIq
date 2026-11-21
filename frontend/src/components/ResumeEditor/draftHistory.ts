import type { StructuredResume } from '../../types'

export const MAX_HISTORY_STEPS = 20
export const DEFAULT_COALESCE_MS = 900

export interface DraftHistoryEntry {
  draft: StructuredResume
  label: string
  isAi: boolean
  timestamp: number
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
}

export function createEmptyDraftHistory(): DraftHistoryState {
  return { past: [], future: [] }
}

/**
 * Push a snapshot of the previous draft onto the undo stack.
 * Rapid consecutive typing edits coalesce into a single checkpoint,
 * while AI actions always create their own distinct checkpoint.
 */
export function pushDraftHistory(
  state: DraftHistoryState,
  previousDraft: StructuredResume,
  options: PushHistoryOptions = {},
): DraftHistoryState {
  const label = options.label ?? 'Edit resume'
  const isAi = Boolean(options.isAi)
  const now = options.now ?? Date.now()
  const coalesceMs = options.coalesceMs ?? DEFAULT_COALESCE_MS

  const lastEntry = state.past[state.past.length - 1]
  if (
    !isAi &&
    lastEntry &&
    !lastEntry.isAi &&
    lastEntry.label === label &&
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
  }
  const nextPast = [...state.past, undoEntry].slice(-MAX_HISTORY_STEPS)
  return {
    nextHistory: { past: nextPast, future: nextFuture },
    restoredDraft: structuredClone(entry.draft),
    entry,
  }
}
