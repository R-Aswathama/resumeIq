import { recordReportReviewEvent } from '../api/client'
import { editorHandoffStorage } from '../analysisJdStorage'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { motion } from 'framer-motion'
import axios from 'axios'
import { AlertCircle, Archive, ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, Copy, FileText, HelpCircle, History, LoaderCircle, Lock, Pencil, Plus, RefreshCw, RotateCcw, RotateCw, Scissors, Sparkles, Target, Trash2, Upload, X } from 'lucide-react'
import { Link, useLocation, useMatch, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import {
  appendToCareerVault,
  createGuestResume,
  createManualResume,
  downloadGuestResumePdf,
  downloadResumePdf,
  downloadManualResumePdf,
  draftSummaryInline,
  generateCoverLetter,
  getCareerVault,
  getManualResume,
  getManualResumes,
  getManualResumeJobGuidance,
  getResumeDocument,
  linkSavedResumeToReport,
  previewGuestResumePdf,
  previewManualResumePdf,
  previewResumePdf,
  renameManualResume,
  reviewManualResume,
  rewriteBulletInline,
  saveCoverLetter,
  saveManualResume,
  saveResumeDocument,
  suggestSkillsInline,
  trimLongBullets,
  updateCareerVault,
  upgradeResumeWithVault,
  uploadResumeSource,
} from '../api/client'
import { clearFlow, startFlow } from '../api/tracing'
import JobTailoringModal from '../components/ResumeEditor/JobTailoringModal'
import ResumeReviewModal from '../components/ResumeEditor/ResumeReviewModal'
import CoverLetterModal from '../components/ResumeEditor/CoverLetterModal'
import CareerVaultModal from '../components/ResumeEditor/CareerVaultModal'
import CareerVaultDrawer, { type VaultInsertTarget } from '../components/ResumeEditor/CareerVaultDrawer'
import FlexibleSectionsEditor from '../components/ResumeEditor/FlexibleSectionsEditor'
import CustomSectionEditor from '../components/ResumeEditor/CustomSectionEditor'
import AiToolsMenu from '../components/ResumeEditor/AiToolsMenu'
import type { BulletAiRewriteParams } from '../components/ResumeEditor/BulletAiPopover'
import type { VaultSnippet } from '../components/ResumeEditor/vaultOutline'
import { applyVaultAdditionToResume } from '../components/ResumeEditor/vaultUpgradeApply'
import { clearAnalysisJdContext, getAnalysisJdContext, saveAnalysisJdContext } from '../analysisJdStorage'
import { resolveJdUrlFallback, type JdUrlFallbackInfo } from '../jobUrlFallback'
import ResumePreview from '../components/ResumeEditor/ResumePreview'
import {
  applyCanvasBulletSuggestion,
  buildCanvasAiHighlights,
  removeDuplicateBulletsFromResume,
  type CanvasBulletSuggestion,
} from '../components/ResumeEditor/canvasAiHighlights'
import type { CanvasEditTarget, InteractiveCanvasActions } from '../components/ResumeEditor/CanvasFloatingToolbar'
import { updateResumeStyle } from '../components/ResumeEditor/resumeStyleState'
import ResumeSectionEditor, { type HighlightTarget } from '../components/ResumeEditor/ResumeSectionEditor'
import { getResumeSectionGuidance } from '../components/ResumeEditor/resumeGuidance'
import type { BuiltInEditorTab, EditorTab } from '../components/ResumeEditor/types'
import { isSectionComplete, safeLocalFilename } from '../components/ResumeEditor/editorUtils'
import { getResumeFileError, RESUME_FILE_ACCEPT } from '../resumeUpload'
import {
  applyAdditionToResume,
  defaultSectionTitle,
  prepareResumeForPreview,
  prepareResumeForSubmission,
  synchronizeResumeSectionOrder,
} from '../components/ResumeEditor/resumeDraft'
import {
  calculatePendingMissingFields,
  findUnsyncedQuantifiedBullets,
  integrateMissingIntoVault,
  syncVaultIntoResumeDraft,
} from '../components/ResumeEditor/vaultSyncUtils'
import {
  createEmptyDraftHistory,
  formatHistorySectionLabel,
  jumpDraftHistory,
  pushDraftHistory,
  stepDraftRedo,
  stepDraftUndo,
  type DraftHistoryEntry,
  type DraftHistoryState,
} from '../components/ResumeEditor/draftHistory'
import {
  computeLiveJdProgress,
  computeLiveKeywordCoverage,
  findBulletLocationBySnippet,
} from '../components/ResumeEditor/liveKeywordTracker'
import {
  clearLocalDraftBackup,
  formatBackupAge,
  readLocalDraftBackup,
  saveLocalDraftBackup,
  type LocalDraftBackup,
} from '../components/ResumeEditor/draftRecovery'
import type {
  AnalysisResult,
  CoverLetter,
  DuplicateBulletProposal,
  GuestResumeDocument,
  InlineBulletRewriteResponse,
  InlineSummaryDraftResponse,
  InlineSummaryTone,
  ManualResumeSummary,
  ResumeEditorDocument,
  ResumePresentation,
  ResumeProposalDecision,
  ResumeReview,
  StructuredResume,
  SuggestSkillsResponse,
  TrimBulletsResponse,
  VaultAddition,
  VaultAppendItem,
  VaultUpgradeResponse,
} from '../types'

const BASE_TABS: Array<{ id: BuiltInEditorTab; label: string }> = [
  { id: 'contact', label: 'Contact' },
  { id: 'education', label: 'Education' },
  { id: 'experience', label: 'Experience' },
  { id: 'projects', label: 'Projects' },
  { id: 'skills', label: 'Skills' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'summary', label: 'Summary' },
]

const SECTION_GUIDANCE: Record<BuiltInEditorTab | 'sections', { description: string; example: string }> = {
  contact: {
    description: 'Add the details a recruiter can use to identify and contact you. A city or region is enough; do not include a full street address.',
    example: 'Use a professional email and include one or two relevant links, such as LinkedIn, GitHub, or a portfolio.',
  },
  education: {
    description: 'For students and recent graduates, education is often the strongest starting section. Add your current or most recent program first.',
    example: 'Include the institution, degree or credential, location, and expected or completed dates. Add GPA or coursework only when it strengthens the application.',
  },
  experience: {
    description: 'Include internships, part-time work, research, volunteering, and relevant campus roles. It is fine to skip this section if projects show your work better.',
    example: 'Write each bullet as action + work + result: "Automated weekly reports with Python, reducing preparation time by 4 hours."',
  },
  projects: {
    description: 'Use projects to prove what you can build, especially when professional experience is limited. Put the most relevant project first.',
    example: 'Explain the problem, what you built, the technologies used, and a real result. Add a live demo or repository link when available.',
  },
  skills: {
    description: 'Group concrete skills so they are easy to scan. Include only tools and technologies you can discuss or demonstrate.',
    example: 'Useful groups include Languages, Frameworks, Databases, Cloud, and Developer Tools. Avoid soft-skill lists such as "hard-working."',
  },
  achievements: {
    description: 'This optional section is for awards, certifications, competitions, publications, or other evidence that does not fit elsewhere.',
    example: 'Name the achievement, issuing organization, and year. Add an evidence link when one is publicly available.',
  },
  summary: {
    description: 'Write this last, after the evidence sections are complete. Keep it to two or three specific sentences, or skip it when it would only repeat the page. You can hide the heading and line to blend it seamlessly into the top of the resume.',
    example: 'State your current level, target area, and strongest relevant evidence. Use "Hide heading & line" if you prefer an untitled executive introduction.',
  },
  sections: {
    description: 'Control the structure of the finished PDF without deleting hidden content. Add custom sections for certifications, leadership, volunteering, research, publications, coursework, languages, or other relevant evidence.',
    example: 'Use familiar, specific section names. Keep the strongest evidence near the top and hide sections that do not help this version of the resume.',
  },
}

const CUSTOM_SECTION_GUIDANCE = {
  description: 'Add custom categories such as Certifications, Leadership, Volunteering, Publications, or Speaking Engagements with dates, descriptions, and bullet points.',
  example: 'Use the section heading field to customize how this category appears in the PDF, or hide the heading if desired.',
}

const DEFAULT_SPLIT_RATIO = 0.45
const MIN_SPLIT_RATIO = 0.32
const MAX_SPLIT_RATIO = 0.68
const SPLIT_RATIO_STORAGE_KEY = 'resumeEditor_splitRatio'

function clampSplitRatio(ratio: number): number {
  return Number(Math.min(MAX_SPLIT_RATIO, Math.max(MIN_SPLIT_RATIO, ratio)).toFixed(3))
}

function readStoredSplitRatio(): number {
  try {
    const raw = localStorage.getItem(SPLIT_RATIO_STORAGE_KEY)
    if (raw) {
      const parsed = Number(raw)
      if (Number.isFinite(parsed)) return clampSplitRatio(parsed)
    }
  } catch {}
  return DEFAULT_SPLIT_RATIO
}

export default function ResumeEditorPage() {
  const { id } = useParams<{ id: string }>()
  const standalone = useMatch('/resume/:id') !== null
  const guestMode = useMatch('/resume-editor/guest') !== null
  const navigate = useNavigate()
  const location = useLocation()
  const { user, status, loading: authLoading, signIn } = useAuth()
  const handoffStorage = useMemo(
    () => editorHandoffStorage(user?.id, standalone ? 'resume' : 'report', id),
    [user?.id, standalone, id],
  )
  const [editor, setEditor] = useState<ResumeEditorDocument | null>(null)
  const [draft, setDraft] = useState<StructuredResume | null>(null)
  const [decisions, setDecisions] = useState<ResumeProposalDecision[]>([])
  const [savedSignature, setSavedSignature] = useState('')
  const [previousPresentation, setPreviousPresentation] = useState<ResumePresentation | null>(null)
  const [highlightTarget, setHighlightTarget] = useState<HighlightTarget | null>(() => {
    try {
      const stored = handoffStorage.getItem('highlight')
      if (stored) return JSON.parse(stored)
    } catch {}
    return null
  })
  const [activeTab, setActiveTab] = useState<EditorTab>(() => {
    try {
      const stored = handoffStorage.getItem('highlight')
      if (stored) {
        const parsed = JSON.parse(stored)
        const validTabs: EditorTab[] = ['contact', 'summary', 'experience', 'education', 'projects', 'skills', 'achievements', 'sections']
        if (parsed.section && validTabs.includes(parsed.section as EditorTab)) {
          return parsed.section as EditorTab
        }
      }
    } catch {}
    return 'contact'
  })
  const [mobileView, setMobileView] = useState<'edit' | 'preview'>('edit')
  const [focusTarget, setFocusTarget] = useState<'edit' | 'preview' | null>(null)
  const editPanelRef = useRef<HTMLDivElement>(null)
  const tabNavRef = useRef<HTMLElement>(null)
  const previewPaneRef = useRef<HTMLDivElement>(null)
  const splitContainerRef = useRef<HTMLDivElement>(null)
  const splitDragRef = useRef<{ pointerId: number } | null>(null)
  const sectionTipId = useId()
  const [sectionTipOpen, setSectionTipOpen] = useState(false)
  const [splitRatio, setSplitRatio] = useState<number>(readStoredSplitRatio)
  const [resizingSplit, setResizingSplit] = useState(false)

  useEffect(() => {
    setSectionTipOpen(false)
  }, [activeTab])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [saveModalOpen, setSaveModalOpen] = useState(false)
  const [saveAsCopy, setSaveAsCopy] = useState(false)
  const [resumeDisplayName, setResumeDisplayName] = useState('')
  const [saveModalNameDraft, setSaveModalNameDraft] = useState('')
  const [saveModalError, setSaveModalError] = useState<string | null>(null)
  const [inlineRenaming, setInlineRenaming] = useState(false)
  const [inlineNameDraft, setInlineNameDraft] = useState('')
  const [downloaded, setDownloaded] = useState<'current' | 'earlier' | null>(null)
  const [downloading, setDownloading] = useState(false)
  const [downloadingDocx, setDownloadingDocx] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'updating' | 'current' | 'error'>('idle')
  const [previewError, setPreviewError] = useState<string | null>(null)
  const [pageCount, setPageCount] = useState<1 | 2 | null>(null)
  const [previewWarning, setPreviewWarning] = useState<string | null>(null)
  const [previewNonce, setPreviewNonce] = useState(0)
  const [sourceFile, setSourceFile] = useState<File | null>(null)
  const [sourceLoading, setSourceLoading] = useState(false)
  const [sourceError, setSourceError] = useState<string | null>(null)
  const [savedResumes, setSavedResumes] = useState<ManualResumeSummary[]>([])
  const [selectedSavedId, setSelectedSavedId] = useState<string>('')
  const [sourceChoiceMode, setSourceChoiceMode] = useState<'saved' | 'upload'>('saved')
  const [tailoringOpen, setTailoringOpen] = useState(false)
  const [guidance, setGuidance] = useState<AnalysisResult | null>(null)
  const [guidanceLoading, setGuidanceLoading] = useState(false)
  const [guidanceError, setGuidanceError] = useState<string | null>(null)
  const [guidanceUrlFallback, setGuidanceUrlFallback] = useState<JdUrlFallbackInfo | null>(null)
  const [guidanceSignature, setGuidanceSignature] = useState('')
  const [activeJdSource, setActiveJdSource] = useState<{
    jdText?: string
    jdUrl?: string
    targetRole?: string | null
    targetCompany?: string | null
  } | null>(null)
  const [reportJdCleared, setReportJdCleared] = useState(false)
  const [keywordBarDismissed, setKeywordBarDismissed] = useState(false)
  const [pendingRecoveryBackup, setPendingRecoveryBackup] = useState<LocalDraftBackup | null>(null)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [review, setReview] = useState<ResumeReview | null>(null)
  const [reviewLoading, setReviewLoading] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [dismissedAiKeys, setDismissedAiKeys] = useState<Set<string>>(() => new Set())
  const [draftHistory, setDraftHistory] = useState<DraftHistoryState>(() => createEmptyDraftHistory())
  const [historyMenuOpen, setHistoryMenuOpen] = useState(false)
  const historyMenuRef = useRef<HTMLDivElement | null>(null)
  const [historyNotice, setHistoryNotice] = useState<{
    action: 'undone' | 'redone'
    label: string
    sectionLabel: string | null
    steps: number
  } | null>(null)
  const historyNoticeTimerRef = useRef<number | null>(null)
  const [vaultRawContent, setVaultRawContent] = useState<string | null>(null)
  const [pendingVaultSyncBullets, setPendingVaultSyncBullets] = useState<VaultAppendItem[]>([])
  const [syncingNewBullets, setSyncingNewBullets] = useState(false)
  const [coverLetterOpen, setCoverLetterOpen] = useState(false)
  const [coverLetter, setCoverLetter] = useState<CoverLetter | null>(null)
  const [coverLetterLoading, setCoverLetterLoading] = useState(false)
  const [coverLetterError, setCoverLetterError] = useState<string | null>(null)
  const [coverLetterUrlFallback, setCoverLetterUrlFallback] = useState<JdUrlFallbackInfo | null>(null)
  const [careerVaultOpen, setCareerVaultOpen] = useState(false)
  const [vaultDrawerOpen, setVaultDrawerOpen] = useState(false)
  const [vaultUpgrade, setVaultUpgrade] = useState<VaultUpgradeResponse | null>(null)
  const [vaultUpgradeLoading, setVaultUpgradeLoading] = useState(false)
  const [vaultUpgradeError, setVaultUpgradeError] = useState<string | null>(null)
  const [trimResult, setTrimResult] = useState<TrimBulletsResponse | null>(null)
  const [trimLoading, setTrimLoading] = useState(false)
  const [trimNotice, setTrimNotice] = useState<string | null>(null)
  const [vaultBannerNotice, setVaultBannerNotice] = useState<string | null>(null)
  const [savedScoreSyncNotice, setSavedScoreSyncNotice] = useState<{
    reportId: string
    analyzedAtsScore: number
    newlyMatchedKeywords: string[]
    acceptedCount: number
  } | null>(null)
  const [guidanceBaseline, setGuidanceBaseline] = useState<{
    signature: string
    matchedKeywords: ReadonlySet<string>
  } | null>(null)
  const [vaultGenInfo, setVaultGenInfo] = useState<{
    missing_fields: string[]
    matched_competencies: string[]
    vault_bullets_used: number
  } | null>(() => {
    if (location.state && (location.state as any).vaultGenerated) {
      const s = location.state as any
      return {
        missing_fields: s.missing_fields || [],
        matched_competencies: s.matched_competencies || [],
        vault_bullets_used: s.vault_bullets_used || 0,
      }
    }
    return null
  })
  const [vaultSyncing, setVaultSyncing] = useState(false)
  const [vaultSyncSuccess, setVaultSyncSuccess] = useState(false)
  const [vaultSyncError, setVaultSyncError] = useState<string | null>(null)
  const [vaultRefreshing, setVaultRefreshing] = useState(false)

  useEffect(() => {
    if (!id) return
    try {
      const stored = sessionStorage.getItem(`resumeEditor_vaultGeneration_${id}`)
      if (stored) {
        setVaultGenInfo(JSON.parse(stored))
      }
    } catch {}
  }, [id])

  async function handleSyncToVault() {
    if (!draft || vaultSyncing) return
    setVaultSyncing(true)
    try {
      const vault = await getCareerVault()
      const currentContent = vault.raw_content || ''

      const { updatedContent, addedCount } = integrateMissingIntoVault(currentContent, draft)
      if (addedCount > 0) {
        await updateCareerVault(updatedContent)
      }
      setVaultSyncSuccess(true)
      setTimeout(() => {
        setVaultSyncSuccess(false)
      }, 5000)

      if (vaultGenInfo) {
        const remainingMissing = calculatePendingMissingFields(
          updatedContent,
          draft,
          vaultGenInfo.missing_fields
        )
        const updatedGenInfo = { ...vaultGenInfo, missing_fields: remainingMissing }
        setVaultGenInfo(updatedGenInfo)
        if (id) {
          try {
            sessionStorage.setItem(`resumeEditor_vaultGeneration_${id}`, JSON.stringify(updatedGenInfo))
          } catch {}
        }
      }
    } catch (caught) {
      setVaultSyncError(caught instanceof Error ? caught.message : 'Could not save updates to Career Vault.')
      setTimeout(() => {
        setVaultSyncError(null)
      }, 5000)
    } finally {
      setVaultSyncing(false)
    }
  }

  async function handleRefreshVaultPendingInfo() {
    if (!draft || vaultRefreshing) return
    setVaultRefreshing(true)
    try {
      const vault = await getCareerVault()
      const rawVault = vault.raw_content || ''
      const { updatedDraft, syncedFields } = syncVaultIntoResumeDraft(rawVault, draft)

      if (syncedFields.length > 0) {
        setDraft(updatedDraft)
      }

      const activeDraft = syncedFields.length > 0 ? updatedDraft : draft

      if (vaultGenInfo) {
        const remainingMissing = calculatePendingMissingFields(
          rawVault,
          activeDraft,
          vaultGenInfo.missing_fields
        )
        const updatedGenInfo = { ...vaultGenInfo, missing_fields: remainingMissing }
        setVaultGenInfo(updatedGenInfo)
        if (id) {
          try {
            sessionStorage.setItem(`resumeEditor_vaultGeneration_${id}`, JSON.stringify(updatedGenInfo))
          } catch {}
        }

        if (syncedFields.length > 0) {
          setVaultBannerNotice(`Synced ${syncedFields.join(', ')} from Career Vault.`)
        } else if (remainingMissing.length < vaultGenInfo.missing_fields.length) {
          setVaultBannerNotice('Career Vault re-checked. Updated missing fields!')
        } else {
          setVaultBannerNotice('Career Vault re-checked. No new details found.')
        }
      } else if (syncedFields.length > 0) {
        setVaultBannerNotice(`Synced ${syncedFields.join(', ')} from Career Vault.`)
      } else {
        setVaultBannerNotice('Career Vault re-checked.')
      }
    } catch (caught) {
      setVaultSyncError(caught instanceof Error ? caught.message : 'Could not refresh from Career Vault.')
      setTimeout(() => {
        setVaultSyncError(null)
      }, 5000)
    } finally {
      setVaultRefreshing(false)
    }
  }

  function handleDismissVaultBanner() {
    if (id) {
      try {
        sessionStorage.removeItem(`resumeEditor_vaultGeneration_${id}`)
      } catch {}
    }
    setVaultGenInfo(null)
  }

  const editRevision = useRef(0)
  const saveRequest = useRef<symbol | null>(null)
  const downloadRequest = useRef<symbol | null>(null)
  const renderedSignatureRef = useRef<string>('')
  const renderedNonceRef = useRef<number>(-1)
  const lastEtagRef = useRef<string | null>(null)
  const [handoffError, setHandoffError] = useState<string | null>(null)
  const [handoffAttempt, setHandoffAttempt] = useState(0)
  const guestPromotion = useRef<{
    ownerId: string
    snapshot: string
    created: ResumeEditorDocument | null
    request: Promise<ResumeEditorDocument> | null
  } | null>(null)

  useEffect(() => {
    setPreviousPresentation(null)
    setDismissedAiKeys(new Set())
    setDraftHistory(createEmptyDraftHistory())
    setPendingVaultSyncBullets([])
    setPendingRecoveryBackup(null)
    setReportJdCleared(false)
    setKeywordBarDismissed(false)
    const navState = location.state as {
      preservedJdSource?: {
        jdText?: string
        jdUrl?: string
        targetRole?: string | null
        targetCompany?: string | null
      } | null
      tailoredCopyNotice?: string | null
    } | null
    setActiveJdSource(navState?.preservedJdSource ?? null)
    if (navState?.tailoredCopyNotice) {
      setVaultBannerNotice(navState.tailoredCopyNotice)
    }
    let active = true
    const deactivate = () => {
      active = false
      saveRequest.current = null
      downloadRequest.current = null
    }
    if (guestMode) {
      setLoading(false)
      return deactivate
    }
    if (authLoading || !id || !user || !status?.resume_editor_available) {
      if (!authLoading) {
        setLoading(false)
        if (!user) {
          setEditor(null)
          setDraft(null)
        }
      }
      return deactivate
    }
    editRevision.current += 1
    setLoading(true)
    setLoadError(null)
    setError(null)
    setSaveStatus('idle')
    setDownloading(false)
    setDownloaded(null)
    lastEtagRef.current = null
    const loadDocument = standalone ? getManualResume : getResumeDocument
    loadDocument(id)
      .then((loaded) => {
        if (!active) return
        setEditor(loaded)
        if (loaded.display_name) {
          setResumeDisplayName(loaded.display_name)
        }
        setCoverLetter(loaded.cover_letter ? { body: loaded.cover_letter } : null)
        if (loaded.document) {
          const synchronized = synchronizeResumeSectionOrder(loaded.document)
          let initialDoc = synchronized
          setDraft(synchronized)
          setDecisions(loaded.decisions)
          setSavedSignature(signature(synchronized, loaded.decisions, loaded.presentation))
          try {
            const pending = readPendingEditorDraft(location.pathname)
            if (pending) {
              initialDoc = pending.document
              setDraft(pending.document)
              setDecisions(pending.decisions)
            }
          } catch (caught) {
            if (!(caught instanceof SyntaxError || caught instanceof TypeError || caught instanceof DOMException)) throw caught
            setError('The draft from sign-in could not be restored. Your saved resume is unchanged.')
            if (!(caught instanceof DOMException)) clearPendingEditorHandoff()
          }
          try {
            const appliedRaw = handoffStorage.getItem('appliedDraft')
            if (appliedRaw) {
              const applied = JSON.parse(appliedRaw)
              if (applied.document && (!applied.reportId || applied.reportId === id)) {
                initialDoc = synchronizeResumeSectionOrder(applied.document)
                setDraft(initialDoc)
              }
            }
          } catch {}

          const scopeId = loaded.resume_id || loaded.report_id || id
          if (scopeId) {
            const backup = readLocalDraftBackup(scopeId)
            if (
              backup
              && documentSignature(synchronizeResumeSectionOrder(backup.document)) !== documentSignature(initialDoc)
            ) {
              setPendingRecoveryBackup(backup)
            } else {
              if (backup) clearLocalDraftBackup(scopeId)
              setPendingRecoveryBackup(null)
            }
          }
        }
      })
      .catch((caught: Error) => { if (active) setLoadError(caught.message) })
      .finally(() => { if (active) setLoading(false) })
    return deactivate
  }, [authLoading, guestMode, id, location.pathname, standalone, status?.resume_editor_available, user?.id])

  useEffect(() => {
    if (editor?.status !== 'source_required' || !user || standalone || guestMode) return
    let active = true
    getManualResumes()
      .then((data) => {
        if (!active) return
        setSavedResumes(data)
        if (data.length > 0) {
          setSelectedSavedId(data[0].id)
          setSourceChoiceMode('saved')
        } else {
          setSourceChoiceMode('upload')
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [editor?.status, guestMode, standalone, user])

  function requireAuthForAction(
    action: 'save' | 'analyze' | 'review' | 'cover-letter' | 'career-vault' | 'upgrade-vault',
    callback: () => void,
  ) {
    if (user && !guestMode) {
      callback()
      return
    }
    if (!draft) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    try {
      sessionStorage.removeItem('resumeEditor_pendingAction')
      sessionStorage.setItem('resumeEditor_pendingDraft', JSON.stringify(draft))
      sessionStorage.setItem('resumeEditor_pendingDecisions', JSON.stringify(decisions))
      sessionStorage.setItem('resumeEditor_pendingPath', location.pathname)
      sessionStorage.setItem('resumeEditor_pendingAction', action)
    } catch (caught) {
      if (!(caught instanceof DOMException)) throw caught
      setError('Your draft could not be kept for sign-in. Allow tab storage or download the PDF before leaving this page.')
      return
    }
    const nextPath = location.pathname + location.search
    if (user) {
      setHandoffError(null)
      setHandoffAttempt((value) => value + 1)
      return
    }
    signIn(nextPath)
  }

  useEffect(() => {
    if (!user || guestMode || loading || !editor?.document || !draft || !pendingHandoffMatches(location.pathname)) return
    const action = sessionStorage.getItem('resumeEditor_pendingAction')
    if (!action) return
    clearPendingEditorHandoff()
    if (action === 'save') {
      void save()
    } else if (action === 'cover-letter') {
      setCoverLetterOpen(true)
    } else if (action === 'analyze') {
      setTailoringOpen(true)
    } else if (action === 'review') {
      setReviewOpen(true)
      if (!review && !vaultUpgrade) void reviewResume()
    } else if (action === 'career-vault') {
      setCareerVaultOpen(true)
    } else if (action === 'upgrade-vault') {
      setReviewOpen(true)
      void reviewResume()
    } else {
      setError('The requested editor action could not be restored. Your draft is available to review.')
    }
  }, [draft, editor, guestMode, loading, location.pathname, user?.id])

  useEffect(() => {
    if (loading || !editor?.document) return
    const params = new URLSearchParams(location.search)
    if (params.get('tool') === 'cover-letter') {
      setCoverLetterOpen(true)
    } else if (params.get('tool') === 'career-vault') {
      setCareerVaultOpen(true)
    } else if (params.get('tool') === 'upgrade-vault') {
      setReviewOpen(true)
      void reviewResume()
    }
  }, [editor?.document, loading, location.search])

  // A guest who chose a locked action was redirected to sign in and returns to this same guest route.
  // Turn the pending local draft into a real account resume, then continue on its own editor page.
  useEffect(() => {
    if (!guestMode || !user || !hasPendingEditorHandoff(location.pathname)) return
    const pendingDraft = sessionStorage.getItem('resumeEditor_pendingDraft')
    if (!pendingDraft) return
    let cancelled = false
    if (!guestPromotion.current || guestPromotion.current.ownerId !== user.id || guestPromotion.current.snapshot !== pendingDraft) {
      guestPromotion.current = { ownerId: user.id, snapshot: pendingDraft, created: null, request: null }
    }
    const promotion = guestPromotion.current
    if (!promotion.request) {
      promotion.request = (async () => {
        const pending = readPendingEditorDraft(location.pathname)
        if (!pending) throw new Error('The draft from sign-in is unavailable. Keep this tab open and try again.')
        const prepared = prepareResumeForSubmission(pending.document)
        if (!prepared.document) throw new Error(prepared.issue.message)
        setDraft(pending.document)
        setDecisions(pending.decisions)
        const created = promotion.created ?? await createManualResume(prepared.document.contact.full_name)
        if (!created.resume_id) throw new Error('Could not continue with this resume.')
        promotion.created = created
        const saved = await saveManualResume(created.resume_id, prepared.document, pending.decisions, created.version, created.presentation)
        if (!saved.document) throw new Error('The saved draft could not be confirmed. Keep this tab open and try again.')
        return saved
      })()
    }
    promotion.request
      .then((saved) => {
        if (cancelled) return
        const resumeId = saved.resume_id ?? promotion.created?.resume_id
        if (!resumeId) throw new Error('Could not open the saved resume.')
        const action = sessionStorage.getItem('resumeEditor_pendingAction')
        clearPendingEditorHandoff()
        if (action && action !== 'save') {
          sessionStorage.setItem('resumeEditor_pendingPath', `/resume/${resumeId}`)
          sessionStorage.setItem('resumeEditor_pendingAction', action)
        }
        navigate(`/resume/${resumeId}`, { replace: true })
      })
      .catch((caught: unknown) => {
        if (cancelled) return
        promotion.request = null
        setHandoffError(caught instanceof Error ? caught.message : 'Could not save this draft to your account.')
      })
    return () => { cancelled = true }
  }, [guestMode, handoffAttempt, location.pathname, navigate, user?.id])

  // A signed-in user who lands directly on the guest route (no draft in progress) belongs on the account creation flow.
  useEffect(() => {
    if (guestMode && user && !editor && !hasPendingEditorHandoff(location.pathname)) {
      navigate('/resume-editor/new', { replace: true })
    }
  }, [editor, guestMode, location.pathname, navigate, user])

  // Load the one-time guidance handoff from the current browser tab.
  useEffect(() => {
    if (!draft) return
    try {
      const stored = handoffStorage.getItem('guidance')
      if (stored) {
        const preloadedGuidance = JSON.parse(stored) as AnalysisResult
        setGuidance(preloadedGuidance)
        setKeywordBarDismissed(false)
        setGuidanceSignature(documentSignature(draft))
        // Don't auto-open modal - suggestions will be shown inline in sections
        handoffStorage.removeItem('guidance')
      }
    } catch (e) {
      // Silently fail if browser storage is corrupted or not available.
      console.warn('Could not load pre-loaded guidance:', e)
    }
  }, [draft])

  // Resolve snippet-based ReportView deep links to the exact tab, entry, and bullet once draft loads.
  useEffect(() => {
    if (!draft || !highlightTarget) return
    try {
      handoffStorage.removeItem('highlight')
    } catch {}
    if (highlightTarget.snippet && !highlightTarget.bulletId) {
      const resolved = findBulletLocationBySnippet(draft, highlightTarget.snippet)
      if (resolved) {
        setActiveTab(resolved.section as EditorTab)
        setMobileView('edit')
        setHighlightTarget({
          section: resolved.section,
          entryId: resolved.entryId,
          bulletId: resolved.bulletId,
          tone: highlightTarget.tone ?? 'edit',
          nonce: Date.now(),
        })
      }
    }
  }, [draft, highlightTarget?.snippet, highlightTarget?.bulletId])

  useEffect(() => {
    if (!draft || !editor || editor.status !== 'ready') return
    if (!guestMode && !id) return
    const previewDocument = prepareResumeForPreview(draft)
    if (!previewDocument) {
      setPreviewStatus('idle')
      setPreviewError(null)
      return
    }
    const currentDraftSignature = signature(draft, decisions, editor.presentation)
    const isRetry = previewNonce !== renderedNonceRef.current && previewNonce > 0
    if (!isRetry && currentDraftSignature === renderedSignatureRef.current && previewUrl && previewStatus === 'current') {
      return
    }
    const controller = new AbortController()
    setPreviewStatus('updating')
    setPreviewError(null)
    const delay = isRetry ? 0 : 750
    const timeout = window.setTimeout(() => {
      const etag = lastEtagRef.current
      const request = guestMode
        ? previewGuestResumePdf(previewDocument, editor.presentation, controller.signal, ...(etag ? [etag] : []))
        : (standalone ? previewManualResumePdf : previewResumePdf)(
            id as string,
            previewDocument,
            decisions,
            editor.presentation,
            controller.signal,
            ...(etag ? [etag] : []),
          )
      request
        .then((result) => {
          if (controller.signal.aborted) return
          renderedSignatureRef.current = currentDraftSignature
          renderedNonceRef.current = previewNonce
          if (result.etag) {
            lastEtagRef.current = result.etag
          }
          if (!result.notModified && result.blob) {
            const nextUrl = URL.createObjectURL(result.blob)
            setPreviewUrl(nextUrl)
          }
          setPageCount(result.pageCount)
          setPreviewWarning(result.warning ?? null)
          setPreviewStatus('current')
        })
        .catch((caught: unknown) => {
          if (controller.signal.aborted || axios.isCancel(caught)) return
          const message = axios.isAxiosError(caught)
            ? caught.response?.data?.detail?.message ||
              (typeof caught.response?.data?.detail === 'string' ? caught.response.data.detail : null) ||
              caught.response?.data?.message ||
              caught.message
            : caught instanceof Error
              ? caught.message
              : 'Could not update the preview.'
          setPreviewError(message)
          setPreviewStatus('error')
        })
    }, delay)
    return () => {
      window.clearTimeout(timeout)
      controller.abort()
    }
  }, [decisions, draft, editor, guestMode, id, previewNonce, standalone])

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  const currentSignature = draft ? signature(draft, decisions, editor?.presentation) : ''
  const dirty = guestMode ? Boolean(draft) : Boolean(draft && currentSignature !== savedSignature)
  const flexibleControlsEnabled = true
  const templateGalleryEnabled = Boolean(
    status?.resume_template_gallery_available
    && editor?.presentation,
  )
  const stylePanelEnabled = Boolean(
    status?.resume_style_panel_available
    && templateGalleryEnabled
    && editor?.presentation,
  )
  const builtInTabs = BASE_TABS.map((tab) => {
    if (!flexibleControlsEnabled || tab.id === 'contact') return tab
    const layoutItem = draft?.section_layout?.find((item) => item.section_id === tab.id)
    const customTitle = (layoutItem?.title ?? '').trim()
    return {
      id: tab.id,
      label: customTitle || tab.label,
    }
  })
  const customTabs = flexibleControlsEnabled && draft?.custom_sections
    ? draft.custom_sections.map((section) => {
        const layoutItem = draft.section_layout?.find((item) => item.section_id === section.id)
        const label = (layoutItem?.title ?? '').trim() || defaultSectionTitle('custom')
        return {
          id: section.id,
          label,
        }
      })
    : []
  const tabs = flexibleControlsEnabled
    ? [...builtInTabs, ...customTabs, { id: 'sections' as const, label: 'Sections' }]
    : BASE_TABS
  const isCustomSection = Boolean(draft?.custom_sections?.some((section) => section.id === activeTab))
  const activeGuidance = (activeTab in SECTION_GUIDANCE)
    ? SECTION_GUIDANCE[activeTab as BuiltInEditorTab | 'sections']
    : CUSTOM_SECTION_GUIDANCE
  const canvasAiHighlights = draft
    ? buildCanvasAiHighlights(draft, guidance, review, dismissedAiKeys, vaultUpgrade, trimResult)
    : null
  const pendingBulletFixes = canvasAiHighlights
    ? Array.from(canvasAiHighlights.byBulletId.values())
    : []
  const storedReportJd = !reportJdCleared ? getAnalysisJdContext(user?.id, standalone ? 'resume' : 'report', guestMode ? null : id) : null
  const currentJob = activeJdSource ?? storedReportJd
  const activeTargetRole =
    guidance?.target_role?.trim()
    || currentJob?.targetRole?.trim()
    || null
  const activeTargetCompany =
    guidance?.target_company?.trim()
    || currentJob?.targetCompany?.trim()
    || null
  const activeJobDescription = currentJob?.jdText?.trim() || null
  const activeJobUrl = currentJob?.jdUrl?.trim() || null
  const activeTargetLabel = [activeTargetRole, activeTargetCompany].filter(Boolean).join(' · ') || null
  const hasActiveTargetJob = Boolean(activeTargetLabel || activeJobDescription || activeJobUrl)
  const liveKeywords = useMemo(
    () => computeLiveKeywordCoverage(draft, guidance),
    [draft, guidance],
  )
  const guidanceBaselineKey = useMemo(() => {
    if (!guidance) return null
    return `${guidance.ats_score ?? ''}|${guidance.target_role ?? ''}|${(guidance.missing_skills ?? []).join(',')}`
  }, [guidance])

  useEffect(() => {
    if (!draft || !guidance || !guidanceBaselineKey) {
      setGuidanceBaseline(null)
      return
    }
    setGuidanceBaseline((current) => {
      if (current && current.signature === guidanceBaselineKey) return current
      const cov = computeLiveKeywordCoverage(draft, guidance)
      const matched = new Set(
        (cov?.items ?? []).filter((item) => item.matched).map((item) => item.keyword.toLowerCase()),
      )
      return {
        signature: guidanceBaselineKey,
        matchedKeywords: matched,
      }
    })
  }, [draft, guidance, guidanceBaselineKey])

  const acceptedDecisionsCount = decisions.filter(
    (d) => d.state === 'applied' || d.state === 'edited',
  ).length

  const liveJdProgress = useMemo(
    () =>
      computeLiveJdProgress(draft, guidance, {
        initialMatchedKeywords:
          guidanceBaseline && guidanceBaseline.signature === guidanceBaselineKey
            ? guidanceBaseline.matchedKeywords
            : null,
        jdText: activeJobDescription,
        acceptedDecisionsCount,
      }),
    [draft, guidance, guidanceBaseline, guidanceBaselineKey, activeJobDescription, acceptedDecisionsCount],
  )
  const recoveryScopeId = !guestMode
    ? (editor?.resume_id || editor?.report_id || id || null)
    : null
  const sectionSuggestionCounts = draft && (guidance || review || vaultUpgrade || trimResult)
    ? Object.fromEntries(
        BASE_TABS.map((tab) => [
          tab.id,
          canvasAiHighlights?.bySectionId.get(tab.id)?.totalCount
            ?? getResumeSectionGuidance(guidance, draft, tab.id, review).count,
        ]),
      ) as Record<BuiltInEditorTab, number>
    : {} as Partial<Record<BuiltInEditorTab, number>>
  const guidanceSections = draft && guidance
    ? builtInTabs.flatMap((tab) => {
        const count = getResumeSectionGuidance(guidance, draft, tab.id).count
        return count > 0 ? [{ ...tab, count }] : []
      })
    : []
  const activeTabIndex = Math.max(0, tabs.findIndex((tab) => tab.id === activeTab))
  const previousTab = activeTabIndex > 0 ? tabs[activeTabIndex - 1] : null
  const nextTab = activeTabIndex < tabs.length - 1 ? tabs[activeTabIndex + 1] : null
  const progressPercent = tabs.length > 0 ? Math.round(((activeTabIndex + 1) / tabs.length) * 100) : 0
  const saveMessage = guestMode || !user
    ? 'Not saved to an account'
    : saveStatus === 'saving'
      ? 'Saving...'
      : saveStatus === 'error'
        ? 'Save not confirmed'
        : dirty
          ? 'Unsaved changes'
          : saveStatus === 'saved' ? 'Saved' : 'No unsaved changes'

  useEffect(() => {
    const nav = tabNavRef.current
    if (!nav || typeof nav.scrollTo !== 'function') return
    const activeButton = nav.querySelector<HTMLElement>('[aria-current="step"]')
    if (!activeButton) return
    const reduced = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const left = activeButton.offsetLeft - (nav.clientWidth - activeButton.offsetWidth) / 2
    nav.scrollTo({ left: Math.max(0, left), behavior: reduced ? 'auto' : 'smooth' })
  }, [activeTab, tabs.length])

  useEffect(() => {
    if (!focusTarget) return
    const target = focusTarget === 'edit' ? editPanelRef.current : previewPaneRef.current
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'start', behavior: 'auto' })
    setFocusTarget(null)
  }, [activeTab, focusTarget, mobileView])

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    if (!historyMenuOpen) return
    function handleOutsidePointer(event: MouseEvent) {
      if (historyMenuRef.current && !historyMenuRef.current.contains(event.target as Node)) {
        setHistoryMenuOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setHistoryMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', handleOutsidePointer)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('mousedown', handleOutsidePointer)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [historyMenuOpen])

  useEffect(() => {
    return () => {
      if (historyNoticeTimerRef.current !== null) {
        window.clearTimeout(historyNoticeTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    if (!saveModalOpen) return
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && saveStatus !== 'saving') {
        setSaveModalOpen(false)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [saveModalOpen, saveStatus])

  const globalShortcutRef = useRef<{
    triggerSave: () => void
    prevTab: () => void
    nextTab: () => void
    undo: () => void
    redo: () => void
    canUndo: boolean
    canRedo: boolean
    topUndoIsAi: boolean
    topRedoIsAi: boolean
  }>({
    triggerSave: () => {},
    prevTab: () => {},
    nextTab: () => {},
    undo: () => {},
    redo: () => {},
    canUndo: false,
    canRedo: false,
    topUndoIsAi: false,
    topRedoIsAi: false,
  })

  const topUndoEntry = draftHistory.past[draftHistory.past.length - 1] ?? null
  const topRedoEntry = draftHistory.future[draftHistory.future.length - 1] ?? null

  globalShortcutRef.current = {
    triggerSave: () => {
      if (!draft || !dirty || saveStatus === 'saving' || saveModalOpen) return
      handleOpenSaveModal()
    },
    prevTab: () => {
      if (previousTab) selectSection(previousTab.id)
    },
    nextTab: () => {
      if (nextTab) selectSection(nextTab.id)
    },
    undo: () => handleUndoDraft(),
    redo: () => handleRedoDraft(),
    canUndo: draftHistory.past.length > 0,
    canRedo: draftHistory.future.length > 0,
    topUndoIsAi: Boolean(topUndoEntry?.isAi),
    topRedoIsAi: Boolean(topRedoEntry?.isAi),
  }

  // Quietly load the signed-in user's Career Vault text for 2-way bullet sync detection
  useEffect(() => {
    if (!user || guestMode) {
      setVaultRawContent(null)
      return
    }
    let active = true
    Promise.resolve(getCareerVault())
      .then((res) => {
        if (active && res && typeof res.raw_content === 'string') {
          setVaultRawContent(res.raw_content)
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user?.id, guestMode])

  // Crash-safe local draft backup scoped per resume/report while there are unsaved changes
  useEffect(() => {
    if (guestMode || !recoveryScopeId || !draft || !editor || editor.status !== 'ready') return
    if (pendingRecoveryBackup) return
    if (!dirty) {
      clearLocalDraftBackup(recoveryScopeId)
      return
    }
    const timeout = window.setTimeout(() => {
      saveLocalDraftBackup(recoveryScopeId, {
        savedAt: Date.now(),
        baseSignature: savedSignature,
        document: draft,
        presentation: editor.presentation ?? null,
      })
    }, 1200)
    return () => window.clearTimeout(timeout)
  }, [dirty, draft, editor, guestMode, pendingRecoveryBackup, recoveryScopeId, savedSignature])

  useEffect(() => {
    function handleGlobalEditorKeys(e: KeyboardEvent) {
      const hasMod = e.metaKey || e.ctrlKey
      if (!hasMod || e.altKey) return
      const key = e.key.toLowerCase()
      const target = e.target as HTMLElement | null
      const isTextInput = Boolean(
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable),
      )

      if (!e.shiftKey && key === 'z') {
        if (globalShortcutRef.current.canUndo && (!isTextInput || globalShortcutRef.current.topUndoIsAi)) {
          e.preventDefault()
          globalShortcutRef.current.undo()
        }
        return
      }
      if ((e.shiftKey && key === 'z') || (!e.shiftKey && key === 'y' && e.ctrlKey)) {
        if (globalShortcutRef.current.canRedo && (!isTextInput || globalShortcutRef.current.topRedoIsAi)) {
          e.preventDefault()
          globalShortcutRef.current.redo()
        }
        return
      }

      if (!e.shiftKey) {
        if (key === 's') {
          e.preventDefault()
          globalShortcutRef.current.triggerSave()
          return
        }
        if (key === '[') {
          e.preventDefault()
          globalShortcutRef.current.prevTab()
          return
        }
        if (key === ']') {
          e.preventDefault()
          globalShortcutRef.current.nextTab()
        }
      }
    }
    window.addEventListener('keydown', handleGlobalEditorKeys)
    return () => window.removeEventListener('keydown', handleGlobalEditorKeys)
  }, [])

  const resumingGuestDraft = guestMode && Boolean(user) && !handoffError && hasPendingEditorHandoff(location.pathname)
  if (authLoading || loading || resumingGuestDraft) {
    return (
      <div className="flex items-center justify-center gap-3 py-24 text-slate-600" role="status" aria-live="polite">
        <LoaderCircle className="h-5 w-5 animate-spin text-brand-600 motion-reduce:animate-none" aria-hidden="true" />
        {resumingGuestDraft ? 'Saving your draft to your account...' : authLoading ? 'Checking your account...' : 'Loading resume editor...'}
      </div>
    )
  }
  if (!guestMode && !status?.resume_editor_available) {
    const backPath = guestMode ? '/' : standalone ? '/resume-editor' : `/report/${id ?? ''}`
    return <StatePanel title="Resume Builder is temporarily unavailable" body="Please try again later."><Link className="btn-primary mt-6" to={backPath}>Go back</Link></StatePanel>
  }
  if (guestMode && handoffError) {
    return (
      <StatePanel title="Your draft could not be saved" body="Your draft is still kept in this tab. Retry saving before closing it.">
        <p className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800" role="alert">{handoffError}</p>
        <button type="button" className="journey-btn-primary mt-5" onClick={() => { setHandoffError(null); setHandoffAttempt((value) => value + 1) }}>
          Retry saving draft
        </button>
      </StatePanel>
    )
  }
  if (guestMode && !editor) {
    return (
      <GuestStartPanel
        onReady={(created) => {
          const synchronized = synchronizeResumeSectionOrder(created.document)
          const presentation = created.presentation ?? null
          setEditor({
            status: 'ready',
            template_version: created.template_version,
            version: 1,
            source_data: created.document,
            document: created.document,
            presentation,
            proposals: [],
            decisions: [],
          })
          setDraft(synchronized)
          setDecisions([])
          setSavedSignature(signature(synchronized, [], presentation))
        }}
      />
    )
  }
  if (loadError || !editor) {
    return <StatePanel title="Could not open the resume editor" body={loadError ?? 'This resume may not exist or may belong to another account.'}><Link className="btn-primary mt-6" to="/resume-editor">My resumes</Link></StatePanel>
  }
  if (editor.status === 'source_required' || !draft) {
    return (
      <StatePanel
        title={savedResumes.length > 0 ? "Select or upload a resume to edit" : "Upload the source resume again"}
        body={savedResumes.length > 0 ? "Choose an existing saved resume to improve, or upload a resume file." : "To edit this resume, upload the original file again. We will use it to prefill the editor."}
      >
        {savedResumes.length > 0 && (
          <div className="mx-auto mb-6 flex max-w-md justify-center">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100/80 dark:bg-slate-800/80 p-0.5 text-xs">
              <button
                type="button"
                aria-pressed={sourceChoiceMode === 'saved'}
                onClick={() => setSourceChoiceMode('saved')}
                className={`min-h-8 rounded-lg px-3 py-1 font-semibold transition-all ${
                  sourceChoiceMode === 'saved'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Saved resumes ({savedResumes.length})
              </button>
              <button
                type="button"
                aria-pressed={sourceChoiceMode === 'upload'}
                onClick={() => setSourceChoiceMode('upload')}
                className={`min-h-8 rounded-lg px-3 py-1 font-semibold transition-all ${
                  sourceChoiceMode === 'upload'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Upload file
              </button>
            </div>
          </div>
        )}

        {sourceChoiceMode === 'saved' && savedResumes.length > 0 ? (
          <form className="mx-auto mt-2 grid max-w-md gap-4 text-left" onSubmit={async (event) => {
            event.preventDefault()
            if (!id || !selectedSavedId || sourceLoading) return
            setSourceLoading(true)
            setSourceError(null)
            try {
              const loaded = await linkSavedResumeToReport(id, selectedSavedId)
              setEditor(loaded)
              if (loaded.document) {
                const synchronized = synchronizeResumeSectionOrder(loaded.document)
                setDraft(synchronized)
                setDecisions(loaded.decisions)
                setSavedSignature(signature(synchronized, loaded.decisions, loaded.presentation))
              }
            } catch (caught) {
              setSourceError(caught instanceof Error ? caught.message : 'Could not use this saved resume.')
            } finally {
              setSourceLoading(false)
            }
          }}>
            <label>
              <span className="label">Select saved resume</span>
              <select
                value={selectedSavedId}
                onChange={(e) => setSelectedSavedId(e.target.value)}
                className="input"
              >
                {savedResumes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.display_name} (Updated {new Date(r.updated_at).toLocaleDateString()})
                  </option>
                ))}
              </select>
            </label>
            {sourceError && (
              <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm" role="alert">
                <p className="text-rose-800">{sourceError}</p>
              </div>
            )}
            <button type="submit" disabled={!selectedSavedId || sourceLoading} className="btn-primary">
              {sourceLoading ? 'Linking resume...' : 'Use saved resume'}
            </button>
          </form>
        ) : (
          <form className="mx-auto mt-2 grid max-w-md gap-4 text-left" onSubmit={(event) => {
            event.preventDefault()
            if (!id || !sourceFile || sourceLoading) return
            setSourceLoading(true)
            setSourceError(null)
            uploadResumeSource(id, sourceFile)
              .then((loaded) => {
                setEditor(loaded)
                if (loaded.document) {
                  const synchronized = synchronizeResumeSectionOrder(loaded.document)
                  setDraft(synchronized)
                  setDecisions(loaded.decisions)
                  setSavedSignature(signature(synchronized, loaded.decisions, loaded.presentation))
                }
              })
              .catch((caught: Error) => setSourceError(caught.message))
              .finally(() => setSourceLoading(false))
          }}>
            <label>
              <span className="label">Original resume</span>
              <input
                type="file"
                accept={RESUME_FILE_ACCEPT}
                className="input"
                onChange={(event) => {
                  setSourceFile(event.target.files?.[0] ?? null)
                  setSourceError(null)
                }}
              />
            </label>
            {sourceError && (
              <div className="border border-rose-200 bg-rose-50 px-4 py-3 text-sm" role="alert">
                <p className="text-rose-800">{sourceError}</p>
                <Link to="/resume-editor" className="mt-2 inline-flex font-semibold text-brand-700 hover:text-brand-800">
                  Start a blank resume instead
                </Link>
              </div>
            )}
            <button type="submit" disabled={!sourceFile || sourceLoading} className="btn-primary">
              {sourceLoading ? 'Importing resume...' : 'Import resume'}
            </button>
          </form>
        )}
      </StatePanel>
    )
  }

  function defaultResumeName(asCopy: boolean): string {
    const baseName =
      resumeDisplayName.trim()
      || (draft?.contact?.full_name?.trim() ? `${draft.contact.full_name.trim()}'s resume` : 'Your resume')
    if (!asCopy) return baseName
    const targetSuffix = [activeTargetRole, activeTargetCompany].filter(Boolean).join(', ')
    if (targetSuffix) {
      return `${baseName} - ${targetSuffix}`.slice(0, 120)
    }
    return `${baseName} (Copy)`.slice(0, 120)
  }

  function openSaveModal(defaultAsCopy = false) {
    if (!draft || saveStatus === 'saving') return
    if (!defaultAsCopy && !dirty) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    requireAuthForAction('save', () => {
      setSaveAsCopy(defaultAsCopy)
      setSaveModalNameDraft(defaultResumeName(defaultAsCopy))
      setSaveModalError(null)
      setSaveModalOpen(true)
    })
  }

  function handleOpenSaveModal() {
    openSaveModal(false)
  }

  async function saveAsNewCopy(copyName: string) {
    if (!draft || !editor || saveRequest.current) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    const request = Symbol('save-copy')
    saveRequest.current = request
    setSaveStatus('saving')
    setError(null)
    const flowId = startFlow('save_resume_copy')
    try {
      const created = await createManualResume(prepared.document.contact.full_name || copyName)
      if (saveRequest.current !== request) return
      if (!created.resume_id) {
        throw new Error('Could not create a tailored copy right now.')
      }
      const saved = await saveManualResume(
        created.resume_id,
        prepared.document,
        decisions,
        created.version,
        editor.presentation ?? created.presentation,
      )
      if (saveRequest.current !== request) return
      if (!saved.document) {
        throw new Error('Could not save your tailored copy right now.')
      }
      await Promise.resolve(renameManualResume(created.resume_id, copyName)).catch(() => {})
      if (recoveryScopeId) clearLocalDraftBackup(recoveryScopeId)
      setPendingRecoveryBackup(null)
      setSaveStatus('saved')
      const notice = `Saved tailored copy "${copyName}". Your original resume is unchanged.`
      setVaultBannerNotice(notice)
      if (currentJob) saveAnalysisJdContext(user?.id, 'resume', created.resume_id, currentJob)
      navigate(`/resume/${created.resume_id}`, {
        replace: true,
        state: {
          preservedJdSource: currentJob,
          tailoredCopyNotice: notice,
        },
      })
    } catch (caught) {
      if (saveRequest.current !== request) return
      setError(caught instanceof Error ? caught.message : 'Could not save a tailored copy.')
      setSaveStatus('error')
    } finally {
      if (saveRequest.current === request) saveRequest.current = null
      clearFlow(flowId)
    }
  }

  async function handleConfirmSave(name: string, asCopy = saveAsCopy) {
    const trimmed = name.trim()
    if (!trimmed) {
      setSaveModalError('Please enter a name for your resume.')
      return
    }
    setSaveModalOpen(false)
    if (asCopy && !guestMode && user && id) {
      await saveAsNewCopy(trimmed)
      return
    }
    setResumeDisplayName(trimmed)

    const targetResumeId = editor?.resume_id || (standalone ? id : null)
    if (targetResumeId) {
      void Promise.resolve().then(() => renameManualResume(targetResumeId, trimmed)).catch(() => {})
    }
    await save()
  }

  async function handleInlineRename(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = inlineNameDraft.trim()
    if (!trimmed) return
    setResumeDisplayName(trimmed)
    setInlineRenaming(false)
    const targetResumeId = editor?.resume_id || (standalone ? id : null)
    if (targetResumeId) {
      void Promise.resolve().then(() => renameManualResume(targetResumeId, trimmed)).catch(() => {})
    }
  }



  async function save() {
    if (!id || !draft || !editor || saveRequest.current) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    const request = Symbol('save')
    const revision = editRevision.current
    saveRequest.current = request
    setSaveStatus('saving')
    setError(null)
    const flowId = startFlow('save_resume')
    try {
      const saveDocument = standalone ? saveManualResume : saveResumeDocument
      const saved = await saveDocument(
        id,
        prepared.document,
        decisions,
        editor.version,
        editor.presentation,
      )
      if (saveRequest.current !== request) return
      if (!saved.document) throw new Error('The saved resume could not be confirmed. Your edits are still available.')
      const hasNewerEdits = editRevision.current !== revision
      setEditor((current) => hasNewerEdits && current ? { ...saved, presentation: current.presentation } : saved)
      if (!hasNewerEdits) {
        setDraft(saved.document)
        setDecisions(saved.decisions)
      }
      setSavedSignature(signature(saved.document, saved.decisions, saved.presentation))
      if (recoveryScopeId) clearLocalDraftBackup(recoveryScopeId)
      setPendingRecoveryBackup(null)
      setSaveStatus('saved')
      setDownloaded(null)
      if (user && !guestMode && vaultRawContent !== null) {
        const unsynced = findUnsyncedQuantifiedBullets(saved.document, vaultRawContent)
        setPendingVaultSyncBullets(unsynced)
      }
      if (!standalone && id && liveJdProgress && liveJdProgress.hasDraftChangesSinceAnalysis) {
        setSavedScoreSyncNotice({
          reportId: id,
          analyzedAtsScore: liveJdProgress.analyzedAtsScore,
          newlyMatchedKeywords: liveJdProgress.newlyMatchedKeywords,
          acceptedCount: acceptedDecisionsCount,
        })
      }
      try {
        handoffStorage.removeItem('appliedDraft')
      } catch {}
    } catch (caught) {
      if (saveRequest.current !== request) return
      setError(caught instanceof Error ? caught.message : 'Could not save the resume.')
      setSaveStatus('error')
    } finally {
      if (saveRequest.current === request) saveRequest.current = null
      clearFlow(flowId)
    }
  }

  async function download() {
    if (!draft || downloadRequest.current) return
    if (!guestMode && !id) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    const request = Symbol('download')
    const revision = editRevision.current
    downloadRequest.current = request
    setError(null)
    setDownloading(true)
    const flowId = startFlow('export_pdf')
    try {
      const result = guestMode
        ? await downloadGuestResumePdf(prepared.document, editor?.presentation)
        : await (standalone ? downloadManualResumePdf : downloadResumePdf)(id as string, prepared.document, decisions, editor?.presentation)
      if (downloadRequest.current !== request) return
      if (!result.blob) {
        throw new Error('PDF download payload was empty.')
      }
      const url = URL.createObjectURL(result.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = result.filename ?? safeLocalFilename(resumeDisplayName || prepared.document.contact.full_name)
      anchor.click()
      if (id && user && !standalone && !guestMode) void recordReportReviewEvent(id, 'pdf_export')
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
      setDownloaded(editRevision.current === revision ? 'current' : 'earlier')
    } catch (caught) {
      if (downloadRequest.current !== request) return
      setError(caught instanceof Error ? caught.message : 'Could not download the PDF.')
    } finally {
      if (downloadRequest.current === request) {
        downloadRequest.current = null
        setDownloading(false)
      }
      clearFlow(flowId)
    }
  }

  async function downloadDocx() {
    if (!draft || downloadingDocx) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      return
    }
    setError(null)
    setDownloadingDocx(true)
    const flowId = startFlow('export_docx')
    try {
      const { resumeDocxBlob } = await import('../components/ResumeEditor/resumeDocx')
      const blob = await resumeDocxBlob(prepared.document, editor?.presentation)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = safeLocalFilename(resumeDisplayName || prepared.document.contact.full_name, 'docx')
      anchor.click()
      if (id && user && !standalone && !guestMode) void recordReportReviewEvent(id, 'docx_export')
      window.setTimeout(() => URL.revokeObjectURL(url), 0)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not download the Word (.docx) file.')
    } finally {
      setDownloadingDocx(false)
      clearFlow(flowId)
    }
  }

  async function analyzeJob(source: { jdText?: string; jdUrl?: string }) {
    if (!editor?.resume_id || !draft || guidanceLoading) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      setTailoringOpen(false)
      return
    }
    setActiveJdSource((current) => ({
      jdText: source.jdText?.trim() || undefined,
      jdUrl: source.jdUrl?.trim() || undefined,
      targetRole: current?.targetRole ?? null,
      targetCompany: current?.targetCompany ?? null,
    }))
    setGuidanceLoading(true)
    setGuidanceError(null)
    setGuidanceUrlFallback(null)
    try {
      const result = await getManualResumeJobGuidance(editor.resume_id, prepared.document, source)
      setGuidance(result)
      setKeywordBarDismissed(false)
      setGuidanceSignature(documentSignature(prepared.document))
      setActiveJdSource({
        jdText: source.jdText?.trim() || undefined,
        jdUrl: source.jdUrl?.trim() || undefined,
        targetRole: result.target_role ?? null,
        targetCompany: result.target_company ?? null,
      })
    } catch (caught) {
      if (source.jdUrl) {
        const fallback = resolveJdUrlFallback(caught, source.jdUrl)
        if (fallback) {
          setGuidanceUrlFallback(fallback)
          setGuidanceError(null)
          return
        }
      }
      setGuidanceError(caught instanceof Error ? caught.message : 'Could not analyze this job right now.')
    } finally {
      setGuidanceLoading(false)
    }
  }

  function handleClearActiveJob() {
    setActiveJdSource(null)
    setGuidance(null)
    clearAnalysisJdContext(user?.id, standalone ? 'resume' : 'report', id)
    setReportJdCleared(true)
    setKeywordBarDismissed(false)
  }

  function handleRestoreLocalBackup() {
    if (!pendingRecoveryBackup || !draft) return
    const restoredDoc = synchronizeResumeSectionOrder(pendingRecoveryBackup.document)
    changeDraft(restoredDoc, { label: 'Restored unsaved local draft', isAi: false })
    if (pendingRecoveryBackup.presentation && editor?.presentation) {
      changePresentation(pendingRecoveryBackup.presentation)
    }
    if (recoveryScopeId) clearLocalDraftBackup(recoveryScopeId)
    setPendingRecoveryBackup(null)
    setVaultBannerNotice('Restored your unsaved local draft.')
    window.setTimeout(() => setVaultBannerNotice(null), 5000)
  }

  function handleDiscardLocalBackup() {
    if (recoveryScopeId) clearLocalDraftBackup(recoveryScopeId)
    setPendingRecoveryBackup(null)
  }

  function editGuidanceSection(section: EditorTab) {
    selectSection(section)
    setTailoringOpen(false)
  }

  async function reviewResume() {
    if (!draft || reviewLoading || vaultUpgradeLoading) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      setReviewOpen(false)
      return
    }
    setReviewError(null)
    setVaultUpgradeError(null)

    const tasks: Array<Promise<unknown>> = []

    if (editor?.resume_id) {
      setReviewLoading(true)
      tasks.push(
        Promise.resolve(reviewManualResume(editor.resume_id, prepared.document))
          .then((result) => {
            if (result) setReview(result)
          })
          .catch((caught: unknown) => {
            setReviewError(caught instanceof Error ? caught.message : 'Could not review this resume right now.')
          })
          .finally(() => {
            setReviewLoading(false)
          }),
      )
    }

    setVaultUpgradeLoading(true)
    tasks.push(
      Promise.resolve(
        upgradeResumeWithVault({
          resume: prepared.document,
          target_role: activeTargetRole?.trim() || null,
          job_description: activeJobDescription?.trim() || null,
        }),
      )
        .then((result) => {
          if (result) setVaultUpgrade(result)
        })
        .catch((caught: unknown) => {
          setVaultUpgradeError(caught instanceof Error ? caught.message : 'Could not check Career Vault metrics.')
        })
        .finally(() => {
          setVaultUpgradeLoading(false)
        }),
    )

    await Promise.allSettled(tasks)
  }

  function openReviewAndUpgrade(forceRefresh = false) {
    setReviewOpen(true)
    if (forceRefresh || (!review && !vaultUpgrade)) {
      void reviewResume()
    }
  }

  function editReviewSection(section: EditorTab) {
    selectSection(section)
    setReviewOpen(false)
  }

  async function generateCoverLetterFor(options: { jdText?: string; jdUrl?: string; tone: 'formal' | 'conversational'; length: 'short' | 'medium' | 'long' }) {
    if (!editor?.resume_id || !draft || coverLetterLoading) return
    const prepared = prepareResumeForSubmission(draft)
    if (!prepared.document) {
      showDraftIssue(prepared.issue)
      setCoverLetterOpen(false)
      return
    }
    if (options.jdText?.trim() || options.jdUrl?.trim()) {
      setActiveJdSource((current) => ({
        jdText: options.jdText?.trim() || current?.jdText,
        jdUrl: options.jdUrl?.trim() || current?.jdUrl,
        targetRole: current?.targetRole ?? null,
        targetCompany: current?.targetCompany ?? null,
      }))
    }
    setCoverLetterLoading(true)
    setCoverLetterError(null)
    setCoverLetterUrlFallback(null)
    const flowId = startFlow('cover_letter')
    try {
      const result = await generateCoverLetter(editor.resume_id, prepared.document, options)
      setCoverLetter(result)
    } catch (caught) {
      if (options.jdUrl) {
        const fallback = resolveJdUrlFallback(caught, options.jdUrl)
        if (fallback) {
          setCoverLetterUrlFallback(fallback)
          setCoverLetterError(null)
          return
        }
      }
      setCoverLetterError(caught instanceof Error ? caught.message : 'Could not generate a cover letter right now.')
    } finally {
      setCoverLetterLoading(false)
      clearFlow(flowId)
    }
  }

  async function saveCoverLetterFor(body: string) {
    if (!editor?.resume_id) return
    const stored = await saveCoverLetter(editor.resume_id, body)
    setCoverLetter(stored.body ? stored : null)
    setEditor((current) => (current ? { ...current, cover_letter: stored.body || null } : current))
  }

  function showDraftIssue(issue: { section: EditorTab; message: string }) {
    setActiveTab(issue.section)
    setMobileView('edit')
    setError(issue.message)
    setSaveStatus((current) => current === 'saving' ? current : 'idle')
  }

  function changeDraft(
    next: StructuredResume,
    options?: boolean | { label?: string; isAi?: boolean; skipHistory?: boolean },
  ) {
    const resolved =
      typeof options === 'boolean'
        ? { skipHistory: false, isAi: options, label: options ? 'Applied AI edit' : undefined }
        : {
            skipHistory: Boolean(options?.skipHistory),
            isAi: Boolean(options?.isAi),
            label: options?.label ?? (options?.isAi ? 'Applied AI edit' : undefined),
          }
    const syncedNext = synchronizeResumeSectionOrder(next)
    if (!resolved.skipHistory && draft) {
      setDraftHistory((current) =>
        pushDraftHistory(current, draft, {
          label: resolved.label,
          isAi: resolved.isAi,
          nextDraft: syncedNext,
        }),
      )
    }
    editRevision.current += 1
    setDraft(syncedNext)
    setError(null)
    setSaveStatus((current) => current === 'saving' ? current : 'idle')
    setDownloaded(null)
  }

  function selectSection(section: EditorTab) {
    setActiveTab(section)
    setMobileView('edit')
    setFocusTarget('edit')
  }

  function addCustomSection() {
    if (!draft) return
    const next = structuredClone(draft)
    const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    const sectionId = `custom-${suffix}`

    next.custom_sections = [
      ...(next.custom_sections ?? []),
      {
        id: sectionId,
        entries: [],
      },
    ]
    next.section_layout = [
      ...(next.section_layout ?? []),
      {
        section_id: sectionId,
        section_type: 'custom',
        title: defaultSectionTitle('custom'),
        visible: true,
      },
    ]
    changeDraft(next)
    selectSection(sectionId)
  }

  function deleteCustomSection(sectionId: string) {
    if (!draft) return
    const next = structuredClone(draft)
    next.custom_sections = (next.custom_sections ?? []).filter((item) => item.id !== sectionId)
    next.section_layout = (next.section_layout ?? []).filter((item) => item.section_id !== sectionId)
    changeDraft(next)
    if (activeTab === sectionId) {
      selectSection('sections')
    }
  }

  function updateSplitRatio(next: number) {
    const clamped = clampSplitRatio(next)
    setSplitRatio(clamped)
    try {
      localStorage.setItem(SPLIT_RATIO_STORAGE_KEY, String(clamped))
    } catch {}
  }

  function handleSplitPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    splitDragRef.current = { pointerId: event.pointerId }
    setResizingSplit(true)
  }

  function handleSplitPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!splitDragRef.current || splitDragRef.current.pointerId !== event.pointerId) return
    const container = splitContainerRef.current
    if (!container) return
    const rect = container.getBoundingClientRect()
    if (rect.width <= 0) return
    const nextRatio = (event.clientX - rect.left) / rect.width
    updateSplitRatio(nextRatio)
  }

  function handleSplitPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!splitDragRef.current || splitDragRef.current.pointerId !== event.pointerId) return
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
    splitDragRef.current = null
    setResizingSplit(false)
  }

  function handleSplitKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      updateSplitRatio(splitRatio - 0.02)
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      updateSplitRatio(splitRatio + 0.02)
    } else if (event.key === 'Home') {
      event.preventDefault()
      updateSplitRatio(MIN_SPLIT_RATIO)
    } else if (event.key === 'End') {
      event.preventDefault()
      updateSplitRatio(MAX_SPLIT_RATIO)
    } else if (event.key === 'Enter' || event.key === '0') {
      event.preventDefault()
      updateSplitRatio(DEFAULT_SPLIT_RATIO)
    }
  }

  function reviewPreview() {
    setMobileView('preview')
    setFocusTarget('preview')
  }

  function changeTemplate(templateId: ResumePresentation['template_id']) {
    if (!editor?.presentation || editor.presentation.template_id === templateId) return
    changePresentation({ ...editor.presentation, template_id: templateId })
  }

  function changePresentation(presentation: ResumePresentation, rememberPrevious = true) {
    if (!editor?.presentation) return
    if (JSON.stringify(canonicalize(presentation)) === JSON.stringify(canonicalize(editor.presentation))) return
    if (rememberPrevious) setPreviousPresentation(structuredClone(editor.presentation))
    editRevision.current += 1
    setEditor((current) => current ? { ...current, presentation } : current)
    setError(null)
    setSaveStatus((current) => current === 'saving' ? current : 'idle')
    setDownloaded(null)
  }

  function undoDesignChange() {
    if (!previousPresentation) return
    changePresentation(previousPresentation, false)
    setPreviousPresentation(null)
  }

  function handleCanvasEditBlock(target: string, details?: Omit<CanvasEditTarget, 'section'>) {
    if (details?.entryId || details?.bulletId || details?.field) {
      setActiveTab(target as EditorTab)
      setMobileView('edit')
      setFocusTarget(null)
      setHighlightTarget({
        section: target,
        entryId: details.entryId,
        bulletId: details.bulletId,
        focusField: true,
        tone: 'edit',
        nonce: Date.now(),
      })
      return
    }
    selectSection(target as EditorTab)
  }

  function handleCanvasMoveSection(sectionId: string, direction: -1 | 1, neighborSectionId?: string) {
    if (!draft) return
    const next = synchronizeResumeSectionOrder(structuredClone(draft))
    const layout = next.section_layout ?? []
    const fromIndex = layout.findIndex((item) => item.section_id === sectionId)
    if (fromIndex < 0) return
    const [moved] = layout.splice(fromIndex, 1)
    let insertIndex: number
    if (neighborSectionId) {
      const neighborIndex = layout.findIndex((item) => item.section_id === neighborSectionId)
      insertIndex = neighborIndex >= 0
        ? direction === -1 ? neighborIndex : neighborIndex + 1
        : Math.max(0, Math.min(layout.length, fromIndex + direction))
    } else {
      insertIndex = Math.max(0, Math.min(layout.length, fromIndex + direction))
    }
    layout.splice(insertIndex, 0, moved)
    next.section_layout = layout
    changeDraft(next)
  }

  function handleCanvasReorderSection(sectionId: string, _targetIndex: number, orderedVisibleIds: string[]) {
    if (!draft) return
    const next = synchronizeResumeSectionOrder(structuredClone(draft))
    const layout = next.section_layout ?? []
    const fromIndex = layout.findIndex((item) => item.section_id === sectionId)
    const newVisiblePos = orderedVisibleIds.indexOf(sectionId)
    if (fromIndex < 0 || newVisiblePos < 0) return

    const [moved] = layout.splice(fromIndex, 1)
    if (newVisiblePos < orderedVisibleIds.length - 1) {
      const nextVisibleId = orderedVisibleIds[newVisiblePos + 1]
      const nextIdx = layout.findIndex((item) => item.section_id === nextVisibleId)
      if (nextIdx >= 0) {
        layout.splice(nextIdx, 0, moved)
      } else {
        layout.push(moved)
      }
    } else if (newVisiblePos > 0) {
      const prevVisibleId = orderedVisibleIds[newVisiblePos - 1]
      const prevIdx = layout.findIndex((item) => item.section_id === prevVisibleId)
      if (prevIdx >= 0) {
        layout.splice(prevIdx + 1, 0, moved)
      } else {
        layout.push(moved)
      }
    } else {
      layout.unshift(moved)
    }

    next.section_layout = layout
    changeDraft(next)
  }

  function handleCanvasRenameSection(sectionId: string, title: string) {
    if (!draft) return
    const next = synchronizeResumeSectionOrder(structuredClone(draft))
    const item = next.section_layout?.find((entry) => entry.section_id === sectionId)
    if (!item) return
    const trimmed = title.trim()
    if (item.title === trimmed) return
    item.title = trimmed
    changeDraft(next)
  }

  function handleCanvasToggleSectionVisible(sectionId: string, visible: boolean) {
    if (!draft) return
    const next = synchronizeResumeSectionOrder(structuredClone(draft))
    const item = next.section_layout?.find((entry) => entry.section_id === sectionId)
    if (!item || item.visible === visible) return
    item.visible = visible
    changeDraft(next)
  }

  function handleCanvasToggleSectionTitle(sectionId: string) {
    if (!draft) return
    const next = synchronizeResumeSectionOrder(structuredClone(draft))
    const item = next.section_layout?.find((entry) => entry.section_id === sectionId)
    if (!item) return
    item.title = item.title.trim() ? '' : defaultSectionTitle(item.section_type)
    changeDraft(next)
  }

  function handleCanvasApplyBulletSuggestion(suggestion: CanvasBulletSuggestion) {
    if (!draft) return
    const result = applyCanvasBulletSuggestion(draft, suggestion)
    if (!result.applied) return
    changeDraft(result.updated, { label: 'Applied AI bullet rewrite', isAi: true })
  }

  function handleCanvasAddMissingSkill(skill: string) {
    if (!draft) return
    const result = applyAdditionToResume(draft, {
      section: 'skills',
      add: skill,
      reason: 'Suggested skill for target role.',
    })
    if (!result.applied) return
    changeDraft(result.updated, { label: `Added ${skill} to Skills`, isAi: true })
  }

  function handleCanvasDismissAiSuggestion(key: string) {
    setDismissedAiKeys((current) => {
      const next = new Set(current)
      next.add(key)
      return next
    })
  }

  function revealHistoryTransition(
    restoredDraft: StructuredResume,
    entry: DraftHistoryEntry,
    action: 'undone' | 'redone',
    steps = 1,
  ) {
    const target = entry.target
    let resolvedSection: EditorTab | null = null
    if (target?.section) {
      const builtInTabs = new Set([
        'contact',
        'summary',
        'education',
        'experience',
        'projects',
        'achievements',
        'skills',
        'sections',
      ])
      const hasCustom = (restoredDraft.custom_sections ?? []).some(
        (sec) => sec.id === target.section,
      )
      if (builtInTabs.has(target.section) || hasCustom) {
        resolvedSection = target.section as EditorTab
      } else {
        resolvedSection = 'sections'
      }
    }

    if (resolvedSection) {
      setActiveTab(resolvedSection)
      setMobileView('edit')
      setHighlightTarget({
        section: resolvedSection,
        entryId: target?.entryId,
        bulletId: target?.bulletId,
        focusField: false,
        tone: 'edit',
        nonce: Date.now(),
      })
    }

    const sectionLabel = formatHistorySectionLabel(resolvedSection ?? target?.section, restoredDraft)
    setHistoryNotice({
      action,
      label: entry.label,
      sectionLabel,
      steps,
    })
    if (historyNoticeTimerRef.current !== null) {
      window.clearTimeout(historyNoticeTimerRef.current)
    }
    historyNoticeTimerRef.current = window.setTimeout(() => {
      setHistoryNotice(null)
      historyNoticeTimerRef.current = null
    }, 4500)
  }

  function handleUndoDraft() {
    if (!draft) return
    const stepped = stepDraftUndo(draftHistory, draft)
    if (!stepped) return
    setHistoryMenuOpen(false)
    setDraftHistory(stepped.nextHistory)
    changeDraft(stepped.restoredDraft, { skipHistory: true })
    revealHistoryTransition(stepped.restoredDraft, stepped.entry, 'undone', 1)
  }

  function handleRedoDraft() {
    if (!draft) return
    const stepped = stepDraftRedo(draftHistory, draft)
    if (!stepped) return
    setHistoryMenuOpen(false)
    setDraftHistory(stepped.nextHistory)
    changeDraft(stepped.restoredDraft, { skipHistory: true })
    revealHistoryTransition(stepped.restoredDraft, stepped.entry, 'redone', 1)
  }

  function handleJumpToHistoryStep(targetPastIndex: number) {
    if (!draft) return
    const jumped = jumpDraftHistory(draftHistory, draft, targetPastIndex)
    if (!jumped) return
    setHistoryMenuOpen(false)
    setDraftHistory(jumped.nextHistory)
    changeDraft(jumped.restoredDraft, { skipHistory: true })
    revealHistoryTransition(jumped.restoredDraft, jumped.entry, 'undone', jumped.stepsUndone)
  }

  function handleApplyVaultAddition(addition: VaultAddition) {
    if (!draft) return
    const updated = applyVaultAdditionToResume(draft, addition)
    changeDraft(updated, { label: `Added Vault highlight to ${addition.entry_title}`, isAi: true })
    setVaultBannerNotice(`Added Vault bullet to ${addition.entry_title}.`)
    window.setTimeout(() => setVaultBannerNotice(null), 5000)
  }

  function handleInsertVaultSnippet(snippet: VaultSnippet, target: VaultInsertTarget) {
    if (!draft) return
    const next = structuredClone(draft)
    const bulletId = `vault-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const cleanBullet = snippet.text.trim()

    if (target.section === 'experience') {
      if (!next.experience) next.experience = []
      const entry =
        next.experience.find((item) => item.id === target.entryId) ?? next.experience[0]
      if (entry) {
        entry.bullets.push({ id: bulletId, text: cleanBullet })
      } else {
        const entryId = `exp-${Date.now()}`
        next.experience.push({
          id: entryId,
          organization: snippet.sectionTitle || 'Experience',
          title: '',
          title_bold: false,
          bullets: [{ id: bulletId, text: cleanBullet }],
        })
      }
    } else if (target.section === 'projects') {
      if (!next.projects) next.projects = []
      const proj =
        next.projects.find((item) => item.id === target.entryId) ?? next.projects[0]
      if (proj) {
        proj.bullets.push({ id: bulletId, text: cleanBullet })
      } else {
        next.projects.push({
          id: `proj-${Date.now()}`,
          name: snippet.sectionTitle || 'Project',
          summary: null,
          links: [],
          technologies: [],
          bullets: [{ id: bulletId, text: cleanBullet }],
        })
      }
    } else if (target.section === 'achievements') {
      if (!next.achievements) next.achievements = []
      next.achievements.push({ id: bulletId, text: cleanBullet })
    } else if (target.section === 'education') {
      if (!next.education) next.education = []
      const edu =
        next.education.find((item) => item.id === target.entryId) ?? next.education[0]
      if (edu) {
        edu.details.push({ id: bulletId, text: cleanBullet })
      } else {
        next.education.push({
          id: `edu-${Date.now()}`,
          institution: snippet.sectionTitle || 'Education',
          credential: '',
          details: [{ id: bulletId, text: cleanBullet }],
        })
      }
    } else if (target.section === 'summary') {
      next.summary = next.summary?.trim()
        ? `${next.summary.trim()} ${cleanBullet}`
        : cleanBullet
    } else {
      const customSec = next.custom_sections?.find((item) => item.id === target.section)
      if (customSec) {
        const entry =
          customSec.entries.find((item) => item.id === target.entryId) ?? customSec.entries[0]
        if (entry) {
          entry.bullets.push({ id: bulletId, text: cleanBullet })
        } else {
          customSec.entries.push({
            id: `custom-entry-${Date.now()}`,
            heading: snippet.sectionTitle || 'Entry',
            links: [],
            bullets: [{ id: bulletId, text: cleanBullet }],
          })
        }
      }
    }

    changeDraft(next, { label: `Inserted Vault note into ${target.label}`, isAi: true })
    setActiveTab(target.section)
    setHighlightTarget({
      section: target.section,
      entryId: target.entryId,
      bulletId,
      tone: 'applied',
      nonce: Date.now(),
    })
    setVaultBannerNotice(`Inserted Vault highlight into ${target.label}.`)
    window.setTimeout(() => setVaultBannerNotice(null), 5000)
  }

  async function handleInlineRewriteBullet(
    params: BulletAiRewriteParams,
  ): Promise<InlineBulletRewriteResponse | null> {
    if (!user || guestMode) {
      requireAuthForAction('upgrade-vault', () => {})
      return null
    }
    return rewriteBulletInline({
      bullet_text: params.bulletText,
      action: params.action,
      section: params.section,
      entry_title: params.entryTitle ?? null,
      entry_subtitle: params.entrySubtitle ?? null,
      target_role: activeTargetRole,
      job_description: activeJobDescription,
    })
  }

  async function handleInlineDraftSummary(
    tone: InlineSummaryTone,
  ): Promise<InlineSummaryDraftResponse | null> {
    if (!draft) return null
    if (!user || guestMode) {
      requireAuthForAction('upgrade-vault', () => {})
      return null
    }
    return draftSummaryInline({
      resume: draft,
      target_role: activeTargetRole,
      job_description: activeJobDescription,
      tone,
    })
  }

  async function handleSuggestSkills(): Promise<SuggestSkillsResponse | null> {
    if (!draft) return null
    if (!user || guestMode) {
      requireAuthForAction('upgrade-vault', () => {})
      return null
    }
    return suggestSkillsInline({
      resume: draft,
      target_role: activeTargetRole,
      job_description: activeJobDescription,
    })
  }

  async function handleSaveBulletToVault(item: VaultAppendItem): Promise<boolean> {
    if (!user || guestMode) {
      requireAuthForAction('career-vault', () => {})
      return false
    }
    try {
      const response = await appendToCareerVault([item])
      setVaultRawContent(response.raw_content)
      setPendingVaultSyncBullets((current) =>
        current.filter((pending) => pending.bullet.trim() !== item.bullet.trim()),
      )
      setVaultBannerNotice(
        response.added_count > 0
          ? 'Saved bullet to your Career Vault.'
          : 'This bullet is already in your Career Vault.',
      )
      window.setTimeout(() => setVaultBannerNotice(null), 5000)
      return true
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save this bullet to Career Vault.')
      return false
    }
  }

  async function handleSyncPendingBulletsToVault() {
    if (!pendingVaultSyncBullets.length || syncingNewBullets) return
    if (!user || guestMode) {
      requireAuthForAction('career-vault', () => {})
      return
    }
    setSyncingNewBullets(true)
    try {
      const response = await appendToCareerVault(pendingVaultSyncBullets)
      setVaultRawContent(response.raw_content)
      setPendingVaultSyncBullets([])
      setVaultBannerNotice(
        response.added_count > 0
          ? `Synced ${response.added_count} quantified bullet${response.added_count === 1 ? '' : 's'} to your Career Vault.`
          : 'Your Career Vault is already up to date.',
      )
      window.setTimeout(() => setVaultBannerNotice(null), 5000)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sync highlights to Career Vault.')
    } finally {
      setSyncingNewBullets(false)
    }
  }

  async function handleRunAiTrim(options?: { includeLlmWhenDuplicates?: boolean }) {
    if (!draft || trimLoading) return
    if (!user || guestMode) {
      requireAuthForAction('upgrade-vault', () => {})
      return
    }
    setTrimLoading(true)
    setTrimNotice(null)
    try {
      const response = await trimLongBullets({
        resume: draft,
        ...(options?.includeLlmWhenDuplicates ? { include_llm_when_duplicates: true } : {}),
      })
      const duplicateCount = response.duplicates?.length ?? 0
      if (response.proposals.length === 0 && duplicateCount === 0) {
        setTrimResult(null)
        setTrimNotice(response.summary || 'No long 3+ line bullets found to trim.')
      } else {
        setTrimResult(response)
      }
    } catch (caught) {
      setTrimNotice(caught instanceof Error ? caught.message : 'Could not trim long bullets right now.')
    } finally {
      setTrimLoading(false)
    }
  }

  function handleInspectDuplicateBullet(dup: DuplicateBulletProposal) {
    setActiveTab(dup.section as EditorTab)
    setMobileView('edit')
    setHighlightTarget({
      section: dup.section,
      entryId: dup.entry_id ?? undefined,
      bulletId: dup.bullet_id,
      focusField: false,
      tone: 'edit',
      nonce: Date.now(),
    })
  }

  function handleDismissDuplicateProposal(bulletId: string) {
    setTrimResult((current) => {
      if (!current) return null
      const remainingDuplicates = (current.duplicates ?? []).filter((d) => d.bullet_id !== bulletId)
      if (remainingDuplicates.length === 0 && current.proposals.length === 0) {
        return null
      }
      return {
        ...current,
        duplicates: remainingDuplicates,
        duplicate_lines_saved: Number(
          remainingDuplicates.reduce((acc, item) => acc + item.estimated_lines_saved, 0).toFixed(1),
        ),
      }
    })
  }

  function handleRemoveDuplicateBullets(targetBulletIds?: string[]) {
    if (!draft || !trimResult?.duplicates?.length) return
    const candidates = targetBulletIds
      ? trimResult.duplicates.filter((d) => targetBulletIds.includes(d.bullet_id))
      : trimResult.duplicates
    if (candidates.length === 0) return

    const idSet = new Set(candidates.map((d) => d.bullet_id))
    const { updated, removedCount } = removeDuplicateBulletsFromResume(draft, idSet)
    if (removedCount === 0) return

    const savedLines = Number(
      candidates.reduce((acc, item) => acc + item.estimated_lines_saved, 0).toFixed(1),
    )
    const remainingDuplicates = trimResult.duplicates.filter((d) => !idSet.has(d.bullet_id))

    if (remainingDuplicates.length === 0 && trimResult.proposals.length === 0) {
      setTrimResult(null)
      setTrimNotice(
        `Removed ${removedCount} duplicate bullet${removedCount === 1 ? '' : 's'}${savedLines > 0 ? ` (~${savedLines} lines saved)` : ''}. Checking 1-page fit.`,
      )
    } else {
      setTrimResult({
        ...trimResult,
        duplicates: remainingDuplicates,
        duplicate_lines_saved: Number(
          remainingDuplicates.reduce((acc, item) => acc + item.estimated_lines_saved, 0).toFixed(1),
        ),
      })
    }

    changeDraft(updated, {
      label: `Removed ${removedCount} duplicate bullet${removedCount === 1 ? '' : 's'}`,
      isAi: true,
    })
  }

  function handleApplyAllTrims() {
    if (!draft || !canvasAiHighlights) return
    const pendingTrims = Array.from(canvasAiHighlights.byBulletId.values()).filter(
      (item) => item.source === 'trim',
    )
    if (pendingTrims.length === 0) {
      setTrimResult(null)
      return
    }
    let current = draft
    let appliedCount = 0
    for (const suggestion of pendingTrims) {
      const result = applyCanvasBulletSuggestion(current, suggestion)
      if (result.applied) {
        current = result.updated
        appliedCount += 1
      }
    }
    if (appliedCount > 0) {
      setTrimResult(null)
      setTrimNotice(null)
      changeDraft(current, {
        label: `Trimmed ${appliedCount} long bullet${appliedCount === 1 ? '' : 's'} for 1-page fit`,
        isAi: true,
      })
    }
  }

  function handleApplyAllBulletFixes() {
    if (!draft || pendingBulletFixes.length === 0) return
    let current = draft
    let appliedCount = 0
    let appliedTrim = false
    for (const suggestion of pendingBulletFixes) {
      const result = applyCanvasBulletSuggestion(current, suggestion)
      if (result.applied) {
        current = result.updated
        appliedCount += 1
        if (suggestion.source === 'trim') appliedTrim = true
      }
    }
    if (appliedCount > 0) {
      if (appliedTrim) {
        setTrimResult(null)
        setTrimNotice(null)
      }
      changeDraft(current, {
        label: `Applied ${appliedCount} AI bullet fix${appliedCount === 1 ? '' : 'es'}`,
        isAi: true,
      })
      setVaultBannerNotice(
        `Applied ${appliedCount} AI bullet rewrite${appliedCount === 1 ? '' : 's'}. Use Undo AI anytime to revert.`,
      )
      window.setTimeout(() => setVaultBannerNotice(null), 5000)
    }
  }

  function handleJumpToNextAiSuggestion() {
    if (!canvasAiHighlights || canvasAiHighlights.totalActionableCount === 0) return
    const orderedSections = builtInTabs.map((tab) => tab.id)
    const currentIdx = orderedSections.indexOf(activeTab as BuiltInEditorTab)
    const searchOrder = [
      ...orderedSections.slice(Math.max(0, currentIdx)),
      ...orderedSections.slice(0, Math.max(0, currentIdx)),
    ]
    for (const sectionId of searchOrder) {
      const sectionHighlights = canvasAiHighlights.bySectionId.get(sectionId)
      if (!sectionHighlights || sectionHighlights.totalCount === 0) continue
      const firstBullet = sectionHighlights.bulletSuggestions[0]
      setActiveTab(sectionId)
      setMobileView('edit')
      setHighlightTarget({
        section: sectionId,
        entryId: firstBullet?.entryId,
        bulletId: firstBullet?.bulletId,
        focusField: false,
        tone: 'edit',
        nonce: Date.now(),
      })
      return
    }
  }

  const canvasActions: InteractiveCanvasActions | undefined = draft ? {
    onEditBlock: handleCanvasEditBlock,
    onSelectSection: (section) => {
      setActiveTab((current) => (current === section ? current : (section as EditorTab)))
    },
    onMoveSection: handleCanvasMoveSection,
    onReorderSection: handleCanvasReorderSection,
    onRenameSection: handleCanvasRenameSection,
    onToggleSectionVisible: handleCanvasToggleSectionVisible,
    onToggleSectionTitle: handleCanvasToggleSectionTitle,
    onUpdateStyle: stylePanelEnabled && editor?.presentation
      ? (key, value) => {
          if (!editor.presentation) return
          changePresentation(updateResumeStyle(editor.presentation, key, value))
        }
      : undefined,
    canEditExtendedStyle: Boolean(stylePanelEnabled && editor?.presentation),
    onApplyBulletSuggestion: handleCanvasApplyBulletSuggestion,
    onAddMissingSkill: handleCanvasAddMissingSkill,
    onDismissAiSuggestion: handleCanvasDismissAiSuggestion,
    onUndoAiEdit: topUndoEntry?.isAi ? handleUndoDraft : undefined,
    aiUndoLabel: topUndoEntry?.isAi ? topUndoEntry.label : null,
  } : undefined

  return (
    <div className="editor-workspace flex-1 min-h-0 flex flex-col h-full gap-3 sm:gap-4">
      <header className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 border-b border-border-theme pb-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Link
            to={guestMode || standalone ? '/resume-editor' : `/report/${id}`}
            aria-label={guestMode || standalone ? 'Back to my resumes' : 'Back to report'}
            title={guestMode || standalone ? 'Back to my resumes' : 'Back to report'}
            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 -ml-1.5 text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Back</span>
          </Link>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
          {inlineRenaming ? (
            <form onSubmit={handleInlineRename} className="flex items-center gap-1.5">
              <label htmlFor="header-resume-name-input" className="sr-only">Resume name</label>
              <input
                id="header-resume-name-input"
                type="text"
                value={inlineNameDraft}
                onChange={(e) => setInlineNameDraft(e.target.value)}
                maxLength={120}
                autoFocus
                className="rounded-md border border-border-theme bg-surface px-2.5 py-1 text-sm font-bold text-content-primary shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
              />
              <button type="submit" className="journey-btn-primary !min-h-8 !py-1 !px-2 text-xs" title="Save name">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Save name</span>
              </button>
              <button type="button" onClick={() => setInlineRenaming(false)} className="journey-btn-secondary !min-h-8 !py-1 !px-2 text-xs" title="Cancel">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="sr-only">Cancel</span>
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-1.5 min-w-0">
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate max-w-[16rem] sm:max-w-[20rem]">
                {resumeDisplayName || (draft.contact?.full_name?.trim() ? `${draft.contact.full_name.trim()}'s resume` : 'Your resume')}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setInlineNameDraft(resumeDisplayName || (draft.contact?.full_name?.trim() ? `${draft.contact.full_name.trim()}'s resume` : 'Your resume'))
                  setInlineRenaming(true)
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-surface-hover hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
                title="Rename resume"
                aria-label="Rename resume"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
          <p
            role="status"
            aria-label="Resume save status"
            aria-live="polite"
            aria-atomic="true"
            className="inline-flex items-center gap-1.5 px-1.5 text-xs font-medium text-content-muted"
          >
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                saveStatus === 'error'
                  ? 'bg-rose-500'
                  : saveStatus === 'saving'
                    ? 'bg-brand-500 animate-pulse'
                    : !dirty && !guestMode
                      ? 'bg-emerald-500'
                      : 'bg-amber-500'
              }`}
            />
            <span className={saveStatus === 'error' ? 'text-rose-700 dark:text-rose-300' : ''}>
              {saveMessage}
            </span>
          </p>
          {liveJdProgress && (() => {
            const addedCount = liveJdProgress.newlyMatchedKeywords.length
            const hasChanges = liveJdProgress.hasDraftChangesSinceAnalysis
            const coverageLabel = liveJdProgress.totalCount > 0
              ? `JD skills: ${liveJdProgress.matchedCount}/${liveJdProgress.totalCount}${addedCount > 0 ? ` (+${addedCount})` : ''}`
              : null
            return (
              <div className="inline-flex flex-wrap items-center gap-1.5">
                <span
                  data-testid="live-ats-score-badge"
                  className="inline-flex items-center gap-1.5 rounded-full border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/60 px-2.5 py-0.5 text-xs font-bold tabular-nums text-brand-700 dark:text-brand-300"
                  title="Last AI-analyzed ATS alignment score. Re-analyze after edits for an updated AI score."
                >
                  <Target className="h-3 w-3 text-brand-600 dark:text-brand-400" aria-hidden="true" />
                  <span>ATS fit: {liveJdProgress.analyzedAtsScore}%</span>
                </span>
                {coverageLabel && (
                  <span
                    data-testid="live-keyword-count-badge"
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                      addedCount > 0
                        ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-800/80 text-slate-700 dark:text-zinc-300'
                    }`}
                    title={
                      addedCount > 0
                        ? `Matched JD skills in current draft (added: ${liveJdProgress.newlyMatchedKeywords.slice(0, 4).join(', ')})`
                        : 'Matched JD skills in current draft'
                    }
                  >
                    {coverageLabel}
                  </span>
                )}
                {hasChanges && (
                  <button
                    type="button"
                    onClick={() => setTailoringOpen(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-300/90 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer"
                  >
                    Re-analyze
                  </button>
                )}
              </div>
            )
          })()}
          {hasActiveTargetJob && (
            <span
              data-testid="active-target-job-chip"
              className="inline-flex items-center gap-1 rounded-full border border-sky-200 dark:border-sky-800/70 bg-sky-50/90 dark:bg-sky-950/40 pl-2.5 pr-1 py-0.5 text-xs font-medium text-sky-900 dark:text-sky-200 max-w-[16rem]"
              title={
                activeTargetLabel
                  ? `Active target job: ${activeTargetLabel} (shared across AI tools)`
                  : 'Active target job description shared across AI tools'
              }
            >
              <span className="truncate">
                {activeTargetLabel ? `Target: ${activeTargetLabel}` : 'Target JD active'}
              </span>
              <button
                type="button"
                onClick={handleClearActiveJob}
                aria-label="Clear target job"
                title="Clear target job"
                className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-sky-700/80 hover:bg-sky-200/70 hover:text-sky-950 dark:text-sky-300 dark:hover:bg-sky-800/70 cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="Resume tools" className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => requireAuthForAction('career-vault', () => setVaultDrawerOpen(true))}
              className="journey-btn-quiet !min-h-8 !py-1 !px-2.5 text-xs no-underline inline-flex items-center gap-1.5 font-medium"
            >
              {!user && <Lock className="h-3.5 w-3.5" aria-hidden="true" />}
              <Archive className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400" aria-hidden="true" />
              <span>Career Vault</span>
            </button>
            <AiToolsMenu
              onOpenTailoring={() => requireAuthForAction('analyze', () => setTailoringOpen(true))}
              onOpenReview={() => requireAuthForAction('review', () => openReviewAndUpgrade())}
              onOpenCoverLetter={() => requireAuthForAction('cover-letter', () => setCoverLetterOpen(true))}
              guidanceActive={Boolean(guidance)}
              reviewActive={Boolean(review || vaultUpgrade)}
              hasSavedCoverLetter={Boolean(status?.cover_letter_available && editor.cover_letter)}
              isAuthenticated={Boolean(user)}
            />
            {canvasAiHighlights && canvasAiHighlights.totalActionableCount > 0 && (
              <div
                role="group"
                aria-label="Inline AI fixes"
                className="inline-flex items-center overflow-hidden rounded-lg border border-amber-300/90 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40"
              >
                <button
                  type="button"
                  onClick={handleJumpToNextAiSuggestion}
                  title="Jump to next inline AI suggestion"
                  className="inline-flex min-h-8 items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                  <span>Next AI fix ({canvasAiHighlights.totalActionableCount})</span>
                </button>
                {pendingBulletFixes.length >= 2 && (
                  <button
                    type="button"
                    onClick={handleApplyAllBulletFixes}
                    title={`Apply all ${pendingBulletFixes.length} inline bullet rewrites in one click`}
                    className="inline-flex min-h-8 items-center gap-1 border-l border-amber-300/90 dark:border-amber-700/70 bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Apply all ({pendingBulletFixes.length})</span>
                  </button>
                )}
              </div>
            )}
            {(draftHistory.past.length > 0 || draftHistory.future.length > 0) && (
              <div
                ref={historyMenuRef}
                role="group"
                aria-label="Edit history"
                className="relative inline-flex items-center gap-0.5 rounded-lg border border-border-theme bg-surface-subtle p-0.5"
              >
                <button
                  type="button"
                  disabled={draftHistory.past.length === 0}
                  onClick={handleUndoDraft}
                  title={
                    topUndoEntry
                      ? `Undo: ${topUndoEntry.label} (Cmd/Ctrl+Z)`
                      : 'Nothing to undo'
                  }
                  className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium text-content-secondary hover:bg-surface hover:text-content-primary transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{topUndoEntry?.isAi ? 'Undo AI' : 'Undo'}</span>
                </button>
                {draftHistory.past.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setHistoryMenuOpen((open) => !open)}
                    aria-label="Edit history steps"
                    aria-expanded={historyMenuOpen}
                    aria-haspopup="menu"
                    title="Inspect recent edits and jump to any step"
                    className="inline-flex min-h-7 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-content-muted hover:bg-surface hover:text-content-primary transition-colors cursor-pointer"
                  >
                    <span>{draftHistory.past.length}</span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform ${historyMenuOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                )}
                {draftHistory.future.length > 0 && (
                  <button
                    type="button"
                    onClick={handleRedoDraft}
                    aria-label="Redo"
                    title={
                      topRedoEntry
                        ? `Redo: ${topRedoEntry.label} (Cmd/Ctrl+Shift+Z)`
                        : 'Redo (Cmd/Ctrl+Shift+Z)'
                    }
                    className="inline-flex min-h-7 items-center justify-center rounded-md px-1.5 py-0.5 text-xs font-medium text-content-secondary hover:bg-surface hover:text-content-primary transition-colors cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}

                {historyMenuOpen && draftHistory.past.length > 0 && (
                  <div
                    role="menu"
                    aria-label="Recent edit checkpoints"
                    className="absolute right-0 top-full z-40 mt-1.5 w-72 overflow-hidden rounded-xl border border-border-theme bg-surface shadow-xl"
                  >
                    <div className="flex items-center justify-between border-b border-border-theme bg-surface-subtle/80 px-3 py-2 text-[11px]">
                      <span className="font-semibold text-content-primary">
                        Recent edits ({draftHistory.past.length})
                      </span>
                      <span className="text-content-muted">Click any step to revert</span>
                    </div>
                    <ul className="max-h-72 overflow-y-auto divide-y divide-border-theme/60 py-1">
                      {[...draftHistory.past]
                        .map((entry, pastIndex) => ({ entry, pastIndex }))
                        .reverse()
                        .map(({ entry, pastIndex }, listIdx) => {
                          const sectionChip = formatHistorySectionLabel(entry.target?.section, draft)
                          const stepsCount = listIdx + 1
                          return (
                            <li key={`${entry.timestamp}-${pastIndex}`} role="none">
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleJumpToHistoryStep(pastIndex)}
                                className="flex w-full items-start justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-surface-hover transition-colors cursor-pointer"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate font-medium text-content-primary">
                                      {entry.label}
                                    </span>
                                    {entry.isAi && (
                                      <span className="shrink-0 rounded bg-brand-100 dark:bg-sky-900/60 px-1 py-0.2 text-[10px] font-semibold text-brand-700 dark:text-sky-300">
                                        AI
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-content-muted">
                                    {sectionChip && <span>{sectionChip}</span>}
                                    {sectionChip && <span aria-hidden="true">·</span>}
                                    <span>{formatBackupAge(entry.timestamp)}</span>
                                  </div>
                                </div>
                                <span className="shrink-0 self-center text-[10px] font-semibold text-brand-600 dark:text-sky-400">
                                  {stepsCount === 1 ? 'Undo 1' : `-${stepsCount}`}
                                </span>
                              </button>
                            </li>
                          )
                        })}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>

          <span className="hidden sm:inline text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>

          <div role="group" aria-label="Save and download" className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleOpenSaveModal}
              disabled={!dirty || saveStatus === 'saving'}
              className="journey-btn-secondary !min-h-8 !py-1 !px-2.5 text-xs font-medium"
            >
              {!user && <Lock className="h-3.5 w-3.5" aria-hidden="true" />} {saveStatus === 'saving' ? 'Saving...' : 'Save to account'}
            </button>
            <button
              type="button"
              onClick={() => void downloadDocx()}
              disabled={downloadingDocx}
              aria-busy={downloadingDocx}
              aria-label="Download Word (.docx)"
              title="Download editable Word (.docx) resume"
              className="journey-btn-secondary !min-h-8 !py-1 !px-2.5 text-xs font-medium inline-flex items-center gap-1"
            >
              {downloadingDocx ? (
                <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <FileText className="h-3.5 w-3.5 shrink-0 text-brand-600 dark:text-sky-400" aria-hidden="true" />
              )}
              <span>{downloadingDocx ? 'Exporting...' : 'DOCX'}</span>
            </button>
            <button
              type="button"
              onClick={() => void download()}
              disabled={downloading}
              aria-busy={downloading}
              className="journey-btn-primary !min-h-8 !py-1 !px-3 text-xs font-semibold shadow-sm shadow-brand-500/20"
            >
              {downloading ? (
                <>
                  <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  Downloading...
                </>
              ) : (
                'Download PDF'
              )}
            </button>
          </div>
        </div>
      </header>

      {pendingRecoveryBackup && (
        <div
          role="region"
          aria-label="Unsaved local draft recovery"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-950 dark:text-amber-100 shrink-0"
        >
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-amber-700 dark:text-amber-400 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Unsaved local draft found</strong>{' '}
              (saved {formatBackupAge(pendingRecoveryBackup.savedAt)}). Restore your recent changes or discard to keep the saved version.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRestoreLocalBackup}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-700 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Restore draft</span>
            </button>
            <button
              type="button"
              onClick={handleDiscardLocalBackup}
              className="rounded-lg border border-amber-300 dark:border-amber-700 bg-surface px-2.5 py-1 text-xs font-medium text-content-primary hover:bg-surface-hover transition-colors cursor-pointer"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {liveKeywords && !keywordBarDismissed && (
        <div
          role="region"
          aria-label="Live JD keyword coverage"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-theme bg-surface px-3 py-2 text-xs shadow-xs shrink-0"
        >
          <div className="flex flex-wrap items-center gap-1.5 min-w-0 flex-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-content-primary shrink-0 mr-1">
              <Target className="h-3.5 w-3.5 text-brand-600 dark:text-sky-400" aria-hidden="true" />
              <span>
                JD keywords: <span className="tabular-nums">{liveKeywords.matchedCount}/{liveKeywords.totalCount}</span> ({liveKeywords.percent}%)
              </span>
            </span>
            {liveKeywords.items.map((item) =>
              item.matched ? (
                <span
                  key={item.keyword}
                  data-keyword-state="matched"
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:text-emerald-200"
                >
                  <Check className="h-3 w-3 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>{item.keyword}</span>
                </span>
              ) : (
                <button
                  key={item.keyword}
                  type="button"
                  data-keyword-state="missing"
                  onClick={() => handleCanvasAddMissingSkill(item.keyword)}
                  title={`Add "${item.keyword}" to Skills`}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300/90 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[11px] font-medium text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer"
                >
                  <Plus className="h-3 w-3 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  <span>{item.keyword}</span>
                </button>
              ),
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {user && !guestMode && Boolean(id) && (
              <button
                type="button"
                onClick={() => openSaveModal(true)}
                disabled={saveStatus === 'saving'}
                className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface-subtle px-2 py-1 text-[11px] font-semibold text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-colors cursor-pointer disabled:opacity-50"
                title="Save this tailored draft as a separate resume copy"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>Save tailored copy</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setKeywordBarDismissed(true)}
              aria-label="Hide JD keyword tracker"
              title="Hide JD keyword tracker"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {vaultGenInfo && (
        <div
          role="region"
          aria-label="Career Vault synthesis notice"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50/90 p-4 shadow-sm backdrop-blur-md dark:border-brand-900/60 dark:bg-brand-950/40"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-500/30">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                {vaultGenInfo.missing_fields.length > 0 ? (
                  <>
                    Generated from Career Vault • {vaultGenInfo.missing_fields.length} profile{' '}
                    {vaultGenInfo.missing_fields.length === 1 ? 'field is' : 'fields are'} missing
                  </>
                ) : (
                  <>Generated from Career Vault • Tailored with {vaultGenInfo.vault_bullets_used} accomplishments</>
                )}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {vaultGenInfo.missing_fields.length > 0 ? (
                  <>
                    Missing fields: <span className="font-semibold text-brand-700 dark:text-brand-300">{vaultGenInfo.missing_fields.join(', ')}</span>.
                    {' '}Fill them out in your resume, then save them back so your future resumes include them automatically.
                  </>
                ) : (
                  <>
                    Matched competencies:{' '}
                    <span className="font-medium text-brand-700 dark:text-brand-300">
                      {vaultGenInfo.matched_competencies.join(', ') || 'All core requirements'}
                    </span>.
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
            <button
              type="button"
              onClick={() => void handleRefreshVaultPendingInfo()}
              disabled={vaultRefreshing || vaultSyncing}
              aria-busy={vaultRefreshing}
              title="Re-check pending info from Career Vault"
              className={`group relative inline-flex items-center gap-1.5 overflow-hidden rounded-xl border border-brand-300 dark:border-brand-700 bg-white/80 dark:bg-slate-900/80 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300 shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-brand-500 ${
                vaultRefreshing
                  ? 'cursor-wait opacity-90'
                  : 'hover:bg-brand-50 dark:hover:bg-slate-800 active:scale-[0.98]'
              }`}
            >
              {vaultRefreshing ? (
                <>
                  <span className="absolute inset-0 bg-brand-500/10 animate-pulse pointer-events-none" aria-hidden="true" />
                  <span className="absolute bottom-0 left-0 h-0.5 w-full bg-brand-500/30 overflow-hidden" aria-hidden="true">
                    <span className="block h-full w-full bg-brand-600 animate-pulse" />
                  </span>
                  <LoaderCircle className="relative z-10 h-3.5 w-3.5 animate-spin text-brand-600 dark:text-brand-400" />
                  <span className="relative z-10">Checking Vault...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="relative z-10 h-3.5 w-3.5 text-brand-600 dark:text-brand-400 group-hover:rotate-180 transition-transform duration-500" />
                  <span className="relative z-10">Re-check Vault</span>
                </>
              )}
            </button>

            {vaultSyncError ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-rose-100 px-3.5 py-1.5 text-xs font-bold text-rose-800 shadow-sm dark:bg-rose-950/80 dark:text-rose-300">
                <AlertCircle className="h-3.5 w-3.5" />
                {vaultSyncError}
              </span>
            ) : vaultSyncSuccess ? (
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-100 px-3.5 py-1.5 text-xs font-bold text-emerald-800 shadow-sm dark:bg-emerald-950/80 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Saved to Career Vault!
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void handleSyncToVault()}
                disabled={vaultSyncing || vaultRefreshing}
                aria-busy={vaultSyncing}
                className={`group relative inline-flex items-center gap-1.5 overflow-hidden rounded-xl bg-brand-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm shadow-brand-500/30 transition-all focus:outline-none focus:ring-2 focus:ring-brand-500 ${
                  vaultSyncing
                    ? 'cursor-wait opacity-90'
                    : 'hover:bg-brand-700 active:scale-[0.98]'
                }`}
              >
                {vaultSyncing ? (
                  <>
                    <span className="absolute inset-0 bg-white/20 animate-pulse pointer-events-none" aria-hidden="true" />
                    <span className="absolute bottom-0 left-0 h-0.5 w-full bg-white/30 overflow-hidden" aria-hidden="true">
                      <span className="block h-full w-full bg-white animate-pulse" />
                    </span>
                    <LoaderCircle className="relative z-10 h-3.5 w-3.5 animate-spin" />
                    <span className="relative z-10">Saving to Career Vault...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="relative z-10 h-3.5 w-3.5" />
                    <span className="relative z-10">Save updates to Career Vault</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={handleDismissVaultBanner}
              aria-label="Dismiss Career Vault notice"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/50 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {historyNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="history-transition-notice"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 dark:border-sky-800/70 bg-brand-50/80 dark:bg-sky-950/40 px-3.5 py-2 text-xs text-content-primary shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            {historyNotice.action === 'undone' ? (
              <RotateCcw className="h-3.5 w-3.5 text-brand-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
            ) : (
              <RotateCw className="h-3.5 w-3.5 text-brand-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              <strong className="font-semibold">
                {historyNotice.action === 'undone'
                  ? historyNotice.steps > 1
                    ? `Reverted ${historyNotice.steps} edits`
                    : 'Undone'
                  : 'Redone'}
                :
              </strong>{' '}
              {historyNotice.label}
              {historyNotice.sectionLabel ? ` (${historyNotice.sectionLabel})` : ''}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {historyNotice.action === 'undone' && draftHistory.future.length > 0 && (
              <button
                type="button"
                onClick={handleRedoDraft}
                className="inline-flex items-center gap-1 rounded-md border border-brand-300 dark:border-sky-700 bg-surface px-2 py-0.5 text-xs font-semibold text-brand-700 dark:text-sky-300 hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <RotateCw className="h-3 w-3" aria-hidden="true" />
                <span>Redo</span>
              </button>
            )}
            {historyNotice.action === 'redone' && draftHistory.past.length > 0 && (
              <button
                type="button"
                onClick={handleUndoDraft}
                className="inline-flex items-center gap-1 rounded-md border border-brand-300 dark:border-sky-700 bg-surface px-2 py-0.5 text-xs font-semibold text-brand-700 dark:text-sky-300 hover:bg-surface-hover transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                <span>Undo</span>
              </button>
            )}
            <button
              type="button"
              aria-label="Dismiss edit history notice"
              onClick={() => setHistoryNotice(null)}
              className="rounded p-0.5 text-content-muted hover:bg-surface-hover hover:text-content-primary transition-colors cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {savedScoreSyncNotice && (
        <div
          role="status"
          aria-live="polite"
          data-testid="saved-score-sync-notice"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300/80 dark:border-emerald-800/70 bg-emerald-50/90 dark:bg-emerald-950/40 px-3.5 py-2 text-xs text-emerald-950 dark:text-emerald-100 shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Resume saved.</strong>{' '}
              {savedScoreSyncNotice.newlyMatchedKeywords.length > 0
                ? `Added ${savedScoreSyncNotice.newlyMatchedKeywords.length} JD skill${savedScoreSyncNotice.newlyMatchedKeywords.length === 1 ? '' : 's'} (${savedScoreSyncNotice.newlyMatchedKeywords.slice(0, 4).join(', ')}) since your last analysis (${savedScoreSyncNotice.analyzedAtsScore}% ATS fit). Re-analyze to get an updated AI score.`
                : `Draft updated since your last analysis (${savedScoreSyncNotice.analyzedAtsScore}% ATS fit). Re-analyze to get an updated AI score.`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSavedScoreSyncNotice(null)
                setTailoringOpen(true)
              }}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors cursor-pointer"
            >
              <span>Re-analyze</span>
            </button>
            <Link
              to={`/report/${savedScoreSyncNotice.reportId}`}
              className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-700 bg-surface px-2 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 hover:bg-surface-hover transition-colors"
            >
              <span>View report</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
            <button
              type="button"
              aria-label="Dismiss saved score notice"
              onClick={() => setSavedScoreSyncNotice(null)}
              className="rounded p-0.5 text-emerald-700/80 dark:text-emerald-300/80 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {vaultBannerNotice && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs text-emerald-800 dark:text-emerald-200" role="status">
          <div className="flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="font-medium">{vaultBannerNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setVaultBannerNotice(null)}
            className="text-xs text-emerald-700 dark:text-emerald-300 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {pendingVaultSyncBullets.length > 0 && (
        <div
          role="region"
          aria-label="Sync new quantified bullets to Career Vault"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand-200 dark:border-sky-800/70 bg-brand-50/70 dark:bg-sky-950/35 px-3.5 py-2 text-xs text-content-primary"
        >
          <div className="flex items-center gap-2">
            <Archive className="h-3.5 w-3.5 text-brand-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold">
                {pendingVaultSyncBullets.length} new quantified bullet{pendingVaultSyncBullets.length === 1 ? '' : 's'}
              </strong>{' '}
              not in your Career Vault yet. Save them so future AI rewrites can reuse your latest numbers.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={syncingNewBullets}
              onClick={() => void handleSyncPendingBulletsToVault()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-brand-700 transition-colors cursor-pointer disabled:opacity-50"
            >
              {syncingNewBullets ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{syncingNewBullets ? 'Syncing...' : 'Sync to Career Vault'}</span>
            </button>
            <button
              type="button"
              onClick={() => setPendingVaultSyncBullets([])}
              className="text-xs font-medium text-content-muted hover:text-content-primary cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {guestMode && !user && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border-theme bg-surface px-3.5 py-2 text-xs text-content-secondary shadow-xs" role="note">
          <div className="flex items-center gap-2">
            <Lock className="h-3.5 w-3.5 text-brand-600 dark:text-brand-400 shrink-0" aria-hidden="true" />
            <span>Keep this page open until you save or download your resume. Downloading is free; sign in to save a copy to your account.</span>
          </div>
          <button
            type="button"
            onClick={() => signIn(location.pathname + location.search)}
            className="shrink-0 font-semibold text-brand-600 dark:text-brand-400 hover:underline cursor-pointer"
          >
            Sign in
          </button>
        </div>
      )}

      {error && <p className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2 text-xs text-rose-800 dark:text-rose-200" role="alert">{error}</p>}
      {downloaded === 'earlier' && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200" role="status">
          <span>An earlier version was downloaded. Download again to include your latest changes.</span>
          <button
            type="button"
            onClick={() => void download()}
            className="shrink-0 font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer"
          >
            Download again
          </button>
        </div>
      )}
      {downloaded === 'current' && dirty && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2 text-xs text-emerald-900 dark:text-emerald-200">
          <span>PDF downloaded. Save this version to your account?</span>
          <button type="button" disabled={saveStatus === 'saving'} onClick={handleOpenSaveModal} className="font-semibold text-emerald-800 dark:text-emerald-300 hover:underline cursor-pointer">Save this version</button>
        </div>
      )}
      {tailoringOpen && (
        <JobTailoringModal
          loading={guidanceLoading}
          guidance={guidance}
          error={guidanceError}
          urlFallback={guidanceUrlFallback}
          onClearUrlFallback={() => setGuidanceUrlFallback(null)}
          initialJdText={activeJobDescription}
          initialJdUrl={activeJobUrl}
          sectionSuggestions={guidanceSections}
          onAnalyze={(source) => void analyzeJob(source)}
          onEditSection={editGuidanceSection}
          onClose={() => setTailoringOpen(false)}
        />
      )}
      {reviewOpen && (
        <ResumeReviewModal
          loading={reviewLoading}
          review={review}
          error={reviewError}
          vaultUpgrade={vaultUpgrade}
          vaultLoading={vaultUpgradeLoading}
          vaultError={vaultUpgradeError}
          activeDraft={draft}
          onApplyDraft={(updatedDraft, message) => {
            if (!draft) return
            changeDraft(updatedDraft, { label: message, isAi: true })
            setVaultBannerNotice(message)
            window.setTimeout(() => setVaultBannerNotice(null), 6000)
          }}
          onOpenVault={() => {
            setReviewOpen(false)
            setCareerVaultOpen(true)
          }}
          onReview={() => void reviewResume()}
          onEditSection={editReviewSection}
          onClose={() => setReviewOpen(false)}
        />
      )}
      {coverLetterOpen && (
        <CoverLetterModal
          loading={coverLetterLoading}
          letter={coverLetter}
          error={coverLetterError}
          urlFallback={coverLetterUrlFallback}
          onClearUrlFallback={() => setCoverLetterUrlFallback(null)}
          initialJdText={activeJobDescription}
          initialJdUrl={activeJobUrl}
          targetLabel={activeTargetLabel}
          onGenerate={(options) => void generateCoverLetterFor(options)}
          onSave={saveCoverLetterFor}
          onClose={() => setCoverLetterOpen(false)}
        />
      )}
      {careerVaultOpen && (
        <CareerVaultModal
          open={careerVaultOpen}
          onClose={() => {
            setCareerVaultOpen(false)
            if (user && !guestMode) {
              Promise.resolve(getCareerVault())
                .then((res) => {
                  if (res && typeof res.raw_content === 'string') setVaultRawContent(res.raw_content)
                })
                .catch(() => {})
            }
          }}
          onBulletEnriched={(original, enriched) => {
            if (!draft) return
            const normTarget = original.trim().toLowerCase()
            const next = structuredClone(draft)
            let updatedAny = false
            for (const exp of next.experience ?? []) {
              for (const bullet of exp.bullets ?? []) {
                if (bullet.text.trim().toLowerCase() === normTarget) {
                  bullet.text = enriched
                  updatedAny = true
                }
              }
            }
            for (const proj of next.projects ?? []) {
              for (const bullet of proj.bullets ?? []) {
                if (bullet.text.trim().toLowerCase() === normTarget) {
                  bullet.text = enriched
                  updatedAny = true
                }
              }
            }
            for (const ach of next.achievements ?? []) {
              if (ach.text.trim().toLowerCase() === normTarget) {
                ach.text = enriched
                updatedAny = true
              }
            }
            if (updatedAny) {
              changeDraft(next, { label: 'Synced enriched Vault metric bullet', isAi: true })
              setVaultBannerNotice('Updated your Career Vault and synced the metric-backed bullet to your resume.')
              window.setTimeout(() => setVaultBannerNotice(null), 5000)
            }
          }}
          onUpgradeWithVault={() => {
            setCareerVaultOpen(false)
            openReviewAndUpgrade(true)
          }}
        />
      )}
      {draft && (
        <CareerVaultDrawer
          open={vaultDrawerOpen}
          activeTab={activeTab}
          document={draft}
          onInsertSnippet={handleInsertVaultSnippet}
          onOpenFullVault={() => setCareerVaultOpen(true)}
          onOpenVaultUpgrade={() => requireAuthForAction('review', () => openReviewAndUpgrade(true))}
          onClose={() => setVaultDrawerOpen(false)}
        />
      )}
      {saveModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-resume-dialog-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && saveStatus !== 'saving') setSaveModalOpen(false)
          }}
        >
          <div className="animate-modal-in w-full max-w-md overscroll-contain rounded-2xl border border-border-theme bg-surface p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="save-resume-dialog-title" className="text-lg font-bold text-content-primary">
                  {saveAsCopy ? 'Save tailored copy' : 'Name your resume'}
                </h2>
                <p className="mt-1 text-xs text-content-muted">
                  {saveAsCopy
                    ? 'Creates a separate copy in your account and leaves your current resume untouched.'
                    : 'Give this resume a memorable name to easily identify it in your account.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSaveModalOpen(false)}
                disabled={saveStatus === 'saving'}
                aria-label="Close modal"
                className="grid h-8 w-8 place-items-center rounded-xl text-content-muted hover:bg-surface-subtle hover:text-content-primary transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.93] disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                void handleConfirmSave(saveModalNameDraft, saveAsCopy)
              }}
              className="mt-4 space-y-4"
            >
              {!guestMode && Boolean(user) && Boolean(id) && (
                <div
                  role="group"
                  aria-label="Save destination"
                  className="grid grid-cols-2 gap-1 rounded-xl border border-border-theme bg-surface-subtle p-1 text-xs"
                >
                  <button
                    type="button"
                    aria-pressed={!saveAsCopy}
                    disabled={saveStatus === 'saving'}
                    onClick={() => {
                      setSaveAsCopy(false)
                      setSaveModalNameDraft(defaultResumeName(false))
                      setSaveModalError(null)
                    }}
                    className={`rounded-lg px-2.5 py-1.5 font-semibold transition-all cursor-pointer ${
                      !saveAsCopy
                        ? 'bg-surface text-content-primary shadow-xs'
                        : 'text-content-muted hover:text-content-primary'
                    }`}
                  >
                    Update current
                  </button>
                  <button
                    type="button"
                    aria-pressed={saveAsCopy}
                    disabled={saveStatus === 'saving'}
                    onClick={() => {
                      setSaveAsCopy(true)
                      setSaveModalNameDraft(defaultResumeName(true))
                      setSaveModalError(null)
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 font-semibold transition-all cursor-pointer ${
                      saveAsCopy
                        ? 'bg-surface text-content-primary shadow-xs'
                        : 'text-content-muted hover:text-content-primary'
                    }`}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save as new copy</span>
                  </button>
                </div>
              )}

              <div>
                <label htmlFor="save-modal-resume-name-input" className="block text-xs font-semibold uppercase tracking-wider text-content-secondary mb-1.5">
                  Resume name
                </label>
                <input
                  id="save-modal-resume-name-input"
                  type="text"
                  value={saveModalNameDraft}
                  onChange={(e) => {
                    setSaveModalNameDraft(e.target.value)
                    if (saveModalError) setSaveModalError(null)
                  }}
                  maxLength={120}
                  disabled={saveStatus === 'saving'}
                  autoFocus
                  className="w-full rounded-xl border border-border-theme bg-surface px-3.5 py-2 text-sm text-content-primary shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                />
                {saveModalError && (
                  <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
                    {saveModalError}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSaveModalOpen(false)}
                  disabled={saveStatus === 'saving'}
                  className="journey-btn-secondary !min-h-9 !py-1.5 !px-3 text-xs sm:text-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saveStatus === 'saving'}
                  className="journey-btn-primary !min-h-9 !py-1.5 !px-3 text-xs sm:text-sm"
                >
                  {saveStatus === 'saving' ? 'Saving...' : saveAsCopy ? 'Save new copy' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="editor-view-switch shrink-0" role="group" aria-label="Editor view">
        {(['edit', 'preview'] as const).map((view) => (
          <button key={view} type="button" aria-pressed={mobileView === view} aria-controls={`resume-${view}-pane`} onClick={() => setMobileView(view)} className="journey-tab flex-1">
            {view === 'edit' ? 'Edit resume' : 'PDF preview'}
          </button>
        ))}
      </div>

      <div
        ref={splitContainerRef}
        data-testid="resume-editor-columns"
        data-resizing={resizingSplit ? 'true' : undefined}
        className="editor-layout flex-1 min-h-0"
        style={{
          ['--editor-preview-fr' as string]: `${splitRatio}fr`,
          ['--editor-edit-fr' as string]: `${Number((1 - splitRatio).toFixed(3))}fr`,
        } as CSSProperties}
      >
        <div id="resume-preview-pane" ref={previewPaneRef} role="group" aria-label="PDF preview pane" tabIndex={-1} data-testid="resume-preview-pane" data-active={mobileView === 'preview'} className="editor-preview-pane journey-focus-target scroll-mt-24 rounded-2xl">
          <ResumePreview
            url={previewUrl}
            status={previewStatus}
            pageCount={pageCount}
            warning={previewWarning}
            error={previewError}
            onRetry={() => setPreviewNonce((value) => value + 1)}
            document={draft}
            presentation={editor.presentation}
            canvasActions={canvasActions}
            aiHighlights={canvasAiHighlights}
            activeSectionId={activeTab}
            onAiTrimOnePage={() => void handleRunAiTrim()}
            aiTrimLoading={trimLoading}
            trimBanner={(() => {
              const activeTrimSuggestions = canvasAiHighlights
                ? Array.from(canvasAiHighlights.byBulletId.values()).filter((item) => item.source === 'trim')
                : []
              const activeDuplicates = trimResult?.duplicates ?? []
              if ((activeDuplicates.length > 0 || activeTrimSuggestions.length > 0) && trimResult) {
                const dupLinesSaved = Number(
                  activeDuplicates.reduce((acc, item) => acc + item.estimated_lines_saved, 0).toFixed(1),
                )
                const linesSaved = Number(
                  activeTrimSuggestions
                    .reduce((acc, item) => acc + (item.linesSaved ?? 0), 0)
                    .toFixed(1),
                )
                return (
                  <div className="flex flex-col shrink-0">
                    {activeDuplicates.length > 0 && (
                      <div
                        role="region"
                        aria-label="Duplicate bullets found"
                        className="flex flex-col gap-2 border-b border-rose-200 dark:border-rose-800/70 bg-rose-50/90 dark:bg-rose-950/45 px-3.5 py-2.5 text-xs text-rose-950 dark:text-rose-100"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <Copy className="h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                              <span>
                                Found {activeDuplicates.length} duplicate bullet{activeDuplicates.length === 1 ? '' : 's'}
                                {dupLinesSaved > 0 ? ` (~${dupLinesSaved} lines saved)` : ''}
                              </span>
                            </span>
                            <p className="mt-0.5 text-[11px] text-rose-800/90 dark:text-rose-200/85">
                              Remove repeats first. Your resume may fit on 1 page without shortening any wording.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleRemoveDuplicateBullets()}
                              className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                Remove {activeDuplicates.length} duplicate{activeDuplicates.length === 1 ? '' : 's'}
                              </span>
                            </button>
                            {trimResult.skipped_llm_for_duplicates && activeTrimSuggestions.length === 0 && (
                              <button
                                type="button"
                                disabled={trimLoading}
                                onClick={() => void handleRunAiTrim({ includeLlmWhenDuplicates: true })}
                                className="rounded-lg border border-rose-300 dark:border-rose-700 bg-surface px-2 py-1 text-xs font-medium text-content-primary hover:bg-surface-hover disabled:opacity-50 cursor-pointer"
                              >
                                Trim long bullets anyway
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label="Dismiss duplicate bullets"
                              onClick={() =>
                                setTrimResult((current) =>
                                  current && current.proposals.length > 0
                                    ? { ...current, duplicates: [], duplicate_lines_saved: 0 }
                                    : null,
                                )
                              }
                              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-rose-800/80 hover:bg-rose-100 dark:text-rose-200 dark:hover:bg-rose-900/50 cursor-pointer"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                        <ul className="grid gap-1 max-h-36 overflow-y-auto pr-0.5">
                          {activeDuplicates.map((dup) => {
                            const pct = Math.round(dup.similarity * 100)
                            return (
                              <li
                                key={dup.bullet_id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-rose-200/80 dark:border-rose-800/60 bg-surface/90 px-2.5 py-1.5"
                              >
                                <button
                                  type="button"
                                  onClick={() => handleInspectDuplicateBullet(dup)}
                                  title="Jump to this duplicate bullet in the editor"
                                  className="min-w-0 flex-1 text-left cursor-pointer group"
                                >
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="rounded bg-rose-100 dark:bg-rose-900/60 px-1.5 py-0.2 text-[10px] font-semibold text-rose-700 dark:text-rose-200">
                                      {dup.match_type === 'exact' ? 'Exact duplicate' : `${pct}% match`}
                                    </span>
                                    <span className="text-[11px] font-medium text-content-secondary">
                                      {dup.entry_title || formatHistorySectionLabel(dup.section, draft)}
                                    </span>
                                    <span className="text-[10px] text-content-muted">
                                      (~{dup.estimated_lines_saved}L)
                                    </span>
                                  </div>
                                  <p className="mt-0.5 truncate text-[11px] text-content-primary group-hover:underline">
                                    {dup.text}
                                  </p>
                                </button>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveDuplicateBullets([dup.bullet_id])}
                                    className="rounded-md border border-rose-300 dark:border-rose-700 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 cursor-pointer"
                                  >
                                    Remove
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDismissDuplicateProposal(dup.bullet_id)}
                                    className="rounded-md px-1.5 py-0.5 text-[11px] font-medium text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
                                  >
                                    Keep
                                  </button>
                                </div>
                              </li>
                            )
                          })}
                        </ul>
                      </div>
                    )}
                    {activeTrimSuggestions.length > 0 && (
                      <div
                        role="region"
                        aria-label="AI trim summary"
                        className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200 dark:border-amber-800/70 bg-amber-50/90 dark:bg-amber-950/50 px-3.5 py-2 text-xs text-amber-950 dark:text-amber-100"
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Scissors className="h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                          <span>
                            AI Trim ready for {activeTrimSuggestions.length} long bullet{activeTrimSuggestions.length === 1 ? '' : 's'}
                            {linesSaved > 0 ? ` (~${linesSaved} lines saved, metrics kept)` : ' (metrics kept)'}
                          </span>
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={handleApplyAllTrims}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Apply all ({activeTrimSuggestions.length})</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleJumpToNextAiSuggestion}
                            className="rounded-lg border border-amber-300 dark:border-amber-700 bg-surface px-2 py-1 text-xs font-medium text-content-primary hover:bg-surface-hover cursor-pointer"
                          >
                            Review inline
                          </button>
                          <button
                            type="button"
                            aria-label="Dismiss AI trim proposals"
                            onClick={() =>
                              setTrimResult((current) =>
                                current && (current.duplicates?.length ?? 0) > 0
                                  ? { ...current, proposals: [] }
                                  : null,
                              )
                            }
                            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-amber-800/80 hover:bg-amber-100 dark:text-amber-200 dark:hover:bg-amber-900/50 cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              }
              if (trimNotice) {
                return (
                  <div
                    role="status"
                    className="flex items-center justify-between gap-2 border-b border-border-theme bg-surface-subtle px-3.5 py-2 text-xs text-content-secondary shrink-0"
                  >
                    <span>{trimNotice}</span>
                    <button
                      type="button"
                      aria-label="Dismiss AI trim notice"
                      onClick={() => setTrimNotice(null)}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )
              }
              return null
            })()}
            designRail={
              templateGalleryEnabled && editor.presentation
                ? {
                    presentation: editor.presentation,
                    stylePanelEnabled,
                    onSelectLayout: changeTemplate,
                    onChange: changePresentation,
                    pageCount,
                    canUndo: previousPresentation !== null,
                    onUndo: undoDesignChange,
                    onAiTrimOnePage: () => void handleRunAiTrim(),
                    aiTrimLoading: trimLoading,
                  }
                : undefined
            }
          />
        </div>
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize preview and editor panes"
          aria-valuemin={Math.round(MIN_SPLIT_RATIO * 100)}
          aria-valuemax={Math.round(MAX_SPLIT_RATIO * 100)}
          aria-valuenow={Math.round(splitRatio * 100)}
          tabIndex={0}
          title="Drag to resize panes · Double-click to reset"
          data-testid="editor-split-handle"
          data-dragging={resizingSplit ? 'true' : undefined}
          onPointerDown={handleSplitPointerDown}
          onPointerMove={handleSplitPointerMove}
          onPointerUp={handleSplitPointerUp}
          onPointerCancel={handleSplitPointerUp}
          onDoubleClick={() => updateSplitRatio(DEFAULT_SPLIT_RATIO)}
          onKeyDown={handleSplitKeyDown}
          className="editor-split-handle group relative items-center justify-center cursor-col-resize select-none touch-none focus-visible:outline-none"
        >
          <span
            aria-hidden="true"
            className={`h-12 w-1 rounded-full transition-colors ${
              resizingSplit
                ? 'bg-brand-600 dark:bg-sky-400'
                : 'bg-slate-300/90 group-hover:bg-brand-500 group-focus-visible:bg-brand-600 dark:bg-zinc-700 dark:group-hover:bg-sky-400'
            }`}
          />
        </div>
        <fieldset id="resume-edit-pane" data-testid="resume-edit-pane" data-active={mobileView === 'edit'} className="editor-edit-pane">
          <div className="sticky top-0 z-10 min-w-0 bg-page pb-2 pt-0.5 transition-colors">
            <div className="overflow-hidden rounded-xl border border-border-theme bg-surface shadow-sm">
              <div className="flex min-h-11 items-center gap-1.5 p-1.5">
                <nav
                  ref={tabNavRef}
                  className="no-scrollbar flex flex-1 min-w-0 flex-nowrap items-center gap-1 overflow-x-auto"
                  aria-label="Resume sections"
                >
                  {tabs.map((tab) => {
                    const suggestionCount = (tab.id in sectionSuggestionCounts)
                      ? sectionSuggestionCounts[tab.id as BuiltInEditorTab] ?? 0
                      : 0
                    const isComplete = isSectionComplete(draft, tab.id)
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        aria-label={suggestionCount > 0 ? `${tab.label}, ${suggestionCount} suggestion${suggestionCount === 1 ? '' : 's'}` : tab.label}
                        title={
                          suggestionCount > 0
                            ? `${tab.label} · ${suggestionCount} suggestion${suggestionCount === 1 ? '' : 's'}${isComplete ? ' · Completed' : ''}`
                            : isComplete
                              ? `${tab.label} · Completed`
                              : undefined
                        }
                        aria-current={activeTab === tab.id ? 'step' : undefined}
                        onClick={() => selectSection(tab.id)}
                        className="journey-tab !min-h-8 !px-2.5 !py-1 !text-xs inline-flex shrink-0 items-center gap-1"
                      >
                        <span>{tab.label}</span>
                        {isComplete && (
                          <span
                            data-testid={`section-complete-${tab.id}`}
                            aria-hidden="true"
                            className="inline-flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0"
                          >
                            <Check className="h-3 w-3 stroke-[2.5]" />
                          </span>
                        )}
                        {suggestionCount > 0 && (
                          <span aria-hidden="true" className="rounded-full bg-amber-100 dark:bg-amber-900/60 px-1.5 py-0.5 text-xs font-semibold text-amber-900 dark:text-amber-200">{suggestionCount}</span>
                        )}
                      </button>
                    )
                  })}
                  {flexibleControlsEnabled && (
                    <button
                      type="button"
                      onClick={addCustomSection}
                      className="journey-tab !min-h-8 !px-2.5 !py-1 !text-xs inline-flex items-center gap-1 text-brand-600 dark:text-brand-400 hover:text-brand-700 dark:hover:text-brand-300 font-medium whitespace-nowrap cursor-pointer shrink-0"
                      title="Add a new custom section"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Add section</span>
                    </button>
                  )}
                </nav>
                <div className="flex shrink-0 items-center border-l border-border-theme pl-1.5">
                  <button
                    type="button"
                    aria-label="Writing tip"
                    title="Writing tip"
                    aria-expanded={sectionTipOpen}
                    aria-controls={sectionTipId}
                    onClick={() => setSectionTipOpen((current) => !current)}
                    className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 cursor-pointer ${
                      sectionTipOpen
                        ? 'border-brand-300 bg-brand-50 text-brand-700 dark:border-sky-500/40 dark:bg-sky-950/50 dark:text-sky-300'
                        : 'border-border-theme bg-surface-subtle text-content-muted hover:text-content-primary'
                    }`}
                  >
                    <HelpCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div
                role="progressbar"
                aria-valuenow={activeTabIndex + 1}
                aria-valuemin={1}
                aria-valuemax={tabs.length}
                aria-label="Resume completion progress"
                className="h-0.5 w-full overflow-hidden bg-slate-200/70 dark:bg-slate-800"
              >
                <div
                  className="h-full bg-brand-600 dark:bg-sky-400 transition-all duration-300 ease-out motion-reduce:transition-none"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>
          </div>
          <div ref={editPanelRef} role="region" aria-label={`${tabs[activeTabIndex]?.label ?? 'Resume'} details`} tabIndex={-1} className="card journey-panel journey-focus-target grid grid-cols-1 min-w-0 scroll-mt-24 gap-4">
            {sectionTipOpen && (
              <div
                id={sectionTipId}
                role="note"
                aria-label="Section writing tip"
                className="rounded-xl border border-border-theme bg-surface-subtle/80 p-3.5 text-xs leading-5 text-content-secondary space-y-1.5"
              >
                <p>{activeGuidance.description}</p>
                <p className="text-content-muted">
                  <strong className="font-semibold text-content-primary">Example:</strong> {activeGuidance.example}
                </p>
              </div>
            )}
            {activeTab === 'sections' ? (
              <FlexibleSectionsEditor
                document={draft}
                onChange={changeDraft}
                onSelectTab={selectSection}
                onAddCustomSection={addCustomSection}
              />
            ) : isCustomSection ? (
              <CustomSectionEditor
                sectionId={activeTab}
                document={draft}
                onChange={changeDraft}
                onDelete={deleteCustomSection}
                highlightTarget={highlightTarget}
                onOpenVaultDrawer={() => requireAuthForAction('career-vault', () => setVaultDrawerOpen(true))}
                onRewriteBullet={handleInlineRewriteBullet}
                onSaveBulletToVault={handleSaveBulletToVault}
                vaultRawContent={vaultRawContent}
                hasActiveJd={Boolean(activeJobDescription || activeJobUrl || guidance)}
                onClearHighlight={() => {
                  setHighlightTarget(null)
                  try {
                    handoffStorage.removeItem('highlight')
                  } catch {}
                }}
              />
            ) : (
              <ResumeSectionEditor
                activeTab={activeTab as BuiltInEditorTab}
                document={draft}
                onChange={changeDraft}
                guidance={guidance}
                review={review}
                flexible={flexibleControlsEnabled}
                highlightTarget={highlightTarget}
                aiHighlights={canvasAiHighlights}
                onApplyBulletSuggestion={handleCanvasApplyBulletSuggestion}
                onDismissAiSuggestion={handleCanvasDismissAiSuggestion}
                onAddMissingSkill={handleCanvasAddMissingSkill}
                onApplyVaultAddition={handleApplyVaultAddition}
                onOpenVaultDrawer={() => requireAuthForAction('career-vault', () => setVaultDrawerOpen(true))}
                onRewriteBullet={handleInlineRewriteBullet}
                onDraftSummary={handleInlineDraftSummary}
                onSuggestSkills={handleSuggestSkills}
                onApplyAiDraft={(next, label) => changeDraft(next, { label, isAi: true })}
                onSaveBulletToVault={handleSaveBulletToVault}
                vaultRawContent={vaultRawContent}
                hasActiveJd={Boolean(activeJobDescription || activeJobUrl || guidance)}
                onClearHighlight={() => {
                  setHighlightTarget(null)
                  try {
                    handoffStorage.removeItem('highlight')
                  } catch {}
                }}
              />
            )}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-theme pt-3">
              {previousTab ? (
                <button
                  type="button"
                  className="journey-btn-secondary !min-h-9 !py-1.5 !px-3 inline-flex items-center gap-1.5 text-xs font-medium"
                  onClick={() => selectSection(previousTab.id)}
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous: {previousTab.label}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="journey-btn-quiet !min-h-9 !py-1.5 !px-3 opacity-40 cursor-not-allowed inline-flex items-center gap-1.5 text-xs font-medium"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>
              )}

              <div className="text-[11px] font-medium text-content-muted hidden sm:flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-brand-500" aria-hidden="true" />
                <span>Step {activeTabIndex + 1} of {tabs.length} · {tabs[activeTabIndex]?.label}</span>
                <span className="font-semibold tabular-nums text-brand-600 dark:text-sky-400">{progressPercent}%</span>
                <span aria-hidden="true">·</span>
                <kbd className="rounded border border-border-theme bg-surface-subtle px-1.5 py-0.5 font-mono text-[10px] text-content-secondary">
                  Cmd/Ctrl + [ or ]
                </kbd>
              </div>

              {nextTab ? (
                <button
                  type="button"
                  className="journey-btn-primary !min-h-9 !py-1.5 !px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold shadow-sm shadow-brand-500/20"
                  onClick={() => selectSection(nextTab.id)}
                >
                  <span>Next: {nextTab.label}</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  className="journey-btn-primary !min-h-9 !py-1.5 !px-3.5 inline-flex items-center gap-1.5 text-xs font-semibold shadow-sm shadow-brand-500/20"
                  onClick={reviewPreview}
                >
                  <span>Review PDF</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </fieldset>
      </div>
    </div>
  )
}

function pendingHandoffMatches(pathname: string): boolean {
  const storedPath = sessionStorage.getItem('resumeEditor_pendingPath')
  return !storedPath || storedPath === pathname
}

function readPendingEditorDraft(pathname: string) {
  if (!hasPendingEditorHandoff(pathname)) return null
  const value = sessionStorage.getItem('resumeEditor_pendingDraft')
  if (!value) return null
  const restored = synchronizeResumeSectionOrder(JSON.parse(value) as StructuredResume)
  prepareResumeForPreview(restored)
  const decisionsValue = sessionStorage.getItem('resumeEditor_pendingDecisions')
  const restoredDecisions = decisionsValue ? JSON.parse(decisionsValue) as ResumeProposalDecision[] : []
  if (!Array.isArray(restoredDecisions)) throw new TypeError('Invalid resume decisions.')
  return { document: restored, decisions: restoredDecisions }
}

function hasPendingEditorHandoff(pathname: string): boolean {
  return pendingHandoffMatches(pathname)
    && Boolean(sessionStorage.getItem('resumeEditor_pendingAction'))
    && Boolean(sessionStorage.getItem('resumeEditor_pendingDraft'))
}

function clearPendingEditorHandoff() {
  for (const key of ['resumeEditor_pendingDraft', 'resumeEditor_pendingDecisions', 'resumeEditor_pendingAction', 'resumeEditor_pendingPath']) {
    sessionStorage.removeItem(key)
  }
}

function signature(
  document: StructuredResume,
  decisions: ResumeProposalDecision[],
  presentation?: ResumePresentation | null,
): string {
  return JSON.stringify(canonicalize({ document, decisions, presentation: presentation ?? null }))
}

function documentSignature(document: StructuredResume): string {
  return JSON.stringify(canonicalize(document))
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    )
  }
  return value
}

function StatePanel({ title, body, children }: { title: string; body: string; children: React.ReactNode }) {
  return <section className="mx-auto max-w-lg py-16 text-center"><h1 className="text-2xl font-semibold text-slate-900 dark:text-white">{title}</h1><p className="mt-3 text-slate-600 dark:text-slate-300">{body}</p>{children}</section>
}

function GuestStartPanel({ onReady }: { onReady: (created: GuestResumeDocument) => void }) {
  const { signIn } = useAuth()
  const [method, setMethod] = useState<'vault' | 'upload' | 'scratch' | null>(null)
  const [fullName, setFullName] = useState('')
  const [working, setWorking] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)

  async function startFromScratch() {
    const candidateName = fullName.trim()
    if (!candidateName || working) return
    setWorking(true)
    setStartError(null)
    try {
      onReady(await createGuestResume(candidateName))
    } catch (caught) {
      setStartError(caught instanceof Error ? caught.message : 'Could not create this resume.')
    } finally {
      setWorking(false)
    }
  }

  return (
    <div className="flex-1 flex flex-col justify-center py-4">
      <section className="mx-auto w-full max-w-5xl">
        <div>
          <Link to="/resume-editor" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 hover:text-brand-800 transition-colors dark:text-brand-400 dark:hover:text-brand-300">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My resumes
          </Link>
        </div>

        <header className="mt-2 mb-6">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">Build and download a resume</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Begin with a guided blank resume and download the finished PDF for free without signing in.
            Sign in to import an existing file with AI, save drafts, or generate from your Career Vault.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-3" role="group" aria-label="Resume starting method">
          <button
            type="button"
            aria-pressed={method === 'vault'}
            onClick={() => { setMethod('vault'); setStartError(null) }}
            className={`group min-h-32 rounded-2xl border p-5 text-left transition-colors shadow-xs ${method === 'vault' ? 'border-brand-500 bg-brand-50/80 dark:border-brand-500 dark:bg-brand-950/40' : 'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-200 ${method === 'vault' ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-600 dark:bg-slate-800 dark:text-brand-400'}`}>
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${method === 'vault' ? 'border-brand-200 bg-white/90 text-brand-700 dark:border-brand-800 dark:bg-slate-900 dark:text-brand-300' : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                <Lock className="h-3 w-3" aria-hidden="true" /> Sign in
              </span>
            </div>
            <span className="mt-4 block text-base font-bold text-slate-900 dark:text-white">Generate from Career Vault</span>
            <span className="mt-1 block text-xs leading-relaxed text-slate-600 dark:text-slate-300">Synthesize a tailored resume directly from your career notes and a job link.</span>
          </button>

          <button
            type="button"
            aria-pressed={method === 'upload'}
            onClick={() => { setMethod('upload'); setStartError(null) }}
            className={`group min-h-32 rounded-2xl border p-5 text-left transition-colors shadow-xs ${method === 'upload' ? 'border-brand-500 bg-brand-50/80 dark:border-brand-500 dark:bg-brand-950/40' : 'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'}`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-200 ${method === 'upload' ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-600 dark:bg-slate-800 dark:text-brand-400'}`}>
                <Upload className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${method === 'upload' ? 'border-brand-200 bg-white/90 text-brand-700 dark:border-brand-800 dark:bg-slate-900 dark:text-brand-300' : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'}`}>
                <Lock className="h-3 w-3" aria-hidden="true" /> Sign in
              </span>
            </div>
            <span className="mt-4 block text-base font-bold text-slate-900 dark:text-white">Use an existing resume</span>
            <span className="mt-1 block text-xs leading-relaxed text-slate-600 dark:text-slate-300">Sign in to import a PDF or DOCX with AI parsing and edit it in your workspace.</span>
          </button>

          <button
            type="button"
            aria-pressed={method === 'scratch'}
            onClick={() => { setMethod('scratch'); setStartError(null) }}
            className={`group min-h-32 rounded-2xl border p-5 text-left transition-colors shadow-xs ${method === 'scratch' ? 'border-brand-500 bg-brand-50/80 dark:border-brand-500 dark:bg-brand-950/40' : 'border-slate-200 bg-white hover:border-brand-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'}`}
          >
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-200 ${method === 'scratch' ? 'bg-brand-600 text-white' : 'bg-brand-50 text-brand-600 dark:bg-slate-800 dark:text-brand-400'}`}>
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="mt-4 block text-base font-bold text-slate-900 dark:text-white">Start from scratch</span>
            <span className="mt-1 block text-xs leading-relaxed text-slate-600 dark:text-slate-300">Enter your details and experience one section at a time.</span>
          </button>
        </div>

        {method === 'vault' && (
          <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs">
            <div className="flex items-center gap-2 text-brand-600 dark:text-brand-400 text-xs font-bold uppercase tracking-wider mb-2">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Career Vault Synthesis</span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Sign in to generate with Career Vault</h2>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">
              Career Vault securely stores your master career accomplishments and generates 1-click tailored resumes for any job link. Sign in to your account to access your Career Vault.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => signIn('/resume-editor/new')}
                className="journey-btn-primary"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Sign in to access Career Vault</span>
              </button>
            </div>
          </div>
        )}

        {method === 'upload' && (
          <div className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-xs">
            <div className="flex items-center gap-2 text-brand-600 dark:text-brand-400 text-xs font-bold uppercase tracking-wider mb-2">
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>AI Resume Import</span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Sign in to import an existing resume</h2>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">
              Uploading a PDF or DOCX uses AI parsing to extract your sections accurately and saves your draft to your account. Sign in to import an existing resume, or start from scratch for free without an account.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => signIn('/resume-editor/new')}
                className="journey-btn-primary"
              >
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Sign in to import resume</span>
              </button>
              <button
                type="button"
                onClick={() => { setMethod('scratch'); setStartError(null) }}
                className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>Start from scratch instead</span>
              </button>
            </div>
          </div>
        )}

        {method === 'scratch' && (
          <form 
            className="mt-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs" 
            onSubmit={(event) => { event.preventDefault(); void startFromScratch() }}
          >
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Start with your name</h2>
            <p className="mt-1 text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300 max-w-2xl">Use the name you want employers to see. You will add the rest one section at a time.</p>
            <label className="mt-4 block max-w-md">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">Full name</span>
              <input
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                value={fullName}
                maxLength={200}
                autoComplete="name"
                placeholder="E.g. Jane Doe"
                required
                onChange={(event) => setFullName(event.target.value)}
              />
            </label>
            {startError && <p className="mt-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 p-2.5 text-xs font-medium text-rose-700 dark:text-rose-300" role="alert">{startError}</p>}
            <button
              type="submit"
              disabled={!fullName.trim() || working}
              aria-busy={working}
              className="journey-btn-primary mt-4"
            >
              {working ? (
                <>
                  <LoaderCircle className="h-4 w-4 animate-spin" />
                  <span>Creating resume...</span>
                </>
              ) : (
                <span>Create resume and continue</span>
              )}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}