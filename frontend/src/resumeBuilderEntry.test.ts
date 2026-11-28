import { describe, expect, it } from 'vitest'
import { getResumeBuilderStartPath, parseResumeStartIntent } from './resumeBuilderEntry'

describe('resume builder entry', () => {
  it.each([
    { signedIn: false, method: 'scratch' as const, path: '/resume-editor/guest?start=scratch' },
    { signedIn: false, method: 'upload' as const, path: '/resume-editor/guest?start=upload' },
    { signedIn: true, method: 'scratch' as const, path: '/resume-editor/new?start=scratch' },
    { signedIn: true, method: 'upload' as const, path: '/resume-editor/new?start=upload' },
  ])('routes $method to $path', ({ signedIn, method, path }) => {
    expect(getResumeBuilderStartPath(signedIn, method)).toBe(path)
  })

  it.each([false, true])('defaults to scratch when signedIn is %s', (signedIn) => {
    expect(getResumeBuilderStartPath(signedIn)).toBe(getResumeBuilderStartPath(signedIn, 'scratch'))
  })

  it.each(['', '?campaign=home'])('keeps the chooser when no start intent is present: %s', (search) => {
    expect(parseResumeStartIntent(search)).toMatchObject({ method: null, invalid: false })
  })

  it.each([
    { search: '?start=vault', method: 'vault' },
    { search: '?start=scratch', method: 'scratch' },
    { search: '?start=upload', method: 'upload' },
    { search: '?campaign=home&start=scratch', method: 'scratch' },
    { search: '?start=%75pload', method: 'upload' },
  ])('accepts the explicit start intent in $search', ({ search, method }) => {
    expect(parseResumeStartIntent(search)).toMatchObject({ method, invalid: false })
  })

  it.each([
    '?start',
    '?start=',
    '?start=template',
    '?start=SCRATCH',
    '?start=scratch%20',
    '?start=scratch&start=upload',
    '?start=upload&start=upload',
  ])('rejects unknown or ambiguous start intent: %s', (search) => {
    expect(parseResumeStartIntent(search)).toMatchObject({ method: null, invalid: true })
  })

  it('tracks only start intent changes, not unrelated query parameters', () => {
    expect(parseResumeStartIntent('?start=scratch').key).toBe(parseResumeStartIntent('?source=nav&start=scratch').key)
    expect(parseResumeStartIntent('?start=scratch').key).not.toBe(parseResumeStartIntent('?start=upload').key)
    expect(parseResumeStartIntent('?start=unknown').key).not.toBe(parseResumeStartIntent('?start=other').key)
  })
})
