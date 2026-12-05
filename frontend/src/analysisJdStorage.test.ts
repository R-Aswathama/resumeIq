import { beforeEach, describe, expect, it } from 'vitest'
import { clearAnalysisJdContext, clearOtherAccountsJobContexts, getAnalysisJdContext, saveAnalysisJdContext } from './analysisJdStorage'

describe('job-description handoffs', () => {
  beforeEach(() => sessionStorage.clear())

  it('retrieves an exact account and document without falling back to a newer job', () => {
    saveAnalysisJdContext('a', 'report', 'old', { jdText: 'First job' })
    saveAnalysisJdContext('a', 'report', 'new', { jdText: 'New job' })
    saveAnalysisJdContext('a', 'resume', 'old', { jdText: 'Tailored copy job' })
    expect(getAnalysisJdContext('a', 'report', 'old')?.jdText).toBe('First job')
    expect(getAnalysisJdContext('a', 'resume', 'old')?.jdText).toBe('Tailored copy job')
    expect(getAnalysisJdContext('b', 'report', 'old')).toBeNull()
    expect(getAnalysisJdContext('a', 'report', 'unseen')).toBeNull()
    expect(getAnalysisJdContext('a', 'report', null)).toBeNull()
    expect(saveAnalysisJdContext(undefined, 'report', 'old', { jdText: 'Guest' })).toBe(false)
    clearAnalysisJdContext('a', 'report', 'old')
    expect(getAnalysisJdContext('a', 'report', 'old')).toBeNull()
    expect(getAnalysisJdContext('a', 'report', 'new')?.jdText).toBe('New job')
  })

  it('removes unowned legacy entries and other accounts while preserving explicit guest draft handoffs', () => {
    sessionStorage.setItem('resumeiq_latest_analysis_jd', '{"jdText":"Unowned"}')
    sessionStorage.setItem('resumeiq_analysis_jd_old', '{"jdText":"Unowned"}')
    sessionStorage.setItem('resumeEditor_pendingDraft', 'Guest draft')
    saveAnalysisJdContext('a', 'report', '1', { jdText: 'Private A' })
    saveAnalysisJdContext('a:b', 'report', '1', { jdText: 'Private B' })
    clearOtherAccountsJobContexts('a')
    expect(getAnalysisJdContext('a', 'report', '1')?.jdText).toBe('Private A')
    expect(getAnalysisJdContext('a:b', 'report', '1')).toBeNull()
    expect(sessionStorage.getItem('resumeiq_latest_analysis_jd')).toBeNull()
    expect(sessionStorage.getItem('resumeiq_analysis_jd_old')).toBeNull()
    clearOtherAccountsJobContexts(null)
    expect(sessionStorage.length).toBe(1)
    expect(sessionStorage.getItem('resumeEditor_pendingDraft')).toBe('Guest draft')
  })
})
