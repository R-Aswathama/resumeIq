import { beforeEach, describe, expect, it } from 'vitest'
import type { StructuredResume } from '../../types'
import {
  clearLocalDraftBackup,
  formatBackupAge,
  readLocalDraftBackup,
  saveLocalDraftBackup,
} from './draftRecovery'

function sampleDoc(name: string): StructuredResume {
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

describe('draftRecovery', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('saves, reads, and clears a scoped local draft backup', () => {
    saveLocalDraftBackup('resume-42', {
      savedAt: 1000,
      baseSignature: 'sig-1',
      document: sampleDoc('Jane Unsaved'),
      presentation: null,
    })

    const restored = readLocalDraftBackup('resume-42', 2000)
    expect(restored?.document.contact.full_name).toBe('Jane Unsaved')
    expect(readLocalDraftBackup('resume-99', 2000)).toBeNull()

    clearLocalDraftBackup('resume-42')
    expect(readLocalDraftBackup('resume-42', 2000)).toBeNull()
  })

  it('discards stale backups older than 7 days and formats relative ages', () => {
    saveLocalDraftBackup('resume-old', {
      savedAt: 1000,
      baseSignature: 'sig-1',
      document: sampleDoc('Old Draft'),
      presentation: null,
    })
    const eightDaysLater = 1000 + 8 * 24 * 60 * 60 * 1000
    expect(readLocalDraftBackup('resume-old', eightDaysLater)).toBeNull()

    expect(formatBackupAge(1000, 30_000)).toBe('just now')
    expect(formatBackupAge(1000, 1000 + 5 * 60 * 1000)).toBe('5 min ago')
    expect(formatBackupAge(1000, 1000 + 2 * 60 * 60 * 1000)).toBe('2 hrs ago')
  })
})
