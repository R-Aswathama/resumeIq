import axios from 'axios'
import type {
  AnalysisResponse,
  CompanyProfile,
  CreatedReportShareLink,
  ReportSummary,
  ReportShareLink,
} from '../types'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api'
const browserBindingStorageKey = 'resumeiq_oidc_browser_binding'

export interface AuthenticatedUser {
  id: string
  email: string | null
  display_name: string | null
}

export interface AuthStatus {
  sign_in_available: boolean
  enforcement_mode: 'disabled' | 'observe' | 'required'
}

function csrfToken(): string | undefined {
  if (typeof document === 'undefined') return undefined
  const name = 'resumeiq_csrf='
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(name))
  return entry ? decodeURIComponent(entry.slice(name.length)) : undefined
}

export const api = axios.create({ baseURL, withCredentials: true })

api.interceptors.request.use((config) => {
  const method = config.method?.toUpperCase()
  const token = csrfToken()
  if (token && method && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    config.headers['X-CSRF-Token'] = token
  }
  return config
})

export interface AnalyzeParams {
  resume: File
  jdText?: string
  jdUrl?: string
  company?: string
  role?: string
  candidateName?: string
}

function extractError(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail
    if (typeof detail === 'string') return detail
    if (err.message) return err.message
  }
  return fallback
}

export async function analyze(params: AnalyzeParams): Promise<AnalysisResponse> {
  const form = new FormData()
  form.append('resume', params.resume)
  if (params.jdText) form.append('jd_text', params.jdText)
  if (params.jdUrl) form.append('jd_url', params.jdUrl)
  if (params.company) form.append('company', params.company)
  if (params.role) form.append('role', params.role)
  if (params.candidateName) form.append('candidate_name', params.candidateName)

  try {
    const { data } = await api.post<AnalysisResponse>('/analyze', form)
    return data
  } catch (err) {
    throw new Error(extractError(err, 'Analysis failed. Please try again.'))
  }
}

export async function getReport(id: string): Promise<AnalysisResponse> {
  try {
    const { data } = await api.get<AnalysisResponse>(`/reports/${id}`)
    return data
  } catch (err) {
    throw new Error(extractError(err, 'Report not found.'))
  }
}

export async function getSharedReport(token: string): Promise<AnalysisResponse> {
  try {
    const { data } = await api.get<AnalysisResponse>(`/share/${encodeURIComponent(token)}`)
    return data
  } catch (err) {
    throw new Error(extractError(err, 'This shared report is unavailable.'))
  }
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  try {
    const { data } = await api.get<AuthenticatedUser>('/auth/me')
    return data
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 401) return null
    throw new Error(extractError(err, 'Could not check your account.'))
  }
}

export async function getAuthStatus(): Promise<AuthStatus> {
  try {
    const { data } = await api.get<AuthStatus>('/auth/status')
    return data
  } catch (err) {
    throw new Error(extractError(err, 'Could not check sign-in availability.'))
  }
}

export function beginSignIn(nextPath: string): void {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  const browserBinding = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  sessionStorage.setItem(browserBindingStorageKey, browserBinding)
  const loginPath = `${baseURL.replace(/\/$/, '')}/auth/login?next=${encodeURIComponent(nextPath)}&browser_binding=${encodeURIComponent(browserBinding)}`
  window.location.assign(loginPath)
}

export async function signOut(): Promise<void> {
  try {
    await api.post('/auth/logout')
  } catch (err) {
    throw new Error(extractError(err, 'Could not sign out.'))
  }
}

export async function deleteAccount(): Promise<void> {
  try {
    await api.delete('/auth/account')
  } catch (err) {
    throw new Error(extractError(err, 'Could not delete your account.'))
  }
}

export async function getOwnedReports(): Promise<ReportSummary[]> {
  try {
    const { data } = await api.get<ReportSummary[]>('/reports')
    return data
  } catch (err) {
    throw new Error(extractError(err, 'Could not load your reports.'))
  }
}

export async function getReportShareLinks(reportId: string): Promise<ReportShareLink[]> {
  try {
    const { data } = await api.get<ReportShareLink[]>(`/reports/${reportId}/share-links`)
    return data
  } catch (err) {
    throw new Error(extractError(err, 'Could not load share links.'))
  }
}

export async function createReportShareLink(reportId: string): Promise<CreatedReportShareLink> {
  try {
    const { data } = await api.post<CreatedReportShareLink>(`/reports/${reportId}/share-links`)
    return data
  } catch (err) {
    throw new Error(extractError(err, 'Could not create a share link.'))
  }
}

export async function revokeReportShareLink(reportId: string, shareLinkId: string): Promise<void> {
  try {
    await api.delete(`/reports/${reportId}/share-links/${shareLinkId}`)
  } catch (err) {
    throw new Error(extractError(err, 'Could not revoke the share link.'))
  }
}

export async function getCompanies(): Promise<CompanyProfile[]> {
  try {
    const { data } = await api.get<CompanyProfile[]>('/companies')
    return data
  } catch {
    return []
  }
}
