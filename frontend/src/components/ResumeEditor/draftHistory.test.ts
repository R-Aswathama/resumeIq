import { describe, expect, it } from 'vitest'
import type { StructuredResume } from '../../types'
import {
  createEmptyDraftHistory,
  detectDraftChange,
  formatHistorySectionLabel,
  jumpDraftHistory,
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

  it('auto-detects exact changed section, entry, and bullet and separates coalescing across different bullets', () => {
    const base: StructuredResume = {
      ...makeDraft('Jane Doe'),
      experience: [
        {
          id: 'exp-1',
          organization: 'Acme',
          title: 'Engineer',
          bullets: [
            { id: 'b-1', text: 'Original bullet one.' },
            { id: 'b-2', text: 'Original bullet two.' },
          ],
        },
      ],
    }
    const editB1 = structuredClone(base)
    editB1.experience[0].bullets[0].text = 'Updated bullet one.'

    const editB2 = structuredClone(editB1)
    editB2.experience[0].bullets[1].text = 'Updated bullet two.'

    const diff1 = detectDraftChange(base, editB1)
    expect(diff1).toEqual({
      target: { section: 'experience', entryId: 'exp-1', bulletId: 'b-1' },
      label: 'Edited Experience bullet',
    })

    let history = createEmptyDraftHistory()
    history = pushDraftHistory(history, base, { nextDraft: editB1, now: 1000 })
    // Rapid edit on a different bullet within coalesceMs must NOT coalesce with bullet 1
    history = pushDraftHistory(history, editB1, { nextDraft: editB2, now: 1300 })

    expect(history.past).toHaveLength(2)
    expect(history.past[0].target).toEqual({ section: 'experience', entryId: 'exp-1', bulletId: 'b-1' })
    expect(history.past[1].target).toEqual({ section: 'experience', entryId: 'exp-1', bulletId: 'b-2' })
    expect(formatHistorySectionLabel('experience', base)).toBe('Experience')
  })

  it('jumps directly to an older checkpoint while preserving Redo steps', () => {
    const d0 = makeDraft('Step 0')
    const d1 = makeDraft('Step 1')
    const d2 = makeDraft('Step 2')
    const d3 = makeDraft('Step 3')

    let history = createEmptyDraftHistory()
    history = pushDraftHistory(history, d0, { label: 'Edit 1', isAi: true, now: 1000, target: { section: 'contact' } })
    history = pushDraftHistory(history, d1, { label: 'Edit 2', isAi: true, now: 2000, target: { section: 'summary' } })
    history = pushDraftHistory(history, d2, { label: 'Edit 3', isAi: true, now: 3000, target: { section: 'projects' } })

    const jumped = jumpDraftHistory(history, d3, 0, 4000)
    expect(jumped).not.toBeNull()
    expect(jumped?.stepsUndone).toBe(3)
    expect(jumped?.restoredDraft.contact.full_name).toBe('Step 0')
    expect(jumped?.entry.target).toEqual({ section: 'contact' })
    expect(jumped?.nextHistory.past).toHaveLength(0)
    expect(jumped?.nextHistory.future).toHaveLength(3)

    // Redo walks back forward step by step
    const r1 = stepDraftRedo(jumped!.nextHistory, jumped!.restoredDraft, 4100)
    expect(r1?.restoredDraft.contact.full_name).toBe('Step 1')
  })
})
