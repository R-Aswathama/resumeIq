import axios from 'axios'

const TRACE_ID_PATTERN = /^[A-Za-z0-9._-]{1,64}$/
const SESSION_ID_STORAGE_KEY = 'resumeiq_session_id'
const FLOW_TTL_MS = 30_000

let activeFlowId: string | null = null
let activeFlowExpiresAt = 0
let memorySessionId: string | null = null

export function generateTraceId(prefix?: string): string {
  let raw: string
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    raw = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  } else {
    raw = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
  }
  const normalizedPrefix = prefix
    ? prefix.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 20)
    : ''
  const combined = normalizedPrefix ? `${normalizedPrefix}-${raw}` : raw
  return combined.slice(0, 64)
}

export function getSessionId(): string {
  if (typeof sessionStorage !== 'undefined') {
    try {
      const existing = sessionStorage.getItem(SESSION_ID_STORAGE_KEY)
      if (existing && TRACE_ID_PATTERN.test(existing)) {
        return existing
      }
      const created = generateTraceId('tab')
      sessionStorage.setItem(SESSION_ID_STORAGE_KEY, created)
      return created
    } catch {
      // Fall back to in-memory tab ID when sessionStorage is unavailable.
    }
  }
  if (!memorySessionId) {
    memorySessionId = generateTraceId('tab')
  }
  return memorySessionId
}

export function startFlow(actionName?: string): string {
  activeFlowId = generateTraceId(actionName)
  activeFlowExpiresAt = Date.now() + FLOW_TTL_MS
  return activeFlowId
}

export function getCurrentFlowId(): string | null {
  if (!activeFlowId) return null
  if (Date.now() > activeFlowExpiresAt) {
    activeFlowId = null
    activeFlowExpiresAt = 0
    return null
  }
  return activeFlowId
}

export function clearFlow(flowId?: string): void {
  if (!flowId || activeFlowId === flowId) {
    activeFlowId = null
    activeFlowExpiresAt = 0
  }
}

export function readTraceHeader(headers: unknown, name: string): string | null {
  if (!headers || typeof headers !== 'object') return null
  const maybeHeaders = headers as { get?: (key: string) => unknown } & Record<string, unknown>
  if (typeof maybeHeaders.get === 'function') {
    const value = maybeHeaders.get(name)
    if (typeof value === 'string' && TRACE_ID_PATTERN.test(value.trim())) {
      return value.trim()
    }
  }
  const targetLower = name.toLowerCase()
  for (const [key, value] of Object.entries(maybeHeaders)) {
    if (key.toLowerCase() === targetLower && typeof value === 'string' && TRACE_ID_PATTERN.test(value.trim())) {
      return value.trim()
    }
  }
  return null
}

export function setTraceHeader(headers: Record<string, unknown>, key: string, value: string): void {
  const maybeHeaders = headers as { set?: (k: string, v: string) => void }
  if (typeof maybeHeaders.set === 'function') {
    maybeHeaders.set(key, value)
  } else {
    headers[key] = value
  }
}

export function extractCorrelationId(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null
  return readTraceHeader(err.response?.headers, 'x-correlation-id')
}
