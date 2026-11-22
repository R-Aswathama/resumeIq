import { useEffect, useId, useRef, useState } from 'react'
import { Archive, ArrowDown, ArrowUp, Bold, BookmarkPlus, Check, ChevronDown, Copy, Lightbulb, LoaderCircle, Plus, RefreshCw, Sparkles, Trash2, Wand2, X } from 'lucide-react'
import type { BuiltInEditorTab } from './types'
import type {
  StructuredResume,
  StructuredResumeBullet,
  AnalysisResult,
  ResumeReview,
  ResumeAddition,
  BulletImprovement,
  InlineBulletRewriteAction,
  InlineBulletRewriteResponse,
  InlineSummaryDraftResponse,
  InlineSummaryTone,
  MetricPrompt,
  SuggestSkillsResponse,
  SuggestedVaultSkill,
  VaultAddition,
  VaultAppendItem,
} from '../../types'
import {
  normalizeResumeUrl,
  applyBulletImprovementToResume,
  applyAdditionToResume,
  defaultSectionTitle,
} from './resumeDraft'
import { getResumeSectionGuidance, normalizeEvidence } from './resumeGuidance'
import {
  bulletSuggestionKey,
  metricPromptKey,
  missingSkillKey,
  vaultAdditionKey,
  type CanvasAiHighlights,
  type CanvasBulletSuggestion,
} from './canvasAiHighlights'
import {
  BulletAiTrigger,
  InlineBulletRewriteCard,
  type BulletAiRewriteParams,
} from './BulletAiPopover'
import { analyzeBulletCoach } from './bulletCoach'
import { isBulletInVault } from './vaultSyncUtils'
import SuggestionQualityNotice from '../SuggestionQualityNotice'

export interface HighlightTarget {
  section: string
  entryId?: string
  bulletId?: string
  snippet?: string
  focusField?: boolean
  tone?: 'applied' | 'edit'
  nonce?: number
}

function escapeAttrValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value)
  }
  return value.replace(/["\\]/g, '\\$&')
}

export function useEditorHighlightTarget(
  highlightTarget: HighlightTarget | null | undefined,
  activeSection: string,
  onClearHighlight?: () => void,
) {
  const onClearRef = useRef(onClearHighlight)
  onClearRef.current = onClearHighlight

  useEffect(() => {
    if (!highlightTarget) return
    if (highlightTarget.section && highlightTarget.section !== activeSection) return
    const win = typeof globalThis !== 'undefined' ? globalThis.window : undefined
    if (!win) return

    const isEditTone = highlightTarget.tone === 'edit'
    const classes = isEditTone
      ? [
          'ring-2',
          'ring-brand-500',
          'shadow-md',
          'shadow-brand-500/15',
          'bg-brand-50/50',
          'dark:bg-sky-950/35',
        ]
      : [
          'ring-2',
          'ring-emerald-500',
          'shadow-md',
          'shadow-emerald-500/20',
          'bg-emerald-50/60',
          'dark:bg-emerald-950/40',
        ]

    let fadeTimer: number | undefined
    let retryTimer: number | undefined
    let highlightedEl: HTMLElement | null = null

    const run = (allowRetry: boolean) => {
      const doc = win.document
      if (!doc?.querySelector) return
      let targetEl: HTMLElement | null = null
      if (highlightTarget.bulletId) {
        targetEl = doc.querySelector(`[data-bullet-id="${escapeAttrValue(highlightTarget.bulletId)}"]`)
        if (!targetEl && allowRetry) {
          // Entry card may have just expanded from collapsed state in the same commit
          retryTimer = win.setTimeout(() => run(false), 60)
          return
        }
      }
      if (!targetEl && highlightTarget.entryId) {
        targetEl = doc.querySelector(`[data-entry-id="${escapeAttrValue(highlightTarget.entryId)}"]`)
      }
      if (!targetEl && highlightTarget.section) {
        targetEl = doc.querySelector(`[data-section="${escapeAttrValue(highlightTarget.section)}"]`)
      }

      if (targetEl) {
        highlightedEl = targetEl
        const reducedMotion = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
        targetEl.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' })
        targetEl.classList.add(...classes)

        if (highlightTarget.focusField) {
          const focusable = targetEl.matches('input, textarea')
            ? targetEl
            : targetEl.querySelector<HTMLElement>('textarea, input:not([type="hidden"])')
          focusable?.focus?.({ preventScroll: true })
        }

        fadeTimer = win.setTimeout(() => {
          targetEl?.classList.remove(...classes)
          onClearRef.current?.()
        }, isEditTone ? 2200 : 3000)
      }
    }

    let timer: number | undefined
    if (isEditTone) {
      run(true)
    } else {
      timer = win.setTimeout(() => run(true), 150)
    }

    return () => {
      if (timer !== undefined) win.clearTimeout(timer)
      if (retryTimer !== undefined) win.clearTimeout(retryTimer)
      if (fadeTimer !== undefined) win.clearTimeout(fadeTimer)
      highlightedEl?.classList.remove(...classes)
    }
  }, [highlightTarget, activeSection])
}

export function useBulletReveal(
  bullets: StructuredResumeBullet[],
  textareaRefs: { current: Record<string, HTMLTextAreaElement | null> },
) {
  const [pendingReveal, setPendingReveal] = useState<{ id: string; nonce: number } | null>(null)
  const [highlightState, setHighlightState] = useState<{ id: string; nonce: number } | null>(null)
  const nonceRef = useRef(0)

  const revealBullet = (bulletId: string) => {
    nonceRef.current += 1
    setPendingReveal({ id: bulletId, nonce: nonceRef.current })
  }

  useEffect(() => {
    if (!pendingReveal) return
    const textarea = textareaRefs.current[pendingReveal.id]
    if (!textarea) return

    const row = textarea.closest<HTMLElement>('[data-bullet-id]') ?? textarea
    const reducedMotion =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false

    row.scrollIntoView?.({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'center' })
    textarea.focus?.({ preventScroll: true })
    setHighlightState(pendingReveal)
    setPendingReveal(null)
  }, [pendingReveal, bullets, textareaRefs])

  useEffect(() => {
    if (!highlightState) return
    const timer = window.setTimeout(() => {
      setHighlightState((current) => (current?.nonce === highlightState.nonce ? null : current))
    }, 1200)
    return () => window.clearTimeout(timer)
  }, [highlightState])

  return { highlightedBulletId: highlightState?.id ?? null, revealBullet }
}

interface ResumeSectionEditorProps {
  activeTab: BuiltInEditorTab
  document: StructuredResume
  onChange: (document: StructuredResume) => void
  guidance?: AnalysisResult | null
  review?: ResumeReview | null
  flexible?: boolean
  highlightTarget?: HighlightTarget | null
  onClearHighlight?: () => void
  aiHighlights?: CanvasAiHighlights | null
  onApplyBulletSuggestion?: (suggestion: CanvasBulletSuggestion) => void
  onDismissAiSuggestion?: (key: string) => void
  onAddMissingSkill?: (skill: string) => void
  onApplyVaultAddition?: (addition: VaultAddition) => void
  onOpenVaultDrawer?: () => void
  onRewriteBullet?: (params: BulletAiRewriteParams) => Promise<InlineBulletRewriteResponse | null>
  onDraftSummary?: (tone: InlineSummaryTone) => Promise<InlineSummaryDraftResponse | null>
  onSuggestSkills?: () => Promise<SuggestSkillsResponse | null>
  onApplyAiDraft?: (document: StructuredResume, label: string) => void
  onSaveBulletToVault?: (item: VaultAppendItem) => Promise<boolean>
  vaultRawContent?: string | null
  hasActiveJd?: boolean
}

function id(prefix: string): string {
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 12)
  return `${prefix}-${suffix}`
}

function copy(document: StructuredResume): StructuredResume {
  return structuredClone(document)
}

function text(value: string | null | undefined): string {
  return value ?? ''
}

const fieldClass = 'journey-input !min-h-9.5 !py-1.5 !px-3 !text-sm'

const CONTACT_LINK_PRESETS: Array<{ label: string; placeholderUrl: string }> = [
  { label: 'LinkedIn', placeholderUrl: 'https://linkedin.com/in/' },
  { label: 'GitHub', placeholderUrl: 'https://github.com/' },
  { label: 'Portfolio', placeholderUrl: 'https://' },
]

const PROJECT_LINK_PRESETS: Array<{ label: string }> = [
  { label: 'GitHub' },
  { label: 'Live Demo' },
]

const SKILL_CATEGORY_PRESETS: string[] = [
  'Languages',
  'Frameworks',
  'Cloud & DevOps',
  'Databases',
]

export function autoResizeBulletTextarea(node: HTMLTextAreaElement | null) {
  if (!node) return
  node.style.height = 'auto'
  if (node.scrollHeight > 0) {
    node.style.height = `${Math.max(54, node.scrollHeight)}px`
  }
}

export interface SummaryLengthHint {
  words: number
  lines: number
  label: string
  tone: 'good' | 'neutral' | 'warn'
}

export function analyzeSummaryLength(raw: string): SummaryLengthHint | null {
  const plain = raw.replace(/\*{1,3}/g, '').replace(/\s+/g, ' ').trim()
  if (!plain) return null
  const words = plain.split(' ').filter(Boolean).length
  const charsPerLine = 96
  const lines = Number(Math.max(0.5, plain.length / charsPerLine).toFixed(1))
  if (words >= 20 && words <= 55 && lines <= 3.3) {
    return {
      words,
      lines,
      label: `${words} words · ~${lines} lines · Ideal length (2 to 3 lines)`,
      tone: 'good',
    }
  }
  if (words > 55 || lines > 3.3) {
    return {
      words,
      lines,
      label: `${words} words · ~${lines} lines · Consider trimming to 2 to 3 lines`,
      tone: 'warn',
    }
  }
  return {
    words,
    lines,
    label: `${words} word${words === 1 ? '' : 's'} · ~${lines} lines · Aim for 2 to 3 lines (25 to 50 words)`,
    tone: 'neutral',
  }
}

function SectionHeadingControl({
  sectionId,
  document,
  onChange,
  isSummary = false,
  inline = false,
}: {
  sectionId: string
  document: StructuredResume
  onChange: (document: StructuredResume) => void
  isSummary?: boolean
  inline?: boolean
}) {
  const layoutItem = document.section_layout?.find((item) => item.section_id === sectionId)
  if (!layoutItem) return null

  const defaultTitle = defaultSectionTitle(layoutItem.section_type)
  const isHidden = (layoutItem.title ?? '').trim() === ''
  const isCustomized = !isHidden && layoutItem.title !== defaultTitle

  const handleTitleChange = (newTitle: string) => {
    const next = copy(document)
    const target = next.section_layout?.find((item) => item.section_id === sectionId)
    if (target) {
      target.title = newTitle
    }
    onChange(next)
  }

  return (
    <div
      data-testid={`section-heading-control-${sectionId}`}
      className={
        inline
          ? 'inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-border-theme/80 bg-surface-subtle px-2.5 py-1'
          : 'flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-theme/80 bg-surface-subtle px-3 py-1.5'
      }
    >
      <div className="flex min-w-0 items-center gap-1.5">
        <label
          htmlFor={`section-heading-input-${sectionId}`}
          className="shrink-0 text-[10px] font-semibold uppercase tracking-wider text-content-muted"
        >
          PDF heading
        </label>
        <input
          id={`section-heading-input-${sectionId}`}
          aria-label={`Section heading in PDF for ${defaultTitle}`}
          type="text"
          className="journey-input !min-h-7 !py-0.5 !px-2 text-xs font-medium w-36 sm:w-44"
          value={layoutItem.title}
          placeholder={`${defaultTitle} (blank hides)`}
          onChange={(event) => handleTitleChange(event.target.value)}
        />
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {isHidden && (
          <span className="text-[11px] text-content-muted">
            Heading and divider line are omitted in the finished PDF.
          </span>
        )}
        {isHidden ? (
          <button
            type="button"
            onClick={() => handleTitleChange(defaultTitle)}
            className="text-xs font-semibold text-brand-600 hover:text-brand-700 dark:text-brand-400 cursor-pointer"
          >
            Restore heading ("{defaultTitle}")
          </button>
        ) : isSummary ? (
          <button
            type="button"
            onClick={() => handleTitleChange('')}
            className="text-xs font-medium text-content-secondary hover:text-content-primary cursor-pointer"
          >
            Hide heading & line
          </button>
        ) : isCustomized ? (
          <button
            type="button"
            onClick={() => handleTitleChange(defaultTitle)}
            className="text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-brand-400 cursor-pointer"
          >
            Reset to default ("{defaultTitle}")
          </button>
        ) : (
          <button
            type="button"
            onClick={() => handleTitleChange('')}
            className="text-xs font-medium text-content-secondary hover:text-content-primary cursor-pointer"
          >
            Hide heading
          </button>
        )}
      </div>
    </div>
  )
}

export function applyMarkdownWrap(
  currentText: string,
  selectionStart: number,
  selectionEnd: number,
  marker: '**' | '*',
  placeholderWord = marker === '**' ? 'bold' : 'italic',
): { text: string; selectionStart: number; selectionEnd: number } {
  const start = Math.max(0, Math.min(selectionStart, currentText.length))
  const end = Math.max(start, Math.min(selectionEnd, currentText.length))
  const before = currentText.slice(0, start)
  const selected = currentText.slice(start, end)
  const after = currentText.slice(end)
  const len = marker.length

  if (selected.length > 0) {
    // Toggle off if selection itself is wrapped
    if (
      selected.length >= len * 2 &&
      selected.startsWith(marker) &&
      selected.endsWith(marker) &&
      (len === 2 || !selected.startsWith('**'))
    ) {
      const inner = selected.slice(len, selected.length - len)
      return {
        text: `${before}${inner}${after}`,
        selectionStart: start,
        selectionEnd: start + inner.length,
      }
    }
    // Toggle off if markers immediately surround the selection
    if (
      before.endsWith(marker) &&
      after.startsWith(marker) &&
      (len === 2 || (!before.endsWith('**') && !after.startsWith('**')))
    ) {
      const nextBefore = before.slice(0, before.length - len)
      const nextAfter = after.slice(len)
      return {
        text: `${nextBefore}${selected}${nextAfter}`,
        selectionStart: start - len,
        selectionEnd: end - len,
      }
    }
    return {
      text: `${before}${marker}${selected}${marker}${after}`,
      selectionStart: start + len,
      selectionEnd: end + len,
    }
  }

  const inserted = `${marker}${placeholderWord}${marker}`
  return {
    text: `${before}${inserted}${after}`,
    selectionStart: start + len,
    selectionEnd: start + len + placeholderWord.length,
  }
}

export interface BulletLengthHint {
  lines: number
  label: string
  tone: 'good' | 'neutral' | 'warn'
}

export function analyzeBulletLength(raw: string): BulletLengthHint | null {
  const plain = raw.replace(/\*{1,3}/g, '').replace(/\s+/g, ' ').trim()
  if (plain.length < 12) return null
  const charsPerLine = 92
  const lines = Number((plain.length / charsPerLine).toFixed(1))
  if (plain.length <= 96) {
    return { lines: Math.max(0.2, lines), label: '~1 line', tone: 'good' }
  }
  if (plain.length <= 188) {
    return { lines, label: `~${lines.toFixed(1)} lines`, tone: 'neutral' }
  }
  if (plain.length <= 218) {
    const excessWords = Math.max(1, Math.ceil((plain.length - 184) / 6))
    return {
      lines,
      label: `~${lines.toFixed(1)} lines · trim ~${excessWords} word${excessWords === 1 ? '' : 's'} to keep on 2 lines`,
      tone: 'warn',
    }
  }
  return {
    lines,
    label: `~${lines.toFixed(1)} lines · long bullet, consider trimming`,
    tone: 'warn',
  }
}

function resolveHighlightedEntryId(
  document: StructuredResume,
  target: HighlightTarget | null | undefined,
): string | null {
  if (!target) return null
  if (target.entryId) return target.entryId
  if (!target.bulletId) return null
  const exp = (document.experience ?? []).find((e) => e.bullets.some((b) => b.id === target.bulletId))
  if (exp) return exp.id
  const edu = (document.education ?? []).find((e) => e.details.some((d) => d.id === target.bulletId))
  if (edu) return edu.id
  const proj = (document.projects ?? []).find((p) => p.bullets.some((b) => b.id === target.bulletId))
  if (proj) return proj.id
  return null
}

export function formatEntryDateRange(start?: string | null, end?: string | null): string | null {
  const s = start?.trim() ?? ''
  const e = end?.trim() ?? ''
  if (s && e) return `${s} - ${e}`
  return s || e || null
}

export function summarizeMeta(parts: Array<string | null | undefined | false>): string | undefined {
  const clean = parts.map((p) => (typeof p === 'string' ? p.trim() : '')).filter(Boolean)
  return clean.length > 0 ? clean.join(' · ') : undefined
}

export default function ResumeSectionEditor({
  activeTab,
  document,
  onChange,
  guidance,
  review,
  flexible = false,
  highlightTarget,
  onClearHighlight,
  aiHighlights,
  onApplyBulletSuggestion,
  onDismissAiSuggestion,
  onAddMissingSkill,
  onApplyVaultAddition,
  onOpenVaultDrawer,
  onRewriteBullet,
  onDraftSummary,
  onSuggestSkills,
  onApplyAiDraft,
  onSaveBulletToVault,
  vaultRawContent,
  hasActiveJd = false,
}: ResumeSectionEditorProps) {
  const [appliedKeys, setAppliedKeys] = useState<Set<string>>(() => new Set())
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set())
  const [summaryTone, setSummaryTone] = useState<InlineSummaryTone>('concise')
  const [summaryDraftLoading, setSummaryDraftLoading] = useState(false)
  const [summaryDraftError, setSummaryDraftError] = useState<string | null>(null)
  const [summaryDraftResult, setSummaryDraftResult] = useState<InlineSummaryDraftResponse | null>(null)
  const [skillsAiLoading, setSkillsAiLoading] = useState(false)
  const [skillsAiError, setSkillsAiError] = useState<string | null>(null)
  const [skillsAiResult, setSkillsAiResult] = useState<SuggestSkillsResponse | null>(null)

  const activeSectionHighlights = aiHighlights?.bySectionId.get(activeTab) ?? null

  function commitAiDraft(next: StructuredResume, labelText: string) {
    if (onApplyAiDraft) {
      onApplyAiDraft(next, labelText)
    } else {
      onChange(next)
    }
  }

  async function handleSuggestSkills() {
    if (!onSuggestSkills || skillsAiLoading) return
    setSkillsAiLoading(true)
    setSkillsAiError(null)
    try {
      const result = await onSuggestSkills()
      if (result) {
        setSkillsAiResult(result)
      }
    } catch (caught) {
      setSkillsAiError(caught instanceof Error ? caught.message : 'Could not organize skills right now.')
    } finally {
      setSkillsAiLoading(false)
    }
  }

  function handleAddVerifiedSkill(item: SuggestedVaultSkill) {
    const next = copy(document)
    if (!next.skills) next.skills = []
    const skillLower = item.skill.trim().toLowerCase()
    const alreadyExists = next.skills.some((grp) =>
      (grp.skills ?? []).some((s) => s.trim().toLowerCase() === skillLower),
    )
    if (alreadyExists) return

    const catLower = item.category.trim().toLowerCase()
    const matchingGroup = next.skills.find((grp) => grp.label.trim().toLowerCase() === catLower)
    if (matchingGroup) {
      matchingGroup.skills = [...(matchingGroup.skills ?? []), item.skill.trim()]
    } else {
      const newId = id('skill-group')
      next.skills.push({
        id: newId,
        label: item.category.trim() || 'Technologies',
        skills: [item.skill.trim()],
      })
      expandEntry(newId)
    }
    commitAiDraft(next, `Added ${item.skill.trim()} to Skills`)
  }

  function handleApplyOrganizedSkillGroups() {
    if (!skillsAiResult?.suggested_groups.length) return
    const next = copy(document)
    // Preserve any existing skills that may have been added after the AI call
    const suggestedLower = new Set(
      skillsAiResult.suggested_groups.flatMap((grp) => grp.skills.map((s) => s.trim().toLowerCase())),
    )
    const extraExisting = (document.skills ?? [])
      .flatMap((grp) => grp.skills ?? [])
      .map((s) => s.trim())
      .filter((s) => s && !suggestedLower.has(s.toLowerCase()))

    const newGroups = skillsAiResult.suggested_groups.map((grp) => ({
      id: id('skill-group'),
      label: grp.label,
      skills: [...grp.skills],
    }))
    if (extraExisting.length > 0) {
      const last = newGroups[newGroups.length - 1]
      if (last) {
        last.skills.push(...extraExisting)
      }
    }
    next.skills = newGroups
    commitAiDraft(next, 'Organized Skills with AI')
    setSkillsAiResult((prev) => (prev ? { ...prev, suggested_groups: [] } : null))
  }

  async function handleDraftSummary(tone: InlineSummaryTone) {
    if (!onDraftSummary || summaryDraftLoading) return
    setSummaryTone(tone)
    setSummaryDraftLoading(true)
    setSummaryDraftError(null)
    try {
      const result = await onDraftSummary(tone)
      if (result) {
        setSummaryDraftResult(result)
      }
    } catch (caught) {
      setSummaryDraftError(caught instanceof Error ? caught.message : 'Could not draft summary right now.')
    } finally {
      setSummaryDraftLoading(false)
    }
  }

  const highlightedEntryId = resolveHighlightedEntryId(document, highlightTarget)

  useEffect(() => {
    if (!highlightedEntryId) return
    setCollapsedIds((prev) => {
      if (!prev.has(highlightedEntryId)) return prev
      const next = new Set(prev)
      next.delete(highlightedEntryId)
      return next
    })
  }, [highlightedEntryId, highlightTarget?.nonce])

  useEditorHighlightTarget(highlightTarget, activeTab, onClearHighlight)

  const isEntryExpanded = (entryId: string) => !collapsedIds.has(entryId)

  const toggleEntryExpanded = (entryId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (next.has(entryId)) next.delete(entryId)
      else next.add(entryId)
      return next
    })
  }

  const expandEntry = (entryId: string) => {
    setCollapsedIds((prev) => {
      if (!prev.has(entryId)) return prev
      const next = new Set(prev)
      next.delete(entryId)
      return next
    })
  }

  const toggleAllInList = (ids: string[]) => {
    const allOpen = ids.every((entryId) => isEntryExpanded(entryId))
    setCollapsedIds((prev) => {
      const next = new Set(prev)
      if (allOpen) {
        ids.forEach((entryId) => next.add(entryId))
      } else {
        ids.forEach((entryId) => next.delete(entryId))
      }
      return next
    })
  }

  const rawSectionGuidance = getResumeSectionGuidance(guidance, document, activeTab, review)
  const inlineBulletKeys = new Set(
    Array.from(aiHighlights?.byBulletId.values() ?? []).map((item) => item.key),
  )
  const inlineSkillSet = new Set(
    activeTab === 'skills' && onAddMissingSkill
      ? (activeSectionHighlights?.missingSkills ?? []).map((s) => s.trim().toLowerCase())
      : [],
  )
  const remainingBulletImprovements = rawSectionGuidance.bulletImprovements.filter(
    (item) => !inlineBulletKeys.has(bulletSuggestionKey(item)),
  )
  const remainingMissingSkills = rawSectionGuidance.missingSkills.filter(
    (skill) => !inlineSkillSet.has(skill.trim().toLowerCase()),
  )
  const remainingSectionGuidance = {
    ...rawSectionGuidance,
    bulletImprovements: remainingBulletImprovements,
    missingSkills: remainingMissingSkills,
    count:
      rawSectionGuidance.additions.length
      + remainingBulletImprovements.length
      + remainingMissingSkills.length
      + rawSectionGuidance.missingProjects.length
      + rawSectionGuidance.placementSuggestions.length,
  }
  const suggestionPanel = remainingSectionGuidance.count > 0 ? (
    <div className="grid grid-cols-1 min-w-0 gap-3">
      <SuggestionQualityNotice quality={guidance?.suggestion_quality} />
      <SectionSuggestions
        {...remainingSectionGuidance}
        document={document}
        onChange={onChange}
        appliedKeys={appliedKeys}
        setAppliedKeys={setAppliedKeys}
      />
    </div>
  ) : null

  const sectionTitle = (sectionId: string, fallback: string) => {
    if (!flexible || !document.section_layout) return fallback
    const item = document.section_layout.find((layout) => layout.section_id === sectionId)
    return item?.title?.trim() || fallback
  }
  
  if (activeTab === 'contact') {
    const updateContact = (field: 'full_name' | 'email' | 'phone' | 'location', value: string) => {
      const next = copy(document)
      if (field === 'full_name') next.contact.full_name = value
      else next.contact[field] = value || null
      onChange(next)
    }
    const existingLinkLabels = new Set(
      (document.contact?.links ?? []).map((link) => link.label.trim().toLowerCase()),
    )
    const addContactLink = (presetLabel = '', presetUrl = '') => {
      const next = copy(document)
      if (!next.contact.links) next.contact.links = []
      next.contact.links.push({ id: id('contact-link'), label: presetLabel, url: presetUrl })
      onChange(next)
    }
    return (
      <div className="grid grid-cols-1 min-w-0 gap-4" data-section="contact">
        <h2 className="journey-heading">Contact</h2>
        {suggestionPanel}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Full name" value={document.contact?.full_name ?? ''} onChange={(value) => updateContact('full_name', value)} />
          <Field label="Professional email" type="email" placeholder="name@example.com" value={text(document.contact?.email)} onChange={(value) => updateContact('email', value)} />
          <Field label="Phone" placeholder="+1 555 010 1234" value={text(document.contact?.phone)} onChange={(value) => updateContact('phone', value)} />
          <Field label="City or region" placeholder="Austin, TX" value={text(document.contact?.location)} onChange={(value) => updateContact('location', value)} />
        </div>
        <div className="grid grid-cols-1 min-w-0 gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sm font-semibold text-content-primary">Links</h3>
              {CONTACT_LINK_PRESETS.map((preset) => {
                const alreadyAdded = existingLinkLabels.has(preset.label.toLowerCase())
                if (alreadyAdded) return null
                return (
                  <button
                    key={preset.label}
                    type="button"
                    aria-label={`Add ${preset.label} link`}
                    onClick={() => addContactLink(preset.label, '')}
                    className="inline-flex items-center gap-1 rounded-md border border-border-theme bg-surface-subtle px-2 py-0.5 text-xs font-medium text-content-secondary hover:border-brand-400 hover:text-brand-700 dark:hover:text-sky-300 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    <span>{preset.label}</span>
                  </button>
                )
              })}
            </div>
            <button type="button" className="journey-btn-quiet !min-h-8 !py-1 !px-2.5 text-xs no-underline" onClick={() => addContactLink()}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add link
            </button>
          </div>
          {(document.contact?.links ?? []).map((link, index) => (
            <div key={link.id} className="grid min-w-0 gap-2 border-b border-border-theme pb-2.5 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
              <input aria-label="Link label" className={fieldClass} value={link.label} placeholder="LinkedIn" onChange={(event) => {
                const next = copy(document); next.contact.links[index].label = event.target.value; onChange(next)
              }} />
              <input aria-label="Link URL" type="url" className={fieldClass} value={link.url} placeholder="https://linkedin.com/in/your-name" onChange={(event) => {
                const next = copy(document); next.contact.links[index].url = event.target.value; onChange(next)
              }} onBlur={(event) => {
                const normalized = normalizeResumeUrl(event.target.value)
                if (!normalized || normalized === event.target.value) return
                const next = copy(document); next.contact.links[index].url = normalized; onChange(next)
              }} />
              <RemoveButton onClick={() => {
                const next = copy(document); next.contact.links.splice(index, 1); onChange(next)
              }} />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (activeTab === 'summary') {
    const summaryText = text(document.summary)
    const summaryHint = analyzeSummaryLength(summaryText)
    const summaryTones: Array<{ id: InlineSummaryTone; label: string }> = [
      { id: 'concise', label: 'Concise' },
      { id: 'technical', label: 'Technical' },
      { id: 'leadership', label: 'Leadership' },
    ]
    return (
      <div className="grid grid-cols-1 min-w-0 gap-3.5" data-section="summary">
        {suggestionPanel}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="journey-heading">{sectionTitle('summary', 'Summary')}</h2>
          {flexible && document.section_layout && (
            <SectionHeadingControl
              sectionId="summary"
              document={document}
              onChange={onChange}
              isSummary
              inline
            />
          )}
        </div>
        <div className="grid grid-cols-1 min-w-0 gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="professional-summary-textarea" className="journey-label !mb-0 !text-xs">
              Professional summary
            </label>
            {onDraftSummary && (
              <div className="flex flex-wrap items-center gap-1.5">
                <div
                  role="group"
                  aria-label="Summary draft tone"
                  className="inline-flex items-center rounded-lg border border-border-theme bg-surface-subtle p-0.5 text-[11px]"
                >
                  {summaryTones.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={summaryTone === option.id}
                      onClick={() => setSummaryTone(option.id)}
                      className={`rounded-md px-2 py-0.5 font-medium transition-colors cursor-pointer ${
                        summaryTone === option.id
                          ? 'bg-surface text-content-primary shadow-2xs'
                          : 'text-content-muted hover:text-content-primary'
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={summaryDraftLoading}
                  onClick={() => void handleDraftSummary(summaryTone)}
                  className="inline-flex min-h-7 items-center gap-1.5 rounded-lg border border-brand-200 dark:border-sky-800/70 bg-brand-50/70 dark:bg-sky-950/40 px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100/80 dark:text-sky-300 dark:hover:bg-sky-900/50 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {summaryDraftLoading ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{summaryDraftLoading ? 'Drafting...' : 'Draft from Vault & Resume'}</span>
                </button>
              </div>
            )}
          </div>
          <textarea
            id="professional-summary-textarea"
            aria-label="Professional summary"
            data-section="summary"
            data-entry-id="summary-body"
            className="journey-input !min-h-28 !py-2 !px-3 !text-sm resize-y transition-colors duration-150 ease-out rounded-lg"
            placeholder="2 to 3 crisp lines highlighting your role, core stack, and quantified impact..."
            value={summaryText}
            onChange={(event) => {
              const next = copy(document); next.summary = event.target.value || null; onChange(next)
            }}
          />
          {summaryHint && (
            <p
              data-testid="summary-length-hint"
              className={`text-[11px] font-medium tabular-nums ${
                summaryHint.tone === 'warn'
                  ? 'text-amber-700 dark:text-amber-300'
                  : summaryHint.tone === 'good'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-content-muted'
              }`}
            >
              {summaryHint.label}
            </p>
          )}
          {summaryDraftError && (
            <p role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
              {summaryDraftError}
            </p>
          )}
          {summaryDraftResult && (
            <div
              role="region"
              aria-label="AI summary draft preview"
              className="mt-1 rounded-xl border border-brand-200 dark:border-sky-800/70 bg-brand-50/50 dark:bg-sky-950/30 p-3 text-xs space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 dark:bg-sky-900/60 px-2 py-0.5 text-[11px] font-semibold text-brand-800 dark:text-sky-200">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    <span>Drafted summary ({summaryTone})</span>
                  </span>
                  {summaryDraftResult.used_vault && (
                    <span className="rounded-full border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                      Grounded in Vault
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSummaryDraftResult(null)}
                  aria-label="Dismiss summary draft"
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              <p className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-surface px-3 py-2 text-sm leading-relaxed text-content-primary">
                {summaryDraftResult.summary}
              </p>
              {summaryDraftResult.reason && (
                <p className="text-[11px] text-content-muted">{summaryDraftResult.reason}</p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = copy(document)
                    next.summary = summaryDraftResult.summary
                    commitAiDraft(next, 'Applied AI summary draft')
                    setSummaryDraftResult(null)
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Apply summary</span>
                </button>
                <button
                  type="button"
                  disabled={summaryDraftLoading}
                  onClick={() => void handleDraftSummary(summaryTone)}
                  className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface px-2.5 py-1 text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${summaryDraftLoading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
                  <span>Try again</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSummaryDraftResult(null)}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-content-muted hover:text-content-primary cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    )
  }

  if (activeTab === 'experience') {
    const experiences = document.experience ?? []
    const experienceIds = experiences.map((e) => e.id)
    const allExperienceExpanded = experienceIds.every((entryId) => isEntryExpanded(entryId))
    return (
      <div className="grid grid-cols-1 min-w-0 gap-3.5">
        {suggestionPanel}
        <InlineVaultSectionCards
          additions={activeSectionHighlights?.vaultAdditions ?? []}
          metricPrompts={activeSectionHighlights?.metricPrompts ?? []}
          onApplyAddition={onApplyVaultAddition}
          onDismiss={onDismissAiSuggestion}
        />
        <Entries
          title={sectionTitle('experience', 'Experience')}
          headingControl={
            flexible && document.section_layout ? (
              <SectionHeadingControl
                sectionId="experience"
                document={document}
                onChange={onChange}
                inline
              />
            ) : undefined
          }
          addLabel="Add experience"
          itemCount={experiences.length}
          allExpanded={allExperienceExpanded}
          onToggleAll={() => toggleAllInList(experienceIds)}
          onOpenVaultDrawer={onOpenVaultDrawer}
          onAdd={() => {
            const next = copy(document)
            if (!next.experience) next.experience = []
            const newId = id('experience')
            next.experience.push({ id: newId, organization: '', title: '', title_bold: false, bullets: [] })
            expandEntry(newId)
            onChange(next)
          }}
        >
          {experiences.map((entry, index) => {
            const bulletCount = (entry.bullets ?? []).filter((b) => b.text.trim()).length
            const summaryMeta = summarizeMeta([
              entry.organization && entry.title ? entry.title : null,
              formatEntryDateRange(entry.start_date, entry.end_date),
              bulletCount > 0 ? `${bulletCount} bullet${bulletCount === 1 ? '' : 's'}` : null,
            ])
            return (
              <Entry
                key={entry.id}
                entryId={entry.id}
                title={entry.organization || entry.title || `Experience ${index + 1}`}
                summaryMeta={summaryMeta}
                expanded={isEntryExpanded(entry.id)}
                onToggleExpand={() => toggleEntryExpanded(entry.id)}
                onRevealFromFind={() => expandEntry(entry.id)}
                onRemove={() => {
                  const next = copy(document); next.experience.splice(index, 1); onChange(next)
                }}
                flexible={flexible}
                index={index}
                count={experiences.length}
                onMove={(offset) => {
                  const next = copy(document); next.experience = moveItem(next.experience, index, offset); onChange(next)
                }}
                onDuplicate={() => {
                  const next = copy(document)
                  const duplicate = structuredClone(next.experience[index])
                  duplicate.id = id('experience')
                  duplicate.bullets = duplicate.bullets.map((bullet) => ({ ...bullet, id: id('bullet') }))
                  next.experience.splice(index + 1, 0, duplicate)
                  expandEntry(duplicate.id)
                  onChange(next)
                }}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(['organization', 'title', 'location', 'start_date', 'end_date'] as const).map((field) => (
                    field === 'title' ? (
                      <RoleTitleField
                        key={field}
                        entryId={entry.id}
                        value={entry.title}
                        bold={Boolean(entry.title_bold)}
                        onChange={(value) => {
                          const next = copy(document); next.experience[index].title = value; onChange(next)
                        }}
                        onBoldChange={(value) => {
                          const next = copy(document); next.experience[index].title_bold = value; onChange(next)
                        }}
                      />
                    ) : (
                      <Field key={field} label={field === 'organization' ? 'Company or organization (optional)' : field === 'location' ? 'Location (optional)' : label(field)} placeholder={fieldPlaceholder(field)} value={text(entry[field])} onChange={(value) => {
                        const next = copy(document)
                        if (field === 'organization') next.experience[index][field] = value || null
                        else next.experience[index][field] = value || null
                        onChange(next)
                      }} />
                    )
                  ))}
                </div>
                <BulletEditor
                  label="Experience bullets"
                  section="experience"
                  entryTitle={entry.organization}
                  entrySubtitle={entry.title}
                  bullets={entry.bullets}
                  flexible={flexible}
                  aiHighlights={aiHighlights}
                  onApplyBulletSuggestion={onApplyBulletSuggestion}
                  onDismissAiSuggestion={onDismissAiSuggestion}
                  onRewriteBullet={onRewriteBullet}
                  onSaveBulletToVault={onSaveBulletToVault}
                  vaultRawContent={vaultRawContent}
                  hasActiveJd={hasActiveJd}
                  onApplyAiBullets={(bullets) => {
                    const next = copy(document); next.experience[index].bullets = bullets; commitAiDraft(next, 'Applied AI bullet rewrite')
                  }}
                  onChange={(bullets) => {
                    const next = copy(document); next.experience[index].bullets = bullets; onChange(next)
                  }}
                />
              </Entry>
            )
          })}
        </Entries>
      </div>
    )
  }

  if (activeTab === 'education') {
    const educations = document.education ?? []
    const educationIds = educations.map((e) => e.id)
    const allEducationExpanded = educationIds.every((entryId) => isEntryExpanded(entryId))
    return (
      <div className="grid grid-cols-1 min-w-0 gap-3.5">
        {suggestionPanel}
        <Entries
          title={sectionTitle('education', 'Education')}
          headingControl={
            flexible && document.section_layout ? (
              <SectionHeadingControl
                sectionId="education"
                document={document}
                onChange={onChange}
                inline
              />
            ) : undefined
          }
          addLabel="Add education"
          itemCount={educations.length}
          allExpanded={allEducationExpanded}
          onToggleAll={() => toggleAllInList(educationIds)}
          onAdd={() => {
            const next = copy(document)
            if (!next.education) next.education = []
            const newId = id('education')
            next.education.push({ id: newId, institution: '', credential: '', details: [] })
            expandEntry(newId)
            onChange(next)
          }}
        >
          {educations.map((entry, index) => {
            const summaryMeta = summarizeMeta([
              entry.credential,
              formatEntryDateRange(entry.start_date, entry.end_date),
              entry.gpa ? `GPA ${entry.gpa}` : null,
            ])
            return (
              <Entry
                key={entry.id}
                entryId={entry.id}
                title={entry.institution || `Education ${index + 1}`}
                summaryMeta={summaryMeta}
                expanded={isEntryExpanded(entry.id)}
                onToggleExpand={() => toggleEntryExpanded(entry.id)}
                onRevealFromFind={() => expandEntry(entry.id)}
                onRemove={() => {
                  const next = copy(document); next.education.splice(index, 1); onChange(next)
                }}
                flexible={flexible}
                index={index}
                count={educations.length}
                onMove={(offset) => {
                  const next = copy(document); next.education = moveItem(next.education, index, offset); onChange(next)
                }}
                onDuplicate={() => {
                  const next = copy(document)
                  const duplicate = structuredClone(next.education[index])
                  duplicate.id = id('education')
                  duplicate.details = duplicate.details.map((detail) => ({ ...detail, id: id('bullet') }))
                  duplicate.links = duplicate.links?.map((link) => ({ ...link, id: id('education-link') }))
                  next.education.splice(index + 1, 0, duplicate)
                  expandEntry(duplicate.id)
                  onChange(next)
                }}
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {(['institution', 'credential', 'location', 'start_date', 'end_date'] as const).map((field) => (
                    <Field key={field} label={label(field)} placeholder={fieldPlaceholder(field)} value={text(entry[field])} onChange={(value) => {
                      const next = copy(document)
                      if (field === 'institution' || field === 'credential') next.education[index][field] = value
                      else next.education[index][field] = value || null
                      onChange(next)
                    }} />
                  ))}
                </div>
                {flexible && (
                  <>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="GPA (optional)" value={text(entry.gpa)} placeholder="3.8/4.0" onChange={(value) => {
                        const next = copy(document); next.education[index].gpa = value || null; onChange(next)
                      }} />
                      <CommaListField label="Honors (comma separated)" values={entry.honors ?? []} placeholder="Dean's List" onChange={(values) => {
                        const next = copy(document); next.education[index].honors = values; onChange(next)
                      }} />
                    </div>
                    <CommaListField label="Relevant coursework (comma separated)" values={entry.coursework ?? []} placeholder="Distributed Systems, Databases" onChange={(values) => {
                      const next = copy(document); next.education[index].coursework = values; onChange(next)
                    }} />
                    <LinkEditor label="Education links" links={entry.links ?? []} onChange={(links) => {
                      const next = copy(document); next.education[index].links = links; onChange(next)
                    }} />
                  </>
                )}
                <BulletEditor
                  label="Education details"
                  section="education"
                  entryTitle={entry.institution}
                  entrySubtitle={entry.credential}
                  bullets={entry.details}
                  flexible={flexible}
                  aiHighlights={aiHighlights}
                  onApplyBulletSuggestion={onApplyBulletSuggestion}
                  onDismissAiSuggestion={onDismissAiSuggestion}
                  onRewriteBullet={onRewriteBullet}
                  hasActiveJd={hasActiveJd}
                  onChange={(details) => {
                    const next = copy(document); next.education[index].details = details; onChange(next)
                  }}
                />
              </Entry>
            )
          })}
        </Entries>
      </div>
    )
  }

  if (activeTab === 'projects') {
    const projects = document.projects ?? []
    const projectIds = projects.map((p) => p.id)
    const allProjectsExpanded = projectIds.every((entryId) => isEntryExpanded(entryId))
    return (
      <div className="grid grid-cols-1 min-w-0 gap-3.5">
        {suggestionPanel}
        <InlineVaultSectionCards
          additions={activeSectionHighlights?.vaultAdditions ?? []}
          metricPrompts={activeSectionHighlights?.metricPrompts ?? []}
          onApplyAddition={onApplyVaultAddition}
          onDismiss={onDismissAiSuggestion}
        />
        <Entries
          title={sectionTitle('projects', 'Projects')}
          headingControl={
            flexible && document.section_layout ? (
              <SectionHeadingControl
                sectionId="projects"
                document={document}
                onChange={onChange}
                inline
              />
            ) : undefined
          }
          addLabel="Add project"
          itemCount={projects.length}
          allExpanded={allProjectsExpanded}
          onToggleAll={() => toggleAllInList(projectIds)}
          onOpenVaultDrawer={onOpenVaultDrawer}
          onAdd={() => {
            const next = copy(document)
            if (!next.projects) next.projects = []
            const newId = id('project')
            next.projects.push({ id: newId, name: '', summary: null, links: [], technologies: [], bullets: [] })
            expandEntry(newId)
            onChange(next)
          }}
        >
          {projects.map((entry, index) => {
            const bulletCount = (entry.bullets ?? []).filter((b) => b.text.trim()).length
            const techPreview = (entry.technologies ?? []).slice(0, 3).join(', ')
            const summaryMeta = summarizeMeta([
              entry.subtitle,
              techPreview || null,
              bulletCount > 0 ? `${bulletCount} bullet${bulletCount === 1 ? '' : 's'}` : null,
            ])
            return (
              <Entry
                key={entry.id}
                entryId={entry.id}
                title={entry.name || `Project ${index + 1}`}
                summaryMeta={summaryMeta}
                expanded={isEntryExpanded(entry.id)}
                onToggleExpand={() => toggleEntryExpanded(entry.id)}
                onRevealFromFind={() => expandEntry(entry.id)}
                onRemove={() => {
                  const next = copy(document); next.projects.splice(index, 1); onChange(next)
                }}
                flexible={flexible}
                index={index}
                count={projects.length}
                onMove={(offset) => {
                  const next = copy(document); next.projects = moveItem(next.projects, index, offset); onChange(next)
                }}
                onDuplicate={() => {
                  const next = copy(document)
                  const duplicate = structuredClone(next.projects[index])
                  duplicate.id = id('project')
                  duplicate.links = duplicate.links.map((link) => ({ ...link, id: id('project-link') }))
                  duplicate.bullets = duplicate.bullets.map((bullet) => ({ ...bullet, id: id('bullet') }))
                  next.projects.splice(index + 1, 0, duplicate)
                  expandEntry(duplicate.id)
                  onChange(next)
                }}
              >
                <Field label="Project name" placeholder="Campus Event Planner" value={entry.name} onChange={(value) => {
                  const next = copy(document); next.projects[index].name = value; onChange(next)
                }} />
                {flexible && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(['subtitle', 'location', 'start_date', 'end_date'] as const).map((field) => (
                      <Field key={field} label={`${label(field)} (optional)`} placeholder={fieldPlaceholder(field)} value={text(entry[field])} onChange={(value) => {
                        const next = copy(document); next.projects[index][field] = value || null; onChange(next)
                      }} />
                    ))}
                  </div>
                )}
                <label className="block min-w-0">
                  <span className="journey-label">Summary</span>
                  <textarea className="journey-input min-h-24 resize-y" value={text(entry.summary)} placeholder="What the project does and why you built it" onChange={(event) => {
                    const next = copy(document); next.projects[index].summary = event.target.value || null; onChange(next)
                  }} />
                </label>
                <CommaListField label="Technologies (comma separated)" placeholder="React, Python, PostgreSQL" values={entry.technologies} onChange={(values) => {
                  const next = copy(document); next.projects[index].technologies = values; onChange(next)
                }} />
                <div className="grid grid-cols-1 min-w-0 gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-medium text-content-secondary">Project links</span>
                      {PROJECT_LINK_PRESETS.map((preset) => {
                        const alreadyHas = (entry.links ?? []).some(
                          (link) => link.label.trim().toLowerCase() === preset.label.toLowerCase(),
                        )
                        if (alreadyHas) return null
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            aria-label={`Add ${preset.label} project link`}
                            onClick={() => {
                              const next = copy(document)
                              if (!next.projects[index].links) next.projects[index].links = []
                              next.projects[index].links.push({ id: id('project-link'), label: preset.label, url: '' })
                              onChange(next)
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-border-theme bg-surface px-2 py-0.5 text-xs font-medium text-content-secondary hover:border-brand-400 hover:text-brand-700 dark:hover:text-sky-300 transition-colors cursor-pointer"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                            <span>{preset.label}</span>
                          </button>
                        )
                      })}
                    </div>
                    <button type="button" className="journey-btn-quiet !min-h-8 !py-1 !px-2.5 text-xs no-underline" onClick={() => {
                      const next = copy(document)
                      if (!next.projects[index].links) next.projects[index].links = []
                      next.projects[index].links.push({ id: id('project-link'), label: '', url: '' })
                      onChange(next)
                    }}><Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add link</button>
                  </div>
                  {(entry.links ?? []).map((link, linkIndex) => (
                    <div key={link.id} className="grid min-w-0 gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
                      <input aria-label="Project link label" className={fieldClass} value={link.label} placeholder="Live demo" onChange={(event) => {
                        const next = copy(document); next.projects[index].links[linkIndex].label = event.target.value; onChange(next)
                      }} />
                      <input aria-label="Project link URL" type="url" className={fieldClass} value={link.url} placeholder="https://example.com/project" onChange={(event) => {
                        const next = copy(document); next.projects[index].links[linkIndex].url = event.target.value; onChange(next)
                      }} />
                      <RemoveButton onClick={() => {
                        const next = copy(document); next.projects[index].links.splice(linkIndex, 1); onChange(next)
                      }} />
                    </div>
                  ))}
                </div>
                <BulletEditor
                  label="Project bullets"
                  section="projects"
                  entryTitle={entry.name}
                  entrySubtitle={entry.subtitle}
                  bullets={entry.bullets}
                  flexible={flexible}
                  aiHighlights={aiHighlights}
                  onApplyBulletSuggestion={onApplyBulletSuggestion}
                  onDismissAiSuggestion={onDismissAiSuggestion}
                  onRewriteBullet={onRewriteBullet}
                  onSaveBulletToVault={onSaveBulletToVault}
                  vaultRawContent={vaultRawContent}
                  hasActiveJd={hasActiveJd}
                  onApplyAiBullets={(bullets) => {
                    const next = copy(document); next.projects[index].bullets = bullets; commitAiDraft(next, 'Applied AI bullet rewrite')
                  }}
                  onChange={(bullets) => {
                    const next = copy(document); next.projects[index].bullets = bullets; onChange(next)
                  }}
                />
              </Entry>
            )
          })}
        </Entries>
      </div>
    )
  }

  if (activeTab === 'achievements') {
    const achievements = document.achievements ?? []
    const achievementIds = achievements.map((a) => a.id)
    const allAchievementsExpanded = achievementIds.every((entryId) => isEntryExpanded(entryId))
    return (
      <div className="grid grid-cols-1 min-w-0 gap-3.5" data-section="achievements">
        {suggestionPanel}
        <Entries
          title={sectionTitle('achievements', 'Achievements')}
          headingControl={
            flexible && document.section_layout ? (
              <SectionHeadingControl
                sectionId="achievements"
                document={document}
                onChange={onChange}
                inline
              />
            ) : undefined
          }
          addLabel="Add achievement"
          itemCount={achievements.length}
          allExpanded={allAchievementsExpanded}
          onToggleAll={() => toggleAllInList(achievementIds)}
          onAdd={() => {
            const next = copy(document)
            if (!next.achievements) next.achievements = []
            const newId = id('achievement')
            next.achievements.push({ id: newId, text: '' })
            expandEntry(newId)
            onChange(next)
          }}
        >
          {allAchievementsExpanded && (
            <AchievementsList
              achievements={achievements}
              flexible={flexible}
              aiHighlights={aiHighlights}
              onApplyBulletSuggestion={onApplyBulletSuggestion}
              onDismissAiSuggestion={onDismissAiSuggestion}
              onRewriteBullet={onRewriteBullet}
              hasActiveJd={hasActiveJd}
              onChange={(nextAchievements) => {
                const next = copy(document)
                next.achievements = nextAchievements
                onChange(next)
              }}
            />
          )}
        </Entries>
      </div>
    )
  }

  const skillGroups = document.skills ?? []
  const skillGroupIds = skillGroups.map((g) => g.id)
  const allSkillsExpanded = skillGroupIds.every((entryId) => isEntryExpanded(entryId))
  const inlineMissingSkills = activeSectionHighlights?.missingSkills ?? []
  const existingSkillsLower = new Set(
    skillGroups.flatMap((g) => (g.skills ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean)),
  )
  const pendingVerifiedVaultSkills = (skillsAiResult?.vault_skills ?? []).filter(
    (item) => !existingSkillsLower.has(item.skill.trim().toLowerCase()),
  )
  return (
    <div className="grid grid-cols-1 min-w-0 gap-3.5" data-section="skills">
      {suggestionPanel}
      {skillsAiError && (
        <p role="alert" className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
          {skillsAiError}
        </p>
      )}
      {skillsAiResult && (
        <div
          role="region"
          aria-label="AI skills organizer"
          className="rounded-xl border border-brand-200 dark:border-sky-800/70 bg-brand-50/50 dark:bg-sky-950/30 p-3.5 text-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 dark:bg-sky-900/60 px-2 py-0.5 text-[11px] font-semibold text-brand-800 dark:text-sky-200">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>AI Skills Organizer</span>
              </span>
              {skillsAiResult.used_vault && (
                <span className="rounded-full border border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300">
                  Grounded in Vault
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSkillsAiResult(null)}
              aria-label="Dismiss AI skills organizer"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {skillsAiResult.summary && (
            <p className="text-xs leading-relaxed text-content-secondary">{skillsAiResult.summary}</p>
          )}

          {pendingVerifiedVaultSkills.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-content-primary">
                Verified skills from your Career Vault &amp; bullets (click to add):
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {pendingVerifiedVaultSkills.map((item) => (
                  <button
                    key={item.skill}
                    type="button"
                    onClick={() => handleAddVerifiedSkill(item)}
                    title={item.evidence || `Add ${item.skill} to ${item.category}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 dark:border-sky-800/70 bg-surface px-2.5 py-1 text-xs font-medium text-content-primary hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-900 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-200 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3 w-3 text-brand-600 dark:text-sky-400" aria-hidden="true" />
                    <span>{item.skill}</span>
                    {item.jd_match ? (
                      <span className="rounded bg-emerald-100 dark:bg-emerald-950/80 px-1 py-0.5 text-[9px] font-bold uppercase text-emerald-800 dark:text-emerald-300">
                        JD match
                      </span>
                    ) : item.source === 'vault' ? (
                      <span className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[9px] font-semibold uppercase text-content-muted">
                        Vault
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>
          )}

          {skillsAiResult.suggested_groups.length > 0 && (
            <div className="space-y-2 border-t border-brand-200/70 dark:border-sky-800/50 pt-2.5">
              <p className="text-[11px] font-semibold text-content-primary">Suggested clean grouping:</p>
              <div className="grid gap-1.5 rounded-lg border border-border-theme bg-surface p-2.5">
                {skillsAiResult.suggested_groups.map((grp) => (
                  <div key={grp.label} className="text-xs leading-relaxed">
                    <span className="font-semibold text-content-primary">{grp.label}: </span>
                    <span className="text-content-secondary">{grp.skills.join(', ')}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={handleApplyOrganizedSkillGroups}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Apply organized groups</span>
                </button>
                <button
                  type="button"
                  disabled={skillsAiLoading}
                  onClick={() => void handleSuggestSkills()}
                  className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface px-2.5 py-1 text-xs font-medium text-content-secondary hover:bg-surface-hover hover:text-content-primary cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`h-3 w-3 ${skillsAiLoading ? 'animate-spin motion-reduce:animate-none' : ''}`} aria-hidden="true" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {inlineMissingSkills.length > 0 && onAddMissingSkill && (
        <div
          role="region"
          aria-label="Suggested skills to add"
          className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <Sparkles className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <span>Skills to add if truthful:</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {inlineMissingSkills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center rounded-lg border border-amber-300/90 dark:border-amber-700/70 bg-surface text-xs font-medium text-content-primary overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => onAddMissingSkill(skill)}
                  className="inline-flex items-center gap-1 px-2 py-1 hover:bg-emerald-50 hover:text-emerald-800 dark:hover:bg-emerald-950/50 dark:hover:text-emerald-300 transition-colors cursor-pointer"
                  title={`Add ${skill} to Skills`}
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>{skill}</span>
                </button>
                {onDismissAiSuggestion && (
                  <button
                    type="button"
                    aria-label={`Dismiss ${skill}`}
                    onClick={() => onDismissAiSuggestion(missingSkillKey(skill))}
                    className="inline-flex items-center justify-center border-l border-amber-200 dark:border-amber-800/60 px-1.5 py-1 text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </span>
            ))}
          </div>
        </div>
      )}
      <Entries
        title={sectionTitle('skills', 'Skills')}
        headingControl={
          flexible && document.section_layout ? (
            <SectionHeadingControl
              sectionId="skills"
              document={document}
              onChange={onChange}
              inline
            />
          ) : undefined
        }
        extraHeaderAction={
          onSuggestSkills ? (
            <button
              type="button"
              disabled={skillsAiLoading}
              onClick={() => void handleSuggestSkills()}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-brand-200 dark:border-sky-800/70 bg-brand-50/70 dark:bg-sky-950/40 px-2.5 py-1 text-xs font-semibold text-brand-700 hover:bg-brand-100/80 dark:text-sky-300 dark:hover:bg-sky-900/50 transition-colors cursor-pointer disabled:opacity-50"
            >
              {skillsAiLoading ? (
                <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{skillsAiLoading ? 'Organizing...' : 'Organize & suggest with AI'}</span>
            </button>
          ) : undefined
        }
        addLabel="Add skill group"
        itemCount={skillGroups.length}
        allExpanded={allSkillsExpanded}
        onToggleAll={() => toggleAllInList(skillGroupIds)}
        onAdd={() => {
          const next = copy(document)
          if (!next.skills) next.skills = []
          const newId = id('skill-group')
          next.skills.push({ id: newId, label: '', skills: [] })
          expandEntry(newId)
          onChange(next)
        }}
      >
      {allSkillsExpanded && skillGroups.map((group, index) => (
        <div key={group.id} data-entry-id={group.id} data-bullet-id={group.id} className="grid min-w-0 gap-2.5 border-b border-border-theme pb-4 sm:grid-cols-[10.5rem_minmax(0,1fr)_auto] items-start transition-colors duration-150 ease-out rounded-lg p-1">
          <div className="grid min-w-0 gap-1.5">
            <input aria-label="Skill category" className={fieldClass} value={group.label} placeholder="Languages" onChange={(event) => {
              const next = copy(document); next.skills[index].label = event.target.value; onChange(next)
            }} />
            {!group.label.trim() && (
              <div className="flex flex-wrap gap-1" data-testid={`skill-category-presets-${index + 1}`}>
                {SKILL_CATEGORY_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-label={`Set skill category to ${preset}`}
                    onClick={() => {
                      const next = copy(document)
                      next.skills[index].label = preset
                      onChange(next)
                    }}
                    className="rounded border border-border-theme bg-surface-subtle px-1.5 py-0.5 text-[10px] font-medium text-content-muted hover:border-brand-400 hover:text-brand-700 dark:hover:text-sky-300 transition-colors cursor-pointer"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}
          </div>
          <CommaListField ariaLabel="Skills" showChips placeholder="Python, Java, TypeScript" values={group.skills ?? []} onChange={(values) => {
            const next = copy(document); next.skills[index].skills = values; onChange(next)
          }} />
          <div className="flex flex-wrap gap-1 pt-0.5">
            {flexible && <><IconButton label={`Move Skill group ${index + 1} earlier`} disabled={index === 0} onClick={() => { const next = copy(document); next.skills = moveItem(next.skills, index, -1); onChange(next) }}><ArrowUp className="h-3.5 w-3.5" aria-hidden="true" /></IconButton><IconButton label={`Move Skill group ${index + 1} later`} disabled={index === (document.skills ?? []).length - 1} onClick={() => { const next = copy(document); next.skills = moveItem(next.skills, index, 1); onChange(next) }}><ArrowDown className="h-3.5 w-3.5" aria-hidden="true" /></IconButton><IconButton label={`Duplicate Skill group ${index + 1}`} onClick={() => { const next = copy(document); next.skills.splice(index + 1, 0, { ...structuredClone(group), id: id('skill-group') }); onChange(next) }}><Copy className="h-3.5 w-3.5" aria-hidden="true" /></IconButton></>}
            <RemoveButton compact={flexible} label={`Remove Skill group ${index + 1}`} onClick={() => {
              const next = copy(document); next.skills.splice(index, 1); onChange(next)
            }} />
          </div>
        </div>
      ))}
    </Entries>
    </div>
  )
}

interface SectionSuggestionsProps extends ReturnType<typeof getResumeSectionGuidance> {
  document: StructuredResume
  onChange: (document: StructuredResume) => void
  appliedKeys: Set<string>
  setAppliedKeys: React.Dispatch<React.SetStateAction<Set<string>>>
}

function documentHasBullet(doc: StructuredResume, text: string): boolean {
  const norm = normalizeEvidence(text)
  return (
    doc.experience.some((e) => e.bullets.some((b) => normalizeEvidence(b.text) === norm)) ||
    doc.projects.some((p) => p.bullets.some((b) => normalizeEvidence(b.text) === norm)) ||
    doc.education.some((ed) => ed.details.some((d) => normalizeEvidence(d.text) === norm)) ||
    doc.achievements.some((a) => normalizeEvidence(a.text) === norm)
  )
}

function isCleanSkill(skill: string): boolean {
  const trimmed = skill.trim()
  if (trimmed.length > 40) return false
  if (trimmed.includes(':') || trimmed.includes('.') || trimmed.includes(';') || trimmed.includes('\n')) return false
  const lower = trimmed.toLowerCase()
  if (
    lower.includes('is not shown') ||
    lower.includes('evidence of') ||
    lower.includes('proof of') ||
    lower.includes('requirement') ||
    lower.includes('language:') ||
    lower.includes('experience with')
  ) {
    return false
  }
  return true
}

function SectionSuggestions({
  additions,
  bulletImprovements,
  missingSkills,
  missingProjects,
  placementSuggestions,
  count,
  document,
  onChange,
  appliedKeys,
  setAppliedKeys,
}: SectionSuggestionsProps) {
  const [open, setOpen] = useState(true)
  const timersRef = useRef<number[]>([])

  useEffect(() => {
    return () => {
      const win = typeof globalThis !== 'undefined' ? globalThis.window : undefined
      if (win) {
        timersRef.current.forEach((id) => win.clearTimeout(id))
      }
      timersRef.current = []
    }
  }, [])

  function highlightElement(selector: string) {
    const win = typeof globalThis !== 'undefined' ? globalThis.window : undefined
    if (!win) return
    const timer = win.setTimeout(() => {
      const doc = win.document
      if (!doc?.querySelector) return
      const el = doc.querySelector(selector)
      if (el) {
        el.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
        el.classList.add(
          'ring-2',
          'ring-emerald-500',
          'shadow-md',
          'shadow-emerald-500/20',
          'bg-emerald-50/60',
          'dark:bg-emerald-950/40',
        )
        const cleanupTimer = win.setTimeout(() => {
          el.classList.remove(
            'ring-2',
            'ring-emerald-500',
            'shadow-md',
            'shadow-emerald-500/20',
            'bg-emerald-50/60',
            'dark:bg-emerald-950/40',
          )
        }, 3000)
        timersRef.current.push(cleanupTimer)
      }
    }, 100)
    timersRef.current.push(timer)
  }

  function handleApplyBullet(bullet: BulletImprovement, key: string) {
    if (appliedKeys.has(key)) return
    const result = applyBulletImprovementToResume(document, bullet)
    onChange(result.updated)
    setAppliedKeys((prev: Set<string>) => new Set(prev).add(key))
    if (result.bulletId) {
      highlightElement(`[data-bullet-id="${result.bulletId}"]`)
    }
  }

  function handleAddMissingSkill(skill: string, key: string) {
    if (appliedKeys.has(key)) return
    const addition: ResumeAddition = {
      section: 'skills',
      add: skill,
      reason: 'Suggested skill for target role.',
    }
    const result = applyAdditionToResume(document, addition)
    onChange(result.updated)
    setAppliedKeys((prev: Set<string>) => new Set(prev).add(key))
    if (result.bulletId) {
      highlightElement(`[data-bullet-id="${result.bulletId}"]`)
    } else {
      highlightElement(`[data-section="skills"]`)
    }
  }

  const cleanSkills = missingSkills.filter(isCleanSkill)
  const guidanceNotes = missingSkills.filter((s) => !isCleanSkill(s))

  return (
    <details className="rounded-lg border border-amber-200 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-950/40 p-4" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary
        className="cursor-pointer select-none font-semibold text-amber-900 dark:text-amber-200 hover:text-amber-950 dark:hover:text-amber-100"
      >
        <span className="inline-flex items-center gap-2"><Lightbulb className="h-4 w-4" aria-hidden="true" /> {count} suggestion{count === 1 ? '' : 's'} for this section</span>
      </summary>
      <div className="mt-3 space-y-3 border-t border-amber-200 dark:border-amber-800/60 pt-3">
        <p className="text-xs leading-5 text-amber-800 dark:text-amber-300">Review these ideas, then apply or edit below when the details are accurate.</p>
        {placementSuggestions.map((suggestion, idx) => (
          <div key={`placement-${idx}`} className="rounded-md border border-amber-300 bg-white/70 dark:border-amber-800/60 dark:bg-slate-900/70 p-3 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300">Bring here from {suggestion.source_section}</p>
            <p className="mt-2 italic text-amber-900 dark:text-amber-200">“{suggestion.source_text}”</p>
            <p className="mt-2 text-amber-900 dark:text-amber-200">{suggestion.recommendation}</p>
            {suggestion.reason && <p className="mt-1 text-amber-800 dark:text-amber-300">{suggestion.reason}</p>}
            <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">Remove the original from {suggestion.source_section} only after you have recreated it here.</p>
          </div>
        ))}
        {additions.map((suggestion, idx) => (
          <div key={`addition-${idx}-${suggestion.add}`} className="rounded-md border border-amber-300/70 bg-white/70 dark:border-amber-800/60 dark:bg-slate-900/70 p-3 text-sm">
            <p className="font-medium text-amber-900 dark:text-amber-200">{suggestion.add}</p>
            {suggestion.reason && <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">{suggestion.reason}</p>}
          </div>
        ))}
        {bulletImprovements.map((improvement) => {
          const key = `bullet-${improvement.original}-${improvement.improved}`
          const isApplied =
            appliedKeys.has(key) ||
            (documentHasBullet(document, improvement.improved) && !documentHasBullet(document, improvement.original))
          return (
            <div key={key} className="border-t border-amber-200 dark:border-amber-800/60 pt-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase text-amber-800 dark:text-amber-300">Suggested bullet rewrite</p>
                <button
                  type="button"
                  onClick={() => handleApplyBullet(improvement, key)}
                  disabled={isApplied}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition-all shadow-sm ${
                    isApplied
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800 cursor-default'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20 active:scale-95'
                  }`}
                >
                  {isApplied ? (
                    <>
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Applied
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Apply
                    </>
                  )}
                </button>
              </div>
              <p className="mt-2 text-amber-800 dark:text-amber-300 line-through decoration-rose-400">{improvement.original}</p>
              <p className="mt-2 font-medium text-amber-950 dark:text-amber-100">{improvement.improved}</p>
              {improvement.reason && <p className="mt-1 text-amber-800 dark:text-amber-300">{improvement.reason}</p>}
            </div>
          )
        })}
        {cleanSkills.length > 0 && (
          <div>
            <p className="font-medium text-amber-900 dark:text-amber-200">Skills to add if truthful:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {cleanSkills.map((skill) => {
                const key = `skill-${skill}`
                const isApplied =
                  appliedKeys.has(key) ||
                  document.skills.some((g) => g.skills.some((s) => s.trim().toLowerCase() === skill.trim().toLowerCase()))
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => handleAddMissingSkill(skill, key)}
                    disabled={isApplied}
                    title={isApplied ? `${skill} added to skills` : `Click to add ${skill} to skills`}
                    className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-all ${
                      isApplied
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 cursor-default'
                        : 'border-amber-300 bg-white text-amber-900 hover:border-emerald-500 hover:bg-emerald-50/50 hover:text-emerald-900 dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200 dark:hover:border-emerald-500 dark:hover:bg-emerald-950/40 active:scale-95'
                    }`}
                  >
                    {isApplied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Plus className="h-3 w-3" aria-hidden="true" />}
                    {skill}
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {guidanceNotes.length > 0 && (
          <div>
            {cleanSkills.length === 0 && <p className="font-medium text-amber-900 dark:text-amber-200">Skills to add if truthful:</p>}
            <p className="text-xs font-semibold uppercase tracking-wide text-amber-800 dark:text-amber-300 mt-2">Job requirements to verify:</p>
            <ul className="mt-1 space-y-1.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              {guidanceNotes.map((note) => (
                <li key={note} className="rounded-md border border-amber-300/60 bg-white/60 dark:border-amber-800/60 dark:bg-slate-900/60 p-2.5">
                  • {note}
                </li>
              ))}
            </ul>
          </div>
        )}
        {missingProjects.length > 0 && (
          <div>
            <p className="font-medium text-amber-900 dark:text-amber-200">Projects to consider:</p>
            <ul className="mt-2 grid gap-2 text-sm text-amber-900 dark:text-amber-200">
              {missingProjects.map((project) => <li key={project}>• {project}</li>)}
            </ul>
          </div>
        )}
      </div>
    </details>
  )
}

function Field({
  label: fieldLabel,
  value,
  onChange,
  type = 'text',
  placeholder,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  placeholder?: string
}) {
  const inputId = useId()
  const isEndDate = fieldLabel.toLowerCase().includes('end date')
  const isPresent = value.trim().toLowerCase() === 'present'

  if (!isEndDate) {
    return (
      <label className="block min-w-0">
        <span className="journey-label !mb-1 !text-xs">{fieldLabel}</span>
        <input
          type={type}
          className={fieldClass}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      </label>
    )
  }

  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="journey-label !mb-0 !text-xs">
          {fieldLabel}
        </label>
        <button
          type="button"
          aria-pressed={isPresent}
          onClick={() => onChange(isPresent ? '' : 'Present')}
          title={isPresent ? 'Clear Present end date' : 'Set end date to Present'}
          className={`inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold transition-colors cursor-pointer ${
            isPresent
              ? 'bg-brand-600 text-white dark:bg-sky-500 dark:text-slate-950'
              : 'border border-border-theme bg-surface text-content-muted hover:border-brand-400 hover:text-brand-700 dark:hover:text-sky-300'
          }`}
        >
          Present
        </button>
      </div>
      <input
        id={inputId}
        type={type}
        className={fieldClass}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

function CommaListField({
  label: fieldLabel,
  ariaLabel,
  values,
  placeholder,
  showChips = false,
  onChange,
}: {
  label?: string
  ariaLabel?: string
  values: string[]
  placeholder?: string
  showChips?: boolean
  onChange: (values: string[]) => void
}) {
  const canonical = values.join(', ')
  const [draft, setDraft] = useState(canonical)

  // Keep what the user is typing (including trailing spaces/commas); only adopt
  // outside edits such as applied AI proposals, entry switches, or a fresh load.
  useEffect(() => {
    setDraft((current) => (commaList(current).join(', ') === canonical ? current : canonical))
  }, [canonical])

  const removeChip = (indexToRemove: number) => {
    const nextValues = values.filter((_, idx) => idx !== indexToRemove)
    setDraft(nextValues.join(', '))
    onChange(nextValues)
  }

  const control = (
    <div className="grid grid-cols-1 min-w-0 gap-1.5">
      <input
        type="text"
        aria-label={fieldLabel ? undefined : ariaLabel}
        className={fieldClass}
        value={draft}
        placeholder={placeholder}
        onChange={(event) => {
          setDraft(event.target.value)
          onChange(commaList(event.target.value))
        }}
        onBlur={() => setDraft(commaList(draft).join(', '))}
      />
      {showChips && values.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" data-testid="skill-chip-list">
          {values.map((skill, chipIdx) => (
            <span
              key={`${skill}-${chipIdx}`}
              className="inline-flex items-center gap-1 rounded-md border border-border-theme bg-surface-subtle px-2 py-0.5 text-xs font-medium text-content-secondary"
            >
              <span>{skill}</span>
              <button
                type="button"
                aria-label={`Remove ${skill}`}
                title={`Remove ${skill}`}
                onClick={() => removeChip(chipIdx)}
                className="inline-flex h-4 w-4 items-center justify-center rounded text-content-muted hover:bg-surface-hover hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )

  if (!fieldLabel) return control
  return <label className="block min-w-0"><span className="journey-label !mb-1 !text-xs">{fieldLabel}</span>{control}</label>
}

function InlineVaultSectionCards({
  additions,
  metricPrompts,
  onApplyAddition,
  onDismiss,
}: {
  additions: VaultAddition[]
  metricPrompts: MetricPrompt[]
  onApplyAddition?: (addition: VaultAddition) => void
  onDismiss?: (key: string) => void
}) {
  if (additions.length === 0 && metricPrompts.length === 0) return null

  return (
    <div className="grid grid-cols-1 min-w-0 gap-2.5" role="region" aria-label="Career Vault inline suggestions">
      {additions.map((addition) => {
        const key = vaultAdditionKey(addition)
        return (
          <div
            key={key}
            className="rounded-xl border border-brand-200 dark:border-sky-800/70 bg-brand-50/50 dark:bg-sky-950/30 p-3 text-xs space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-brand-800 dark:text-sky-200">
                <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Career Vault highlight · {addition.entry_title}</span>
              </span>
              {onDismiss && (
                <button
                  type="button"
                  aria-label={`Dismiss Vault highlight for ${addition.entry_title}`}
                  onClick={() => onDismiss(key)}
                  className="inline-flex h-6 w-6 items-center justify-center rounded-md text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <p className="rounded-lg border border-border-theme bg-surface px-2.5 py-2 text-sm text-content-primary">
              {addition.bullet}
            </p>
            {addition.reason && <p className="text-[11px] text-content-muted">{addition.reason}</p>}
            <div className="flex flex-wrap items-center gap-2">
              {onApplyAddition && (
                <button
                  type="button"
                  onClick={() => onApplyAddition(addition)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add bullet to resume</span>
                </button>
              )}
              {onDismiss && (
                <button
                  type="button"
                  onClick={() => onDismiss(key)}
                  className="rounded-lg px-2 py-1 text-xs font-medium text-content-muted hover:text-content-primary cursor-pointer"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )
      })}
      {metricPrompts.map((prompt) => {
        const key = metricPromptKey(prompt)
        return (
          <div
            key={key}
            className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/30 p-3 text-xs space-y-1.5"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-900 dark:text-amber-200">
                <Lightbulb className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Metric prompt · {prompt.project_name}</span>
              </span>
              {onDismiss && (
                <button
                  type="button"
                  aria-label={`Dismiss metric prompt for ${prompt.project_name}`}
                  onClick={() => onDismiss(key)}
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-amber-800/70 hover:bg-amber-100 dark:text-amber-300/80 dark:hover:bg-amber-900/50 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
            <p className="text-amber-950 dark:text-amber-100 leading-relaxed">{prompt.question}</p>
            {prompt.suggested_metric_types.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {prompt.suggested_metric_types.map((metricType) => (
                  <span
                    key={metricType}
                    className="rounded border border-amber-300/70 dark:border-amber-800 bg-surface px-1.5 py-0.5 text-[10px] font-medium text-content-secondary"
                  >
                    {metricType}
                  </span>
                ))}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function InlineBulletHighlightCard({
  suggestion,
  onApply,
  onDismiss,
}: {
  suggestion: CanvasBulletSuggestion
  onApply?: (suggestion: CanvasBulletSuggestion) => void
  onDismiss?: (key: string) => void
}) {
  const sourceLabel =
    suggestion.source === 'trim'
      ? `AI trim for 1-page fit${suggestion.linesSaved ? ` (saves ~${suggestion.linesSaved} lines)` : ''}`
      : suggestion.source === 'vault'
        ? 'Vault metric upgrade'
        : suggestion.source === 'tailor'
          ? 'Job match rewrite'
          : 'Resume review rewrite'

  return (
    <div
      role="region"
      aria-label="Inline AI bullet suggestion"
      data-testid={`inline-bullet-suggestion-${suggestion.bulletId}`}
      className="mt-2 ml-4.5 rounded-xl border border-amber-300/80 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs space-y-2"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-900/70 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200">
          <Sparkles className="h-3 w-3" aria-hidden="true" />
          <span>{sourceLabel}</span>
        </span>
        {onDismiss && (
          <button
            type="button"
            aria-label="Dismiss bullet suggestion"
            onClick={() => onDismiss(suggestion.key)}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md text-content-muted hover:bg-surface-hover hover:text-content-primary cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <p className="rounded-lg border border-emerald-200/80 dark:border-emerald-800/60 bg-surface px-2.5 py-2 text-sm font-medium leading-relaxed text-content-primary">
        {suggestion.improvement.improved}
      </p>

      {suggestion.vaultExcerpt && (
        <p className="rounded-lg bg-surface-subtle px-2.5 py-1.5 text-[11px] leading-relaxed text-content-secondary">
          <span className="font-semibold text-content-primary">Vault note:</span> {suggestion.vaultExcerpt}
        </p>
      )}

      {suggestion.metricsAdded && suggestion.metricsAdded.length > 0 && (
        <div className="flex flex-wrap items-center gap-1">
          {suggestion.metricsAdded.map((metric) => (
            <span
              key={metric}
              className="rounded border border-emerald-300/70 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:text-emerald-300"
            >
              {metric}
            </span>
          ))}
        </div>
      )}

      {suggestion.improvement.reason && (
        <p className="text-[11px] leading-relaxed text-content-muted">{suggestion.improvement.reason}</p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        {onApply && (
          <button
            type="button"
            onClick={() => onApply(suggestion)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Apply rewrite</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={() => onDismiss(suggestion.key)}
            className="rounded-lg px-2 py-1 text-xs font-medium text-content-muted hover:text-content-primary cursor-pointer"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  )
}

function AchievementsList({
  achievements,
  flexible = false,
  aiHighlights,
  onApplyBulletSuggestion,
  onDismissAiSuggestion,
  onRewriteBullet,
  hasActiveJd = false,
  onChange,
}: {
  achievements: StructuredResume['achievements']
  flexible?: boolean
  aiHighlights?: CanvasAiHighlights | null
  onApplyBulletSuggestion?: (suggestion: CanvasBulletSuggestion) => void
  onDismissAiSuggestion?: (key: string) => void
  onRewriteBullet?: (params: BulletAiRewriteParams) => Promise<InlineBulletRewriteResponse | null>
  hasActiveJd?: boolean
  onChange: (achievements: StructuredResume['achievements']) => void
}) {
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const [rewritingId, setRewritingId] = useState<string | null>(null)
  const [rewriteResults, setRewriteResults] = useState<
    Record<string, { action: InlineBulletRewriteAction; result: InlineBulletRewriteResponse }>
  >({})
  const [rewriteErrors, setRewriteErrors] = useState<Record<string, string>>({})
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({})
  const list = achievements ?? []

  async function runAchievementRewrite(entryId: string, textValue: string, action: InlineBulletRewriteAction) {
    if (!onRewriteBullet || !textValue.trim()) return
    setRewritingId(entryId)
    setRewriteErrors((prev) => {
      if (!(entryId in prev)) return prev
      const next = { ...prev }
      delete next[entryId]
      return next
    })
    try {
      const response = await onRewriteBullet({
        bulletText: textValue,
        action,
        section: 'achievements',
      })
      if (response) {
        setRewriteResults((prev) => ({ ...prev, [entryId]: { action, result: response } }))
      }
    } catch (caught) {
      setRewriteErrors((prev) => ({
        ...prev,
        [entryId]: caught instanceof Error ? caught.message : 'Could not rewrite this item right now.',
      }))
    } finally {
      setRewritingId((current) => (current === entryId ? null : current))
    }
  }

  const formatActiveAchievement = (marker: '**' | '*', targetId?: string) => {
    const activeId = targetId ?? focusedId ?? list[list.length - 1]?.id
    if (!activeId) return
    const target = list.find((a) => a.id === activeId)
    if (!target) return
    const el = textareaRefs.current[activeId]
    const start = el ? el.selectionStart ?? target.text.length : target.text.length
    const end = el ? el.selectionEnd ?? target.text.length : target.text.length
    const result = applyMarkdownWrap(target.text, start, end, marker)
    onChange(list.map((item) => (item.id === activeId ? { ...item, text: result.text } : item)))
    queueMicrotask(() => {
      const node = textareaRefs.current[activeId]
      if (!node) return
      node.focus()
      node.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  return (
    <div className="grid grid-cols-1 min-w-0 gap-2.5">
      {list.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-content-muted">
            (Awards, scholarships, hackathons, or publications)
          </span>
          <div className="inline-flex items-center gap-0.5 rounded-md border border-border-theme bg-surface-subtle p-0.5 text-[11px] font-mono">
            <button
              type="button"
              aria-label="Bold Achievements"
              title="Wrap selection in **bold** (Cmd/Ctrl+B)"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => formatActiveAchievement('**')}
              className="rounded px-1.5 py-0.5 font-semibold text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-colors cursor-pointer"
            >
              **bold**
            </button>
            <button
              type="button"
              aria-label="Italic Achievements"
              title="Wrap selection in *italic* (Cmd/Ctrl+I)"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => formatActiveAchievement('*')}
              className="rounded px-1.5 py-0.5 italic text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-colors cursor-pointer"
            >
              *italic*
            </button>
          </div>
        </div>
      )}
      {list.map((entry, index) => {
        const lengthHint = analyzeBulletLength(entry.text)
        const showLengthHint = Boolean(lengthHint) && (focusedId === entry.id || lengthHint?.tone === 'warn')
        return (
          <div
            key={entry.id}
            data-entry-id={entry.id}
            data-bullet-id={entry.id}
            className="group grid min-w-0 gap-2 border-b border-border-theme pb-3 sm:grid-cols-[minmax(0,1fr)_10rem_auto] items-start transition-colors duration-150 ease-out rounded-lg p-1"
          >
            <div className="min-w-0">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  data-testid="bullet-marker"
                  className="mt-3.5 flex h-2 w-2 shrink-0 rounded-full bg-slate-500 dark:bg-slate-400 group-focus-within:bg-brand-500 dark:group-focus-within:bg-brand-400 group-focus-within:scale-125 transition-all"
                  aria-hidden="true"
                />
                <textarea
                  ref={(node) => {
                    textareaRefs.current[entry.id] = node
                  }}
                  aria-label={`Achievement ${index + 1}`}
                  className="journey-input min-h-20 resize-y flex-1"
                  value={entry.text}
                  placeholder="Won first place at the 2026 campus hackathon"
                  onFocus={() => setFocusedId(entry.id)}
                  onBlur={() => setFocusedId((current) => (current === entry.id ? null : current))}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
                      const key = event.key.toLowerCase()
                      if (key === 'b') {
                        event.preventDefault()
                        formatActiveAchievement('**', entry.id)
                      } else if (key === 'i') {
                        event.preventDefault()
                        formatActiveAchievement('*', entry.id)
                      }
                    }
                  }}
                  onChange={(event) =>
                    onChange(list.map((item, idx) => (idx === index ? { ...item, text: event.target.value } : item)))
                  }
                />
              </div>
              {showLengthHint && lengthHint && (
                <p
                  data-testid={`bullet-length-hint-${entry.id}`}
                  className={`mt-1 pl-4.5 text-[11px] font-medium tabular-nums ${
                    lengthHint.tone === 'warn'
                      ? 'text-amber-700 dark:text-amber-300'
                      : lengthHint.tone === 'good'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-content-muted'
                  }`}
                >
                  {lengthHint.label}
                </p>
              )}
              {rewriteErrors[entry.id] && (
                <p role="alert" className="mt-1.5 ml-4.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 text-xs text-rose-800 dark:text-rose-200">
                  {rewriteErrors[entry.id]}
                </p>
              )}
              {rewriteResults[entry.id] ? (
                <InlineBulletRewriteCard
                  result={rewriteResults[entry.id].result}
                  action={rewriteResults[entry.id].action}
                  loading={rewritingId === entry.id}
                  onApply={() => {
                    const improvedText = rewriteResults[entry.id].result.improved
                    onChange(list.map((item) => (item.id === entry.id ? { ...item, text: improvedText } : item)))
                    setRewriteResults((prev) => {
                      const next = { ...prev }
                      delete next[entry.id]
                      return next
                    })
                  }}
                  onRetry={() => void runAchievementRewrite(entry.id, entry.text, rewriteResults[entry.id].action)}
                  onDismiss={() =>
                    setRewriteResults((prev) => {
                      const next = { ...prev }
                      delete next[entry.id]
                      return next
                    })
                  }
                />
              ) : aiHighlights?.byBulletId.get(entry.id) ? (
                <InlineBulletHighlightCard
                  suggestion={aiHighlights.byBulletId.get(entry.id)!}
                  onApply={onApplyBulletSuggestion}
                  onDismiss={onDismissAiSuggestion}
                />
              ) : null}
            </div>
            <input
              aria-label={`Achievement ${index + 1} URL`}
              type="url"
              className="journey-input"
              value={text(entry.url)}
              placeholder="Optional evidence URL"
              onChange={(event) =>
                onChange(list.map((item, idx) => (idx === index ? { ...item, url: event.target.value || null } : item)))
              }
            />
            <div className="flex flex-wrap gap-1 pt-0.5">
              {onRewriteBullet && (
                <BulletAiTrigger
                  bulletLabel={`Achievement ${index + 1}`}
                  bulletText={entry.text}
                  loading={rewritingId === entry.id}
                  hasActiveJd={hasActiveJd}
                  onSelectAction={(action) => void runAchievementRewrite(entry.id, entry.text, action)}
                />
              )}
              {flexible && (
                <>
                  <IconButton
                    label={`Move Achievement ${index + 1} earlier`}
                    disabled={index === 0}
                    onClick={() => onChange(moveItem(list, index, -1))}
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Move Achievement ${index + 1} later`}
                    disabled={index === list.length - 1}
                    onClick={() => onChange(moveItem(list, index, 1))}
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={`Duplicate Achievement ${index + 1}`}
                    onClick={() => {
                      const next = [...list]
                      next.splice(index + 1, 0, { ...structuredClone(entry), id: id('achievement') })
                      onChange(next)
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  </IconButton>
                </>
              )}
              <RemoveButton
                compact={flexible}
                label={`Remove Achievement ${index + 1}`}
                onClick={() => onChange(list.filter((_, idx) => idx !== index))}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function RoleTitleField({ entryId, value, bold, onChange, onBoldChange }: { entryId: string; value: string; bold: boolean; onChange: (value: string) => void; onBoldChange: (value: boolean) => void }) {
  const inputId = `${entryId}-title`
  return <div><label className="journey-label !mb-1 !text-xs" htmlFor={inputId}>Role or title</label><div className="grid grid-cols-[minmax(0,1fr)_2.375rem] gap-1.5"><input id={inputId} className={fieldClass} value={value} placeholder={fieldPlaceholder('title')} onChange={(event) => onChange(event.target.value)} /><button type="button" aria-label="Bold role title" aria-pressed={bold} title={bold ? 'Turn off bold role title' : 'Bold role title'} onClick={() => onBoldChange(!bold)} className="journey-tab !min-h-9.5 h-9.5 w-9.5 px-2"><Bold className="h-3.5 w-3.5" aria-hidden="true" /></button></div></div>
}

function Entries({
  title,
  headingControl,
  extraHeaderAction,
  addLabel,
  onAdd,
  itemCount = 0,
  allExpanded = true,
  onToggleAll,
  onOpenVaultDrawer,
  children,
}: {
  title: string
  headingControl?: React.ReactNode
  extraHeaderAction?: React.ReactNode
  addLabel: string
  onAdd: () => void
  itemCount?: number
  allExpanded?: boolean
  onToggleAll?: () => void
  onOpenVaultDrawer?: () => void
  children: React.ReactNode
}) {
  return (
    <div className="grid grid-cols-1 min-w-0 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h2 className="journey-heading">{title}</h2>
          {headingControl}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {extraHeaderAction}
          {itemCount >= 1 && onToggleAll && (
            <button
              type="button"
              aria-expanded={allExpanded}
              onClick={onToggleAll}
              className="inline-flex min-h-8 items-center rounded-lg px-2.5 py-1 text-xs font-medium text-content-muted hover:bg-surface-hover hover:text-content-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 cursor-pointer"
            >
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          )}
          <button type="button" onClick={onAdd} className="journey-btn-quiet !min-h-8 !py-1 !px-2.5 text-xs no-underline">
            <Plus className="h-3.5 w-3.5" aria-hidden="true" /> {addLabel}
          </button>
        </div>
      </div>
      {itemCount === 0 ? (
        <div
          data-testid={`empty-section-${title.toLowerCase().replace(/\s+/g, '-')}`}
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border-theme bg-surface-subtle/70 px-4 py-3.5 text-xs text-content-secondary"
        >
          <span>No {title.toLowerCase()} entries added yet.</span>
          <div className="flex flex-wrap items-center gap-2">
            {onOpenVaultDrawer && (
              <button
                type="button"
                onClick={onOpenVaultDrawer}
                className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface px-2.5 py-1 text-xs font-medium text-content-secondary hover:border-brand-400 hover:text-brand-700 dark:hover:text-sky-300 cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Browse Career Vault</span>
              </button>
            )}
            <button
              type="button"
              onClick={onAdd}
              className="inline-flex items-center gap-1 rounded-lg border border-border-theme bg-surface px-2.5 py-1 text-xs font-semibold text-brand-600 hover:border-brand-400 hover:text-brand-700 dark:text-sky-400 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{addLabel} (first item)</span>
            </button>
          </div>
        </div>
      ) : (
        children
      )}
    </div>
  )
}

function Entry({
  entryId,
  title,
  summaryMeta,
  expanded = true,
  onToggleExpand,
  onRevealFromFind,
  onRemove,
  flexible = false,
  index = 0,
  count = 1,
  onMove,
  onDuplicate,
  children,
}: {
  entryId?: string
  title: string
  summaryMeta?: string
  expanded?: boolean
  onToggleExpand?: () => void
  onRevealFromFind?: () => void
  onRemove: () => void
  flexible?: boolean
  index?: number
  count?: number
  onMove?: (offset: -1 | 1) => void
  onDuplicate?: () => void
  children: React.ReactNode
}) {
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const bodyId = useId()

  // Native Find-in-Page (`beforematch`) expands hidden="until-found" entries automatically
  useEffect(() => {
    const el = bodyRef.current
    if (!el || !onRevealFromFind) return
    const handleBeforeMatch = () => onRevealFromFind()
    el.addEventListener('beforematch', handleBeforeMatch)
    return () => el.removeEventListener('beforematch', handleBeforeMatch)
  }, [onRevealFromFind])

  return (
    <section
      data-entry-id={entryId}
      className="grid grid-cols-1 min-w-0 rounded-xl border border-border-theme bg-surface-subtle transition-shadow duration-200"
    >
      <div className={`flex min-w-0 items-center justify-between gap-2 px-3.5 ${expanded ? 'pt-3 pb-2' : 'py-2.5'}`}>
        <h3 className="min-w-0 flex-1">
          {onToggleExpand ? (
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={bodyId}
              onClick={onToggleExpand}
              className="group flex w-full min-w-0 items-center gap-2 rounded-lg py-0.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 shrink-0 text-content-muted transition-transform duration-150 motion-reduce:transition-none ${
                  expanded ? 'rotate-0' : '-rotate-90'
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className="journey-subheading block truncate group-hover:text-brand-700 dark:group-hover:text-sky-300 transition-colors">
                  {title}
                </span>
                {summaryMeta && (
                  <span className="block truncate text-xs font-normal text-content-muted">
                    {summaryMeta}
                  </span>
                )}
              </span>
            </button>
          ) : (
            <span className="journey-subheading block min-w-0 truncate">{title}</span>
          )}
        </h3>
        <div className="flex shrink-0 items-center gap-1">
          {flexible && onMove && (
            <>
              <IconButton label={`Move ${title} earlier`} disabled={index === 0} onClick={() => onMove(-1)}>
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </IconButton>
              <IconButton label={`Move ${title} later`} disabled={index === count - 1} onClick={() => onMove(1)}>
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </IconButton>
            </>
          )}
          {flexible && onDuplicate && (
            <IconButton label={`Duplicate ${title}`} onClick={onDuplicate}>
              <Copy className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          )}
          <RemoveButton onClick={onRemove} compact={flexible} label={`Remove ${title}`} />
        </div>
      </div>
      <div
        ref={bodyRef}
        id={bodyId}
        hidden={expanded ? undefined : ('until-found' as unknown as boolean)}
        className={
          expanded
            ? 'grid grid-cols-1 min-w-0 gap-4 border-t border-border-theme/70 px-4 pb-4 pt-3.5'
            : 'hidden'
        }
      >
        {children}
      </div>
    </section>
  )
}

function BulletEditor({
  label: bulletLabel,
  section = 'experience',
  entryTitle,
  entrySubtitle,
  bullets,
  flexible = false,
  aiHighlights,
  onApplyBulletSuggestion,
  onDismissAiSuggestion,
  onRewriteBullet,
  onApplyAiBullets,
  onSaveBulletToVault,
  vaultRawContent,
  hasActiveJd = false,
  onChange,
}: {
  label: string
  section?: string
  entryTitle?: string | null
  entrySubtitle?: string | null
  bullets: StructuredResumeBullet[]
  flexible?: boolean
  aiHighlights?: CanvasAiHighlights | null
  onApplyBulletSuggestion?: (suggestion: CanvasBulletSuggestion) => void
  onDismissAiSuggestion?: (key: string) => void
  onRewriteBullet?: (params: BulletAiRewriteParams) => Promise<InlineBulletRewriteResponse | null>
  onApplyAiBullets?: (bullets: StructuredResumeBullet[]) => void
  onSaveBulletToVault?: (item: VaultAppendItem) => Promise<boolean>
  vaultRawContent?: string | null
  hasActiveJd?: boolean
  onChange: (bullets: StructuredResumeBullet[]) => void
}) {
  const [focusedBulletId, setFocusedBulletId] = useState<string | null>(null)
  const [rewritingId, setRewritingId] = useState<string | null>(null)
  const [savingVaultId, setSavingVaultId] = useState<string | null>(null)
  const [savedVaultIds, setSavedVaultIds] = useState<Set<string>>(() => new Set())
  const [rewriteResults, setRewriteResults] = useState<
    Record<string, { action: InlineBulletRewriteAction; result: InlineBulletRewriteResponse }>
  >({})
  const [rewriteErrors, setRewriteErrors] = useState<Record<string, string>>({})
  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({})
  const { highlightedBulletId, revealBullet } = useBulletReveal(bullets, textareaRefs)

  function handleAddBullet() {
    const lastBullet = bullets[bullets.length - 1]
    if (lastBullet && !lastBullet.text.trim()) {
      revealBullet(lastBullet.id)
      return
    }
    const newBulletId = id('bullet')
    onChange([...bullets, { id: newBulletId, text: '' }])
    revealBullet(newBulletId)
  }

  async function handleSaveSingleBulletToVault(bulletId: string, bulletText: string) {
    if (!onSaveBulletToVault || !bulletText.trim() || savingVaultId === bulletId) return
    setSavingVaultId(bulletId)
    try {
      const ok = await onSaveBulletToVault({
        bullet: bulletText.trim(),
        section,
        entry_title: entryTitle ?? null,
      })
      if (ok) {
        setSavedVaultIds((prev) => new Set([...prev, bulletId]))
      }
    } finally {
      setSavingVaultId((current) => (current === bulletId ? null : current))
    }
  }

  async function runBulletRewrite(bulletId: string, bulletText: string, action: InlineBulletRewriteAction) {
    if (!onRewriteBullet || !bulletText.trim()) return
    setRewritingId(bulletId)
    setRewriteErrors((prev) => {
      if (!(bulletId in prev)) return prev
      const next = { ...prev }
      delete next[bulletId]
      return next
    })
    try {
      const response = await onRewriteBullet({
        bulletText,
        action,
        section,
        entryTitle,
        entrySubtitle,
      })
      if (response) {
        setRewriteResults((prev) => ({ ...prev, [bulletId]: { action, result: response } }))
      }
    } catch (caught) {
      setRewriteErrors((prev) => ({
        ...prev,
        [bulletId]: caught instanceof Error ? caught.message : 'Could not rewrite this bullet right now.',
      }))
    } finally {
      setRewritingId((current) => (current === bulletId ? null : current))
    }
  }
  const isEducation = bulletLabel.toLowerCase().includes('education')
  const placeholder = isEducation
    ? 'Relevant coursework, academic honor, or key thesis milestone...'
    : 'Accomplished [X] as measured by [Y], by doing [Z]...'
  const helperText = isEducation
    ? 'Academic achievements, coursework, honors, or thesis milestones'
    : 'XYZ formula: Accomplished [X], measured by [Y], by doing [Z]'

  const formatActiveBullet = (marker: '**' | '*', targetBulletId?: string) => {
    const activeId = targetBulletId ?? focusedBulletId ?? bullets[bullets.length - 1]?.id
    if (!activeId) return
    const targetBullet = bullets.find((b) => b.id === activeId)
    if (!targetBullet) return
    const el = textareaRefs.current[activeId]
    const start = el ? el.selectionStart ?? targetBullet.text.length : targetBullet.text.length
    const end = el ? el.selectionEnd ?? targetBullet.text.length : targetBullet.text.length
    const result = applyMarkdownWrap(targetBullet.text, start, end, marker)
    onChange(bullets.map((item) => (item.id === activeId ? { ...item, text: result.text } : item)))
    queueMicrotask(() => {
      const node = textareaRefs.current[activeId]
      if (!node) return
      node.focus()
      node.setSelectionRange(result.selectionStart, result.selectionEnd)
    })
  }

  return (
    <div className="grid grid-cols-1 min-w-0 gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-content-secondary">{bulletLabel}</span>
          <span className="text-xs text-content-muted">
            ({helperText})
          </span>
          <div className="inline-flex items-center gap-0.5 rounded-md border border-border-theme bg-surface-subtle p-0.5 text-[11px] font-mono">
            <button
              type="button"
              aria-label={`Bold ${bulletLabel}`}
              title="Wrap selection in **bold** (Cmd/Ctrl+B)"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => formatActiveBullet('**')}
              className="rounded px-1.5 py-0.5 font-semibold text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-colors cursor-pointer"
            >
              **bold**
            </button>
            <button
              type="button"
              aria-label={`Italic ${bulletLabel}`}
              title="Wrap selection in *italic* (Cmd/Ctrl+I)"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => formatActiveBullet('*')}
              className="rounded px-1.5 py-0.5 italic text-content-secondary hover:bg-surface-hover hover:text-content-primary transition-colors cursor-pointer"
            >
              *italic*
            </button>
          </div>
        </div>
        <button type="button" className="journey-btn-quiet no-underline" onClick={handleAddBullet}>
          <Plus className="h-4 w-4" aria-hidden="true" /> Add bullet
        </button>
      </div>
      {bullets.map((bullet, index) => {
        const lengthHint = analyzeBulletLength(bullet.text)
        const siblingTexts = bullets.filter((item) => item.id !== bullet.id).map((item) => item.text)
        const earlierSiblings = bullets.slice(0, index).map((item) => item.text)
        const coach = analyzeBulletCoach(bullet.text, siblingTexts, {
          skipMetricsCheck: isEducation,
          isLong: lengthHint?.tone === 'warn',
          earlierSiblings,
        })
        const hasOpenAiCard = Boolean(rewriteResults[bullet.id] || aiHighlights?.byBulletId.get(bullet.id))
        const showLengthHint = Boolean(lengthHint) && (focusedBulletId === bullet.id || lengthHint?.tone === 'warn')
        const showCoachTip =
          Boolean(coach.tip) &&
          !hasOpenAiCard &&
          (focusedBulletId === bullet.id || coach.tip?.tone === 'warn')
        const alreadyInVault =
          savedVaultIds.has(bullet.id) || (vaultRawContent ? isBulletInVault(bullet.text, vaultRawContent) : false)
        const isHighlighted = highlightedBulletId === bullet.id
        return (
          <div
            key={bullet.id}
            data-bullet-id={bullet.id}
            data-highlighted={isHighlighted ? 'true' : undefined}
            className={`group grid gap-2 md:grid-cols-[minmax(0,1fr)_auto] items-start transition-all duration-300 rounded-lg p-1 ${
              isHighlighted
                ? 'ring-2 ring-brand-500/80 dark:ring-sky-400/80 bg-brand-50/60 dark:bg-sky-950/35 shadow-sm shadow-brand-500/15'
                : ''
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  data-testid="bullet-marker"
                  className="mt-3.5 flex h-2 w-2 shrink-0 rounded-full bg-slate-500 dark:bg-slate-400 group-focus-within:bg-brand-500 dark:group-focus-within:bg-brand-400 group-focus-within:scale-125 transition-all"
                  aria-hidden="true"
                />
                <textarea
                  ref={(node) => {
                    textareaRefs.current[bullet.id] = node
                    autoResizeBulletTextarea(node)
                  }}
                  rows={2}
                  aria-label={`${bulletLabel} ${index + 1}`}
                  className="journey-input !min-h-14 !py-1.5 !px-3 !text-sm resize-y flex-1"
                  placeholder={placeholder}
                  value={bullet.text}
                  onFocus={() => setFocusedBulletId(bullet.id)}
                  onBlur={() => setFocusedBulletId((current) => (current === bullet.id ? null : current))}
                  onKeyDown={(event) => {
                    if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey) {
                      const key = event.key.toLowerCase()
                      if (key === 'b') {
                        event.preventDefault()
                        formatActiveBullet('**', bullet.id)
                      } else if (key === 'i') {
                        event.preventDefault()
                        formatActiveBullet('*', bullet.id)
                      } else if (event.key === 'Enter') {
                        event.preventDefault()
                        const newBulletId = id('bullet')
                        const next = [...bullets]
                        next.splice(index + 1, 0, { id: newBulletId, text: '' })
                        onChange(next)
                        revealBullet(newBulletId)
                      }
                    }
                  }}
                  onChange={(event) => {
                    autoResizeBulletTextarea(event.currentTarget)
                    onChange(bullets.map((item) => item.id === bullet.id ? { ...item, text: event.target.value } : item))
                  }}
                />
              </div>
              {(showLengthHint || showCoachTip) && (
                <div className="mt-1 pl-4.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-medium">
                  {showLengthHint && lengthHint && (
                    <span
                      data-testid={`bullet-length-hint-${bullet.id}`}
                      className={`tabular-nums ${
                        lengthHint.tone === 'warn'
                          ? 'text-amber-700 dark:text-amber-300'
                          : lengthHint.tone === 'good'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-content-muted'
                      }`}
                    >
                      {lengthHint.label}
                    </span>
                  )}
                  {showCoachTip && coach.tip && (
                    <span
                      data-testid={`bullet-coach-${bullet.id}`}
                      className="inline-flex flex-wrap items-center gap-1.5"
                    >
                      {coach.tip.kind !== 'long_bullet' && (
                        <span
                          className={
                            coach.tip.tone === 'warn'
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-content-muted'
                          }
                        >
                          {coach.tip.message}
                        </span>
                      )}
                      {coach.tip.kind === 'duplicate_bullet' && (
                        <button
                          type="button"
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => onChange(bullets.filter((item) => item.id !== bullet.id))}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/40 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 hover:bg-rose-100/80 dark:text-rose-300 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                          <span>Remove duplicate</span>
                        </button>
                      )}
                      {onRewriteBullet && coach.tip.aiAction && coach.tip.aiLabel && (
                        <button
                          type="button"
                          disabled={rewritingId === bullet.id}
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={() => void runBulletRewrite(bullet.id, bullet.text, coach.tip!.aiAction!)}
                          className="inline-flex items-center gap-1 rounded-md border border-brand-200 dark:border-sky-800/70 bg-brand-50/70 dark:bg-sky-950/40 px-1.5 py-0.5 text-[11px] font-semibold text-brand-700 hover:bg-brand-100/80 dark:text-sky-300 dark:hover:bg-sky-900/50 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {rewritingId === bullet.id ? (
                            <LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                          ) : (
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{coach.tip.aiLabel}</span>
                        </button>
                      )}
                    </span>
                  )}
                </div>
              )}
              {rewriteErrors[bullet.id] && (
                <p role="alert" className="mt-1.5 ml-4.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-2.5 py-1.5 text-xs text-rose-800 dark:text-rose-200">
                  {rewriteErrors[bullet.id]}
                </p>
              )}
              {rewriteResults[bullet.id] ? (
                <InlineBulletRewriteCard
                  result={rewriteResults[bullet.id].result}
                  action={rewriteResults[bullet.id].action}
                  loading={rewritingId === bullet.id}
                  onApply={() => {
                    const improvedText = rewriteResults[bullet.id].result.improved
                    const nextBullets = bullets.map((item) => (item.id === bullet.id ? { ...item, text: improvedText } : item))
                    if (onApplyAiBullets) {
                      onApplyAiBullets(nextBullets)
                    } else {
                      onChange(nextBullets)
                    }
                    setRewriteResults((prev) => {
                      const next = { ...prev }
                      delete next[bullet.id]
                      return next
                    })
                  }}
                  onRetry={() => void runBulletRewrite(bullet.id, bullet.text, rewriteResults[bullet.id].action)}
                  onDismiss={() =>
                    setRewriteResults((prev) => {
                      const next = { ...prev }
                      delete next[bullet.id]
                      return next
                    })
                  }
                />
              ) : aiHighlights?.byBulletId.get(bullet.id) ? (
                <InlineBulletHighlightCard
                  suggestion={aiHighlights.byBulletId.get(bullet.id)!}
                  onApply={onApplyBulletSuggestion}
                  onDismiss={onDismissAiSuggestion}
                />
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1 shrink-0 pt-0.5">
              {onRewriteBullet && (
                <BulletAiTrigger
                  bulletLabel={`${bulletLabel} ${index + 1}`}
                  bulletText={bullet.text}
                  loading={rewritingId === bullet.id}
                  hasActiveJd={hasActiveJd}
                  onSelectAction={(action) => void runBulletRewrite(bullet.id, bullet.text, action)}
                />
              )}
              {!isEducation && onSaveBulletToVault && (
                <button
                  type="button"
                  disabled={savingVaultId === bullet.id || alreadyInVault || bullet.text.trim().length < 12}
                  aria-label={
                    alreadyInVault
                      ? `${bulletLabel} ${index + 1} saved in Career Vault`
                      : `Save ${bulletLabel} ${index + 1} to Career Vault`
                  }
                  title={
                    alreadyInVault
                      ? 'Already saved in Career Vault'
                      : coach.hasMetric
                        ? 'Save this quantified bullet to Career Vault'
                        : 'Save bullet to Career Vault'
                  }
                  onClick={() => void handleSaveSingleBulletToVault(bullet.id, bullet.text)}
                  className={`journey-btn-quiet !min-h-8 h-8 w-8 px-1.5 no-underline disabled:opacity-45 ${
                    alreadyInVault
                      ? 'text-emerald-600 dark:text-emerald-400 !opacity-80'
                      : coach.hasMetric
                        ? 'text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 dark:hover:text-emerald-300'
                        : 'text-content-muted hover:text-brand-700 dark:hover:text-sky-300'
                  }`}
                >
                  {savingVaultId === bullet.id ? (
                    <LoaderCircle className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  ) : alreadyInVault ? (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
              {flexible && (
                <>
                  <IconButton label={`Move ${bulletLabel} ${index + 1} earlier`} disabled={index === 0} onClick={() => onChange(moveItem(bullets, index, -1))}><ArrowUp className="h-4 w-4" aria-hidden="true" /></IconButton>
                  <IconButton label={`Move ${bulletLabel} ${index + 1} later`} disabled={index === bullets.length - 1} onClick={() => onChange(moveItem(bullets, index, 1))}><ArrowDown className="h-4 w-4" aria-hidden="true" /></IconButton>
                  <IconButton label={`Duplicate ${bulletLabel} ${index + 1}`} onClick={() => { const dupId = id('bullet'); const next = [...bullets]; next.splice(index + 1, 0, { ...bullet, id: dupId }); onChange(next); revealBullet(dupId) }}><Copy className="h-4 w-4" aria-hidden="true" /></IconButton>
                </>
              )}
              <RemoveButton label={`Remove ${bulletLabel} ${index + 1}`} onClick={() => onChange(bullets.filter((item) => item.id !== bullet.id))} compact={flexible} />
            </div>
          </div>
        )
      })}
      {bullets.length >= 2 && (
        <div className="pl-5 pt-0.5">
          <button
            type="button"
            onClick={handleAddBullet}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-theme px-3 py-1.5 text-xs font-semibold text-brand-600 hover:border-brand-400 hover:bg-brand-50/60 dark:text-sky-400 dark:hover:border-sky-500/70 dark:hover:bg-sky-950/35 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add another bullet</span>
          </button>
        </div>
      )}
    </div>
  )
}

function LinkEditor({ label: linkLabel, links, onChange }: { label: string; links: Array<{ id: string; label: string; url: string }>; onChange: (links: Array<{ id: string; label: string; url: string }>) => void }) {
  return <div className="grid grid-cols-1 min-w-0 gap-2"><div className="flex items-center justify-between"><span className="text-sm font-medium text-content-secondary">{linkLabel}</span><button type="button" className="inline-flex min-h-9 items-center gap-2 text-sm font-semibold text-brand-600 dark:text-brand-400" onClick={() => onChange([...links, { id: id('education-link'), label: '', url: '' }])}><Plus className="h-4 w-4" aria-hidden="true" /> Add link</button></div>{links.map((link, index) => <div key={link.id} className="grid min-w-0 gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]"><input aria-label={`${linkLabel} ${index + 1} label`} className={fieldClass} value={link.label} onChange={(event) => onChange(links.map((item) => item.id === link.id ? { ...item, label: event.target.value } : item))} /><input aria-label={`${linkLabel} ${index + 1} URL`} type="url" className={fieldClass} value={link.url} onChange={(event) => onChange(links.map((item) => item.id === link.id ? { ...item, url: event.target.value } : item))} /><RemoveButton compact label={`Remove ${linkLabel} ${index + 1}`} onClick={() => onChange(links.filter((item) => item.id !== link.id))} /></div>)}</div>
}

function IconButton({ label, disabled = false, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="journey-btn-quiet !min-h-8 h-8 w-8 px-1.5 no-underline">{children}</button>
}

function RemoveButton({ onClick, compact = false, label: accessibleLabel = 'Remove' }: { onClick: () => void; compact?: boolean; label?: string }) {
  return <button type="button" aria-label={compact ? accessibleLabel : undefined} title={accessibleLabel} onClick={onClick} className={`journey-btn-danger self-start ${compact ? '!min-h-8 h-8 w-8 px-1.5' : '!min-h-8 py-1 px-2.5 text-xs'}`}><Trash2 className="h-3.5 w-3.5" aria-hidden="true" />{!compact && ' Remove'}</button>
}

function label(value: string): string {
  return value.replace(/_/g, ' ').replace(/^./, (character: string) => character.toUpperCase())
}

function fieldPlaceholder(field: string): string | undefined {
  return {
    organization: 'Example Corp',
    title: 'Software Engineering Intern',
    institution: 'Example University',
    credential: 'B.S. Computer Science',
    subtitle: 'Independent project',
    location: 'Austin, TX',
    start_date: 'Aug 2023',
    end_date: 'May 2027 or Present',
  }[field]
}

function commaList(value: string): string[] {
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

function moveItem<T>(items: T[], index: number, offset: -1 | 1): T[] {
  const destination = index + offset
  if (destination < 0 || destination >= items.length) return items
  const next = [...items]
  const [moved] = next.splice(index, 1)
  next.splice(destination, 0, moved)
  return next
}
