import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildShowcaseUrl } from './showcaseUrl'

describe('buildShowcaseUrl', () => {
  const originalLocation = window.location

  beforeEach(() => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', '')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    })
  })

  it('uses localhost origin during local development', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        hostname: 'localhost',
        origin: 'http://localhost:5173',
      },
    })
    expect(buildShowcaseUrl('tok_123')).toBe('http://localhost:5173/showcase/tok_123')
  })

  it('uses 127.0.0.1 origin during local development', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        hostname: '127.0.0.1',
        origin: 'http://127.0.0.1:8080',
      },
    })
    expect(buildShowcaseUrl('tok_abc')).toBe('http://127.0.0.1:8080/showcase/tok_abc')
  })

  it('keeps staging share links on the issuing Azure Container Apps host', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        hostname: 'resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io',
        origin: 'https://resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io',
      },
    })
    expect(buildShowcaseUrl('XWhlgPfWFtArFGr')).toBe('https://resumeiq-test-app.agreeablesky-ef13cc27.eastus.azurecontainerapps.io/showcase/XWhlgPfWFtArFGr')
  })

  it('respects VITE_PUBLIC_APP_URL when explicitly set', () => {
    vi.stubEnv('VITE_PUBLIC_APP_URL', 'https://custom.tryresumeiq.com')
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: {
        hostname: 'localhost',
        origin: 'http://localhost:5173',
      },
    })
    expect(buildShowcaseUrl('tok_custom')).toBe('https://custom.tryresumeiq.com/showcase/tok_custom')
  })
})
