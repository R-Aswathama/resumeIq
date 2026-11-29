import axios from 'axios'
import type {
  AnalysisResult,
  AnalysisResponse,
  ShowcaseReport,
  CompanyProfile,
  CoverLetter,
  CreatedReportShareLink,
  OutreachKit,
  ReportSummary,
  ReportShareLink,
  GuestResumeDocument,
  ManualResumeSummary,
  ResumeEditorDocument,
  ResumePdfResult,
  ResumePresentation,
  ResumeProposalDecision,
  ResumeReview,
  StructuredResume,
  CareerVaultResponse,
  PlatformKey,
  PlatformSyncRequest,
  PlatformSyncResponse,
  VaultRecord,
  VaultRecordCreateRequest,
  VaultRecordUpdateRequest,
  InlineBulletRewriteRequest,
  InlineBulletRewriteResponse,
  InlineSummaryDraftRequest,
  InlineSummaryDraftResponse,
  TrimBulletsRequest,
  TrimBulletsResponse,
  VaultUpgradeRequest,
  VaultUpgradeResponse,
  VaultPolishResponse,
  VaultImportResponse,
  ParsedJobDetails,
  SkillGroupSuggestion,
  SuggestSkillsRequest,
  SuggestSkillsResponse,
  VaultAppendItem,
  VaultAppendResponse,
  VaultGenerateResumeRequest,
  VaultGenerateResumeResponse,
  VaultMetricEnrichRequest,
  VaultMetricEnrichResponse,
  VaultMetricScanResponse,
} from '../types'

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api'
export const signInDestinationKey = 'resumeiq_oidc_destination'
const browserBindingStorageKey = 'resumeiq_oidc_browser_binding'

export interface AuthenticatedUser {
  id: string
  email: string | null
  display_name: string | null
}

export interface AuthStatus {
  sign_in_available: boolean
  enforcement_mode: 'disabled' | 'observe' | 'required'
  resume_editor_available: boolean
  flexible_resume_builder_available?: boolean
  resume_template_gallery_available?: boolean
  resume_style_panel_available?: boolean
  cover_letter_available?: boolean
}

export interface FeedbackSubmission {
  category: 'idea' | 'problem' | 'other'
  message: string
  contact_email?: string
  page_path: string
}

export interface FeedbackReceipt {
  id: string
  created_at: string
}

export interface SuggestionFeedbackSubmission {
  suggestion_id: string
  action: 'accepted' | 'rejected' | 'edited' | 'ignored' | 'incorrect'
  edited_text?: string
}

function csrfToken(): string | undefined {
  if (typeof document === 'undefined') return undefined
  const name = 'resumeiq_csrf='
  const entry = document.cookie.split('; ').find((cookie) => cookie.startsWith(name))
  return entry ? decodeURIComponent(entry.slice(name.length)) : undefined
}

import {
  clearFlow,
  extractCorrelationId,
  generateTraceId,
  getCurrentFlowId,
  getSessionId,
  readTraceHeader,
  setTraceHeader,
  startFlow,
} from './tracing'
import type { ErrorWithJdFallback } from '../jobUrlFallback'

export {
  clearFlow,
  extractCorrelationId,
  getCurrentFlowId,
  getSessionId,
  startFlow,
}

export const api = axios.create({ baseURL, withCredentials: true })

api.interceptors.request.use((config) => {
  const method = config.method?.toUpperCase()
  const token = csrfToken()
  if (token && method && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    config.headers['X-CSRF-Token'] = token
  }
  const headerBag = (config.headers ?? {}) as unknown as Record<string, unknown>
  if (!readTraceHeader(headerBag, 'X-Correlation-ID')) {
    const correlationId = getCurrentFlowId() ?? generateTraceId('req')
    setTraceHeader(headerBag, 'X-Correlation-ID', correlationId)
  }
  if (!readTraceHeader(headerBag, 'X-Session-ID')) {
    setTraceHeader(headerBag, 'X-Session-ID', getSessionId())
  }
  return config
})

export type AnalyzeParams = ({ resume: File; resumeId?: never } | { resumeId: string; resume?: never }) & {
  jdText?: string
  jdUrl?: string
  company?: string
  role?: string
  candidateName?: string
}

function extractError(err: unknown, fallback: string): string {
  let message = fallback
  if (axios.isAxiosError(err)) {
    const detail = err.response?.data?.detail
    if (typeof detail === 'string') message = detail
    else if (detail && typeof detail === 'object' && typeof detail.message === 'string') message = detail.message
    else if (err.message) message = err.message
  }
  const correlationId = extractCorrelationId(err)
  if (correlationId && !message.includes(`Ref: ${correlationId}`)) {
    return `${message} (Ref: ${correlationId})`
  }
  return message
}

function readResponseHeader(headers: unknown, name: string): string | null {
  if (!headers || typeof headers !== 'object') return null
  const bag = headers as Record<string, unknown> & { get?: (key: string) => unknown }
  if (typeof bag.get === 'function') {
    const val = bag.get(name)
    if (typeof val === 'string' && val.trim()) return val.trim()
  }
  const target = name.toLowerCase()
  for (const [key, value] of Object.entries(bag)) {
    if (key.toLowerCase() === target && typeof value === 'string' && value.trim()) {
      return value.trim()
    }
  }
  return null
}

function decodeHeaderValue(value: string | null): string | null {
  if (!value) return null
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function buildApiError(err: unknown, fallback: string): ErrorWithJdFallback {
  const error: ErrorWithJdFallback = new Error(extractError(err, fallback))
  if (axios.isAxiosError(err) && err.response?.headers) {
    const headers = err.response.headers
    const fallbackFlag = readResponseHeader(headers, 'X-JD-Fallback')
    if (fallbackFlag?.toLowerCase() === 'true') {
      error.jdFallback = {
        requiresManualText: true,
        company: decodeHeaderValue(readResponseHeader(headers, 'X-JD-Company')),
        role: decodeHeaderValue(readResponseHeader(headers, 'X-JD-Role')),
        board: decodeHeaderValue(readResponseHeader(headers, 'X-JD-Board')),
      }
    }
  }
  return error
}

export async function analyze(params: AnalyzeParams): Promise<AnalysisResponse> {
  const form = new FormData()
  if (params.resume) form.append('resume', params.resume)
  else form.append('resume_id', params.resumeId)
  if (params.jdText) form.append('jd_text', params.jdText)
  if (params.jdUrl) form.append('jd_url', params.jdUrl)
  if (params.company) form.append('company', params.company)
  if (params.role) form.append('role', params.role)
  if (params.candidateName) form.append('candidate_name', params.candidateName)

  try {
    const { data } = await api.post<AnalysisResponse>('/analyze', form)
    return data
  } catch (err) {
    const error = buildApiError(err, 'Analysis failed. Please try again.')
    if (axios.isAxiosError(err) && err.response?.status === 429) {
      const retry = readResponseHeader(err.response.headers, 'Retry-After')
      if (retry) {
        const retryAt = /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry)
        const date = new Date(retryAt)
        if (retryAt > Date.now() && Number.isFinite(date.getTime())) {
          error.message += ` Try again after ${date.toLocaleString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit', month: 'short', day: 'numeric' })}.`
        }
      }
    }
    throw error
  }
}

export async function getReport(id: string): Promise<AnalysisResponse> {
  try {
    const { data } = await api.get<AnalysisResponse>(`/reports/${id}`)
    return data
  } catch (err) {
    throw buildApiError(err, 'Report not found.')
  }
}

export async function getSharedReport(token: string): Promise<ShowcaseReport> {
  try {
    const { data } = await api.get<ShowcaseReport>(`/showcase/${encodeURIComponent(token)}`)
    return data
  } catch (err) {
    throw buildApiError(err, 'This shared report is unavailable.')
  }
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  try {
    const { data } = await api.get<AuthenticatedUser>('/auth/me')
    return data
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 401) return null
    throw buildApiError(err, 'Could not check your account.')
  }
}

export async function getAuthStatus(): Promise<AuthStatus> {
  try {
    const { data } = await api.get<AuthStatus>('/auth/status')
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not check sign-in availability.')
  }
}

export function beginSignIn(nextPath: string): void {
  const bytes = new Uint8Array(32)
  crypto.getRandomValues(bytes)
  const browserBinding = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  sessionStorage.setItem(browserBindingStorageKey, browserBinding)
  sessionStorage.setItem(signInDestinationKey, nextPath)
  const loginPath = `${baseURL.replace(/\/$/, '')}/auth/login?next=${encodeURIComponent(nextPath)}&browser_binding=${encodeURIComponent(browserBinding)}`
  window.location.assign(loginPath)
}

export async function signOut(): Promise<void> {
  try {
    await api.post('/auth/logout')
  } catch (err) {
    throw buildApiError(err, 'Could not sign out.')
  }
}

export async function deleteAccount(): Promise<void> {
  try {
    await api.delete('/auth/account')
  } catch (err) {
    throw buildApiError(err, 'Could not delete your account.')
  }
}

export async function submitFeedback(submission: FeedbackSubmission): Promise<FeedbackReceipt> {
  try {
    const { data } = await api.post<FeedbackReceipt>('/feedback', submission)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not send your feedback. Please try again.')
  }
}

export async function recordReportReviewEvent(reportId: string, event: 'first_review' | 'accepted_edit' | 'pdf_export' | 'docx_export'): Promise<void> {
  try {
    await api.post(`/reports/${encodeURIComponent(reportId)}/review-events`, { event })
  } catch {
    // A diagnostics failure must never interrupt reviewing or editing a draft.
  }
}

export async function submitSuggestionFeedback(
  reportId: string,
  submission: SuggestionFeedbackSubmission,
): Promise<FeedbackReceipt> {
  try {
    const { data } = await api.post<FeedbackReceipt>(`/reports/${reportId}/suggestion-feedback`, submission)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not save that suggestion feedback. Please try again.')
  }
}

// Share only overlapping reads from the same AuthProvider user object.
// A fresh login (even to the same account) gets a separate request scope.
function summaryReader<T>(path: string, errorMessage: string) {
  let pending = new WeakMap<AuthenticatedUser, Map<number | undefined, Promise<T[]>>>()

  async function fetchList(limit?: number): Promise<T[]> {
    try {
      const { data } = await api.get<T[]>(path, { params: { limit } })
      return data
    } catch (err) {
      throw buildApiError(err, errorMessage)
    }
  }

  api.interceptors.response.use(response => {
    // A read started before a successful write may describe the old list.
    if (response.config.method && !['get', 'head', 'options'].includes(response.config.method)) {
      pending = new WeakMap()
    }
    return response
  })

  return (limit?: number, owner?: AuthenticatedUser | null): Promise<T[]> => {
    if (!owner) return fetchList(limit)
    const requests = pending.get(owner) ?? new Map<number | undefined, Promise<T[]>>()
    const existing = requests.get(limit)
    if (existing) return existing
    pending.set(owner, requests)
    const request = fetchList(limit).finally(() => requests.delete(limit))
    requests.set(limit, request)
    return request
  }
}

export const getOwnedReports = summaryReader<ReportSummary>('/reports', 'Could not load your reports.')

export async function claimTransientReport(report: AnalysisResponse): Promise<AnalysisResponse> {
  try {
    const { data } = await api.post<AnalysisResponse>('/reports/claim', {
      result: report.result,
      candidate_name: report.result.candidate_name,
      target_company: report.result.target_company,
      target_role: report.result.target_role,
      overall_match: report.result.overall_match,
      provider: report.provider,
      structured_resume: report.structured_resume,
      proposals: report.proposals,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not save this report to your account.')
  }
}


export async function getReportShareLinks(reportId: string): Promise<ReportShareLink[]> {
  try {
    const { data } = await api.get<ReportShareLink[]>(`/reports/${reportId}/share-links`)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not load share links.')
  }
}

export async function createReportShareLink(reportId: string): Promise<CreatedReportShareLink> {
  try {
    const { data } = await api.post<CreatedReportShareLink>(`/reports/${reportId}/share-links`)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not create a share link.')
  }
}

export async function revokeReportShareLink(reportId: string, shareLinkId: string): Promise<void> {
  try {
    await api.delete(`/reports/${reportId}/share-links/${shareLinkId}`)
  } catch (err) {
    throw buildApiError(err, 'Could not revoke the share link.')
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

export async function getResumeDocument(reportId: string): Promise<ResumeEditorDocument> {
  try {
    const { data } = await api.get<ResumeEditorDocument>(`/reports/${reportId}/resume`)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not load the resume editor.')
  }
}

export const getManualResumes = summaryReader<ManualResumeSummary>('/resumes', 'Could not load your resumes.')

export async function renameManualResume(resumeId: string, displayName: string): Promise<Pick<ManualResumeSummary, 'id' | 'display_name' | 'updated_at'>> {
  try {
    const { data } = await api.patch<Pick<ManualResumeSummary, 'id' | 'display_name' | 'updated_at'>>(
      `/resumes/${resumeId}/display-name`,
      { display_name: displayName },
    )
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not rename this resume.')
  }
}

export async function updateResumeTags(resumeId: string, tags: string[]): Promise<{ id: string; tags: string[]; updated_at?: string | null }> {
  try {
    const { data } = await api.patch<{ id: string; tags: string[]; updated_at?: string | null }>(
      `/resumes/${resumeId}/tags`,
      { tags },
    )
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not save tags for this resume.')
  }
}

export async function updateReportTags(reportId: string, tags: string[]): Promise<{ id: string; tags: string[]; updated_at?: string | null }> {
  try {
    const { data } = await api.patch<{ id: string; tags: string[]; updated_at?: string | null }>(
      `/reports/${reportId}/tags`,
      { tags },
    )
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not save tags for this report.')
  }
}

export async function createManualResume(
  fullName?: string,
  document?: StructuredResume,
): Promise<ResumeEditorDocument> {
  try {
    const payload: { full_name?: string; document?: StructuredResume } = {}
    if (fullName) payload.full_name = fullName
    if (document) payload.document = document
    const { data } = await api.post<ResumeEditorDocument>('/resumes', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not create a blank resume.')
  }
}

export async function importManualResume(resume: File): Promise<ResumeEditorDocument> {
  const form = new FormData()
  form.append('resume', resume)
  try {
    const { data } = await api.post<ResumeEditorDocument>('/resumes/import', form)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not import this resume.')
  }
}

export async function createGuestResume(fullName: string): Promise<GuestResumeDocument> {
  try {
    const { data } = await api.post<GuestResumeDocument>('/guest-resumes', { full_name: fullName })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not create a blank resume.')
  }
}

export async function importGuestResume(resume: File): Promise<GuestResumeDocument> {
  const form = new FormData()
  form.append('resume', resume)
  try {
    const { data } = await api.post<GuestResumeDocument>('/guest-resumes/import', form)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not import this resume.')
  }
}

export async function previewGuestResumePdf(
  document: StructuredResume,
  presentation?: ResumePresentation | null,
  signal?: AbortSignal,
  etag?: string | null,
): Promise<ResumePdfResult> {
  return renderResumePdf('/guest-resumes', 'preview', document, [], presentation, false, signal, etag)
}

export async function downloadGuestResumePdf(
  document: StructuredResume,
  presentation?: ResumePresentation | null,
): Promise<ResumePdfResult> {
  return renderResumePdf('/guest-resumes', 'pdf', document, [], presentation, true)
}

export async function getManualResume(resumeId: string): Promise<ResumeEditorDocument> {
  try {
    const { data } = await api.get<ResumeEditorDocument>(`/resumes/${resumeId}`)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not load the resume editor.')
  }
}

export async function getManualResumeJobGuidance(
  resumeId: string,
  document: StructuredResume,
  source: { jdText?: string; jdUrl?: string },
): Promise<AnalysisResult> {
  try {
    const { data } = await api.post<AnalysisResult>(`/resumes/${resumeId}/job-guidance`, {
      document,
      jd_text: source.jdText,
      jd_url: source.jdUrl,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not analyze this job right now.')
  }
}

export async function reviewManualResume(
  resumeId: string,
  document: StructuredResume,
): Promise<ResumeReview> {
  try {
    const { data } = await api.post<ResumeReview>(`/resumes/${resumeId}/review`, { document })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not review this resume right now.')
  }
}

export async function generateReportCoverLetter(
  reportId: string,
  document: StructuredResume | null | undefined,
  options: {
    jdText?: string
    jdUrl?: string
    tone: 'formal' | 'conversational'
    length: 'short' | 'medium' | 'long'
    useVault?: boolean
    vaultText?: string
  },
): Promise<CoverLetter> {
  try {
    const { data } = await api.post<CoverLetter>(`/reports/${reportId}/cover-letter`, {
      document: document ?? undefined,
      jd_text: options.jdText,
      jd_url: options.jdUrl,
      tone: options.tone,
      length: options.length,
      use_vault: options.useVault,
      vault_text: options.vaultText,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not generate a cover letter right now.')
  }
}

export async function generateCoverLetter(
  resumeId: string,
  document: StructuredResume,
  options: {
    jdText?: string
    jdUrl?: string
    tone: 'formal' | 'conversational'
    length: 'short' | 'medium' | 'long'
    useVault?: boolean
    vaultText?: string
  },
): Promise<CoverLetter> {
  try {
    const { data } = await api.post<CoverLetter>(`/resumes/${resumeId}/cover-letter`, {
      document,
      jd_text: options.jdText,
      jd_url: options.jdUrl,
      tone: options.tone,
      length: options.length,
      use_vault: options.useVault,
      vault_text: options.vaultText,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not generate a cover letter right now.')
  }
}

export async function generateReportOutreach(
  reportId: string,
  document: StructuredResume | null | undefined,
  options: {
    jdText?: string
    jdUrl?: string
    recipientRole?: 'recruiter' | 'hiring_manager' | 'alumni_peer'
    useVault?: boolean
    vaultText?: string
  },
): Promise<OutreachKit> {
  try {
    const { data } = await api.post<OutreachKit>(`/reports/${reportId}/outreach`, {
      document: document ?? undefined,
      jd_text: options.jdText,
      jd_url: options.jdUrl,
      recipient_role: options.recipientRole ?? 'recruiter',
      use_vault: options.useVault,
      vault_text: options.vaultText,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not generate an outreach kit right now.')
  }
}

export async function generateOutreach(
  resumeId: string,
  document: StructuredResume,
  options: {
    jdText?: string
    jdUrl?: string
    recipientRole?: 'recruiter' | 'hiring_manager' | 'alumni_peer'
    useVault?: boolean
    vaultText?: string
  },
): Promise<OutreachKit> {
  try {
    const { data } = await api.post<OutreachKit>(`/resumes/${resumeId}/outreach`, {
      document,
      jd_text: options.jdText,
      jd_url: options.jdUrl,
      recipient_role: options.recipientRole ?? 'recruiter',
      use_vault: options.useVault,
      vault_text: options.vaultText,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not generate an outreach kit right now.')
  }
}

export async function saveCoverLetter(resumeId: string, body: string): Promise<CoverLetter> {
  try {
    const { data } = await api.put<CoverLetter>(`/resumes/${resumeId}/cover-letter`, { body })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not save this cover letter right now.')
  }
}

export async function uploadResumeSource(reportId: string, resume: File): Promise<ResumeEditorDocument> {
  const form = new FormData()
  form.append('resume', resume)
  try {
    const { data } = await api.post<ResumeEditorDocument>(`/reports/${reportId}/resume/source`, form)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not process the source resume.')
  }
}

export async function linkSavedResumeToReport(
  reportId: string,
  resumeId: string,
): Promise<ResumeEditorDocument> {
  try {
    const { data } = await api.post<ResumeEditorDocument>(`/reports/${reportId}/resume/from-saved`, {
      resume_id: resumeId,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not attach your saved resume to this report.')
  }
}

export async function saveResumeDocument(
  reportId: string,
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  baseVersion: number,
  presentation?: ResumePresentation | null,
): Promise<ResumeEditorDocument> {
  try {
    const { data } = await api.put<ResumeEditorDocument>(`/reports/${reportId}/resume`, {
      document,
      presentation,
      decisions,
      base_version: baseVersion,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not save the resume.')
  }
}

export async function saveManualResume(
  resumeId: string,
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  baseVersion: number,
  presentation?: ResumePresentation | null,
): Promise<ResumeEditorDocument> {
  try {
    const { data } = await api.put<ResumeEditorDocument>(`/resumes/${resumeId}`, {
      document,
      presentation,
      decisions,
      base_version: baseVersion,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not save the resume.')
  }
}

export async function previewResumePdf(
  reportId: string,
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  presentation?: ResumePresentation | null,
  signal?: AbortSignal,
  etag?: string | null,
): Promise<ResumePdfResult> {
  return renderResumePdf(reportId, 'preview', document, decisions, presentation, false, signal, etag)
}

export async function previewManualResumePdf(
  resumeId: string,
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  presentation?: ResumePresentation | null,
  signal?: AbortSignal,
  etag?: string | null,
): Promise<ResumePdfResult> {
  return renderResumePdf(`/resumes/${resumeId}`, 'preview', document, decisions, presentation, false, signal, etag)
}

export async function downloadResumePdf(
  reportId: string,
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  presentation?: ResumePresentation | null,
): Promise<ResumePdfResult> {
  return renderResumePdf(reportId, 'pdf', document, decisions, presentation, true)
}

export async function downloadManualResumePdf(
  resumeId: string,
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  presentation?: ResumePresentation | null,
): Promise<ResumePdfResult> {
  return renderResumePdf(`/resumes/${resumeId}`, 'pdf', document, decisions, presentation, true)
}

export async function getCareerVault(): Promise<CareerVaultResponse> {
  try {
    const { data } = await api.get<CareerVaultResponse>('/vault')
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not load Career Vault.')
  }
}

export class VaultConflictError extends Error {
  constructor(readonly savedNotes: string, readonly revision: string) {
    super('Your saved Career Vault notes have changed. Review the latest notes before saving again.')
  }
}

export async function updateCareerVault(rawContent: string, expectedRevision: string | undefined): Promise<CareerVaultResponse> {
  try {
    const { data } = await api.put<CareerVaultResponse>('/vault', { raw_content: rawContent, expected_revision: expectedRevision })
    return data
  } catch (err) {
    if (axios.isAxiosError(err) && err.response?.status === 409) {
      const conflict = err.response.data?.detail
      if (typeof conflict?.raw_content === 'string' && typeof conflict.revision === 'string') {
        throw new VaultConflictError(conflict.raw_content, conflict.revision)
      }
    }
    throw buildApiError(err, 'Could not save Career Vault.')
  }
}

export async function createVaultRecord(payload: VaultRecordCreateRequest): Promise<VaultRecord> {
  try {
    const { data } = await api.post<VaultRecord>('/vault/records', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not add Career Vault record.')
  }
}

export async function updateVaultRecord(
  recordId: string,
  payload: VaultRecordUpdateRequest,
): Promise<VaultRecord> {
  try {
    const { data } = await api.patch<VaultRecord>(`/vault/records/${encodeURIComponent(recordId)}`, payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not update Career Vault record.')
  }
}

export async function deleteVaultRecord(recordId: string): Promise<void> {
  try {
    await api.delete(`/vault/records/${encodeURIComponent(recordId)}`)
  } catch (err) {
    throw buildApiError(err, 'Could not delete Career Vault record.')
  }
}

export async function syncVaultPlatform(
  platform: PlatformKey,
  payload: PlatformSyncRequest,
): Promise<PlatformSyncResponse> {
  try {
    const { data } = await api.post<PlatformSyncResponse>(`/vault/platforms/${platform}/sync`, payload)
    return data
  } catch (err) {
    throw buildApiError(err, `Could not sync ${platform} profile right now.`)
  }
}

export async function disconnectVaultPlatform(
  platform: PlatformKey,
  handle?: string,
): Promise<CareerVaultResponse> {
  try {
    const trimmed = handle?.trim()
    const { data } = await api.delete<CareerVaultResponse>(`/vault/platforms/${platform}`, {
      params: trimmed ? { handle: trimmed } : undefined,
    })
    return data
  } catch (err) {
    throw buildApiError(err, `Could not disconnect ${platform} right now.`)
  }
}

export async function upgradeResumeWithVault(payload: VaultUpgradeRequest): Promise<VaultUpgradeResponse> {
  try {
    const { data } = await api.post<VaultUpgradeResponse>('/vault/upgrade-resume', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not analyze resume with Career Vault.')
  }
}

export async function rewriteBulletInline(
  payload: InlineBulletRewriteRequest,
): Promise<InlineBulletRewriteResponse> {
  try {
    const { data } = await api.post<InlineBulletRewriteResponse>('/vault/rewrite-bullet', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not rewrite this bullet right now.')
  }
}

export async function draftSummaryInline(
  payload: InlineSummaryDraftRequest,
): Promise<InlineSummaryDraftResponse> {
  try {
    const { data } = await api.post<InlineSummaryDraftResponse>('/vault/draft-summary', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not draft a summary right now.')
  }
}

export async function trimLongBullets(
  payload: TrimBulletsRequest,
): Promise<TrimBulletsResponse> {
  try {
    const { data } = await api.post<TrimBulletsResponse>('/vault/trim-bullets', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not trim long bullets right now.')
  }
}

export async function polishCareerVault(rawContent?: string): Promise<VaultPolishResponse> {
  try {
    const { data } = await api.post<VaultPolishResponse>('/vault/polish', {
      raw_content: rawContent ?? '',
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not polish Career Vault notes.')
  }
}

async function uploadVaultDocument<T>(path: string, file: File): Promise<T> {
  try {
    const formData = new FormData()
    formData.append('file', file)
    const { data } = await api.post<T>(path, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not import document.')
  }
}

export function importVaultDocument(file: File) {
  return uploadVaultDocument<VaultImportResponse>('/vault/import-document', file)
}

export function appendVaultDocument(file: File) {
  return uploadVaultDocument<Pick<CareerVaultResponse, 'raw_content' | 'updated_at'> & { already_imported: boolean }>(
    '/vault/import-document/append', file,
  )
}

export async function parseJobUrl(url: string): Promise<ParsedJobDetails> {
  try {
    const { data } = await api.post<ParsedJobDetails>('/jobs/parse-url', { url })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not fetch or parse the job URL.')
  }
}

export async function generateResumeFromVault(
  payload: VaultGenerateResumeRequest,
): Promise<VaultGenerateResumeResponse> {
  try {
    const { data } = await api.post<VaultGenerateResumeResponse>('/vault/generate-resume', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not generate resume from Career Vault.')
  }
}

export async function appendToCareerVault(items: VaultAppendItem[]): Promise<VaultAppendResponse> {
  try {
    const { data } = await api.post<VaultAppendResponse>('/vault/append', { items })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not save highlights to Career Vault.')
  }
}

export async function suggestSkillsInline(
  payload: SuggestSkillsRequest,
): Promise<SuggestSkillsResponse> {
  try {
    const { data } = await api.post<SuggestSkillsResponse>('/vault/suggest-skills', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not organize skills right now.')
  }
}

export async function scanVaultWeakMetrics(
  rawContent?: string,
  maxItems = 8,
): Promise<VaultMetricScanResponse> {
  try {
    const { data } = await api.post<VaultMetricScanResponse>('/vault/metric-scan', {
      ...(rawContent !== undefined ? { raw_content: rawContent } : {}),
      max_items: maxItems,
    })
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not scan Career Vault for missing metrics.')
  }
}

export async function enrichVaultMetricBullet(
  payload: VaultMetricEnrichRequest,
): Promise<VaultMetricEnrichResponse> {
  try {
    const { data } = await api.post<VaultMetricEnrichResponse>('/vault/metric-enrich', payload)
    return data
  } catch (err) {
    throw buildApiError(err, 'Could not enrich this accomplishment right now.')
  }
}

export type { SkillGroupSuggestion }



async function renderResumePdf(
  resourcePath: string,
  endpoint: 'preview' | 'pdf',
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  presentation: ResumePresentation | null | undefined,
  truthfulnessConfirmed: boolean,
  signal?: AbortSignal,
  etag?: string | null,
): Promise<ResumePdfResult> {
  try {
    const body: Record<string, unknown> = { document, decisions }
    if (presentation) body.presentation = presentation
    if (truthfulnessConfirmed) body.truthfulness_confirmed = true
    const path = resourcePath.startsWith('/') ? resourcePath : `/reports/${resourcePath}/resume`
    const headers: Record<string, string> = {}
    if (etag) {
      headers['If-None-Match'] = etag.startsWith('W/') || etag.startsWith('"') ? etag : `W/"${etag}"`
    }
    const response = await api.post<Blob>(`${path}/${endpoint}`, body, {
      responseType: 'blob',
      headers,
      signal,
      validateStatus: (status) => (status >= 200 && status < 300) || status === 304,
    })
    const responseEtag = response.headers['etag'] ?? null
    if (response.status === 304) {
      const pageCountHeader = Number(response.headers['x-resume-page-count'])
      const pageCount = (pageCountHeader === 1 || pageCountHeader === 2) ? pageCountHeader : 1
      return {
        blob: null,
        notModified: true,
        pageCount,
        warning: response.headers['x-resume-warning'] === 'two_pages' ? 'two_pages' : null,
        etag: responseEtag || etag,
      }
    }
    const pageCount = Number(response.headers['x-resume-page-count'])
    if (pageCount !== 1 && pageCount !== 2) throw new Error('The PDF response was invalid.')
    return {
      blob: response.data,
      notModified: false,
      pageCount,
      warning: response.headers['x-resume-warning'] === 'two_pages' ? 'two_pages' : null,
      filename: filenameFromDisposition(response.headers['content-disposition']),
      etag: responseEtag,
    }
  } catch (err) {
    if (axios.isCancel(err)) throw err
    throw new Error(await extractRenderError(err))
  }
}

async function extractRenderError(err: unknown): Promise<string> {
  if (axios.isAxiosError(err) && err.response?.data instanceof Blob) {
    try {
      const payload = JSON.parse(await err.response.data.text())
      const message = payload?.detail?.message
      if (typeof message === 'string') return message
    } catch {
      // Fall through to the generic safe message.
    }
  }
  return extractError(err, 'Could not generate the PDF.')
}

function filenameFromDisposition(value: string | undefined): string | null {
  if (!value) return null
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(value)?.[1]
  if (encoded) {
    try {
      return decodeURIComponent(encoded)
    } catch {
      return null
    }
  }
  return /filename="([^"]+)"/i.exec(value)?.[1] ?? null
}
