import { describe, expect, it } from 'vitest'
import type { StructuredResume } from '../../types'
import {
  createEmptyDraftHistory,
  MAX_HISTORY_STEPS,
  pushDraftHistory,
  stepDraftRedo,
  stepDraftUndo,
} from './draftHistory'

function makeDraft(name: string): StructuredResume {
  return {
    schema_version: '2',
    contact: { full_name: name, email: 'jane@example.com', links: [] },
    summary: null,
    education: [],
    experience: [],
    projects: [],
    achievements: [],
    skills: [],
    custom_sections: [],
    section_order: ['summary', 'education', 'experience', 'projects', 'achievements', 'skills'],
  }
}

describe('draftHistory', () => {
  it('supports multi-step undo and redo across typing and AI edits', () => {
    let history = createEmptyDraftHistory()
    const d0 = makeDraft('Step 0')
    const d1 = makeDraft('Step 1')
    const d2 = makeDraft('Step 2')

    history = pushDraftHistory(history, d0, { label: 'Edit resume', isAi: false, now: 1000 })
    history = pushDraftHistory(history, d1, { label: 'Applied AI bullet rewrite', isAi: true, now: 1200 })

    expect(history.past).toHaveLength(2)

    const undo1 = stepDraftUndo(history, d2, 2000)
    expect(undo1?.restoredDraft.contact.full_name).toBe('Step 1')
    expect(undo1?.entry.isAi).toBe(true)

    const undo2 = stepDraftUndo(undo1!.nextHistory, undo1!.restoredDraft, 2100)
    expect(undo2?.restoredDraft.contact.full_name).toBe('Step 0')
    expect(undo2?.nextHistory.past).toHaveLength(0)
    expect(undo2?.nextHistory.future).toHaveLength(2)

    const redo1 = stepDraftRedo(undo2!.nextHistory, undo2!.restoredDraft, 2200)
    expect(redo1?.restoredDraft.contact.full_name).toBe('Step 1')

    const redo2 = stepDraftRedo(redo1!.nextHistory, redo1!.restoredDraft, 2300)
    expect(redo2?.restoredDraft.contact.full_name).toBe('Step 2')
    expect(redo2?.nextHistory.future).toHaveLength(0)
  })

  it('coalesces rapid consecutive typing bursts while keeping AI checkpoints separate', () => {
    let history = createEmptyDraftHistory()
    history = pushDraftHistory(history, makeDraft('Initial'), { label: 'Edit resume', isAi: false, now: 1000 })
    history = pushDraftHistory(history, makeDraft('Initia'), { label: 'Edit resume', isAi: false, now: 1300 })
    history = pushDraftHistory(history, makeDraft('Initi'), { label: 'Edit resume', isAi: false, now: 1600 })

    expect(history.past).toHaveLength(1)
    expect(history.past[0].draft.contact.full_name).toBe('Initial')

    // AI action immediately creates a distinct checkpoint even within coalesceMs
    history = pushDraftHistory(history, makeDraft('Typed'), { label: 'Applied AI bullet rewrite', isAi: true, now: 1700 })
    expect(history.past).toHaveLength(2)
  })

  it('caps history at MAX_HISTORY_STEPS entries', () => {
    let history = createEmptyDraftHistory()
    for (let i = 0; i < MAX_HISTORY_STEPS + 8; i += 1) {
      history = pushDraftHistory(history, makeDraft(`Step ${i}`), {
        label: `AI edit ${i}`,
        isAi: true,
        now: 1000 + i * 2000,
      })
    }
    expect(history.past).toHaveLength(MAX_HISTORY_STEPS)
    expect(history.past[0].draft.contact.full_name).toBe('Step 8')
  })
})
