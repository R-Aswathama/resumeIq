import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react'
import { Check, Eye, GripVertical, Link2, LoaderCircle, Mail, MapPin, Minimize2, Pencil, Phone, Plus, RotateCcw, Scissors, Sparkles, X } from 'lucide-react'
import type {
  ResumePresentation,
  StructuredResume,
  StructuredResumeCustomEntry,
  StructuredResumeLink,
  StructuredResumeSectionLayout,
} from '../../types'
import type { CanvasAiHighlights, CanvasBulletSuggestion } from './canvasAiHighlights'
import {
  CanvasHeaderToolbar,
  CanvasSectionToolbar,
  type InteractiveCanvasActions,
} from './CanvasFloatingToolbar'
import { defaultSectionTitle, synchronizeResumeSectionOrder } from './resumeDraft'
import {
  isCompactFitApplied as checkCompactFitApplied,
  resolveEffectiveResumeStyle,
  type ResolvedResumeStyle,
} from './resumeStyleState'

interface InteractiveResumeCanvasProps {
  document: StructuredResume
  presentation?: ResumePresentation | null
  actions?: InteractiveCanvasActions
  aiHighlights?: CanvasAiHighlights | null
  showAiHighlights?: boolean
  pageCount?: number | null
  compactFitApplied?: boolean
  checkingFit?: boolean
  onAutoFitOnePage?: () => void
  onAiTrimOnePage?: () => void
  aiTrimLoading?: boolean
  activeSectionId?: string | null
}

const FONT_STACKS: Record<ResolvedResumeStyle['fontFamily'], string> = {
  default: "'Latin Modern Roman', 'Libertinus Serif', Georgia, Cambria, 'Times New Roman', serif",
  lato: "'Lato', 'IBM Plex Sans', ui-sans-serif, system-ui, -apple-system, sans-serif",
  'source-sans': "'Source Sans 3', 'Source Sans Pro', 'IBM Plex Sans', ui-sans-serif, system-ui, sans-serif",
  libertinus: "'Libertinus Serif', 'Linux Libertine', Georgia, Cambria, 'Times New Roman', serif",
}

const DENSITY_TOKENS: Record<
  ResolvedResumeStyle['density'],
  {
    headerMb: string
    sectionMt: string
    headingMb: string
    entryGap: string
    bulletMt: string
    bulletGap: string
  }
> = {
  compact: {
    headerMb: '0.35em',
    sectionMt: '0.52em',
    headingMb: '0.2em',
    entryGap: '0.28em',
    bulletMt: '0.12em',
    bulletGap: '0.06em',
  },
  balanced: {
    headerMb: '0.55em',
    sectionMt: '0.78em',
    headingMb: '0.32em',
    entryGap: '0.46em',
    bulletMt: '0.22em',
    bulletGap: '0.16em',
  },
  spacious: {
    headerMb: '0.78em',
    sectionMt: '1.05em',
    headingMb: '0.45em',
    entryGap: '0.68em',
    bulletMt: '0.32em',
    bulletGap: '0.26em',
  },
}

const INLINE_MARKDOWN_RE =
  /(?<!\*)\*\*\*(?!\*)(?=\S)(.+?)(?<=\S)(?<!\*)\*\*\*(?!\*)|(?<!\*)\*\*(?!\*)(?=\S)(.+?)(?<=\S)(?<!\*)\*\*(?!\*)|(?<!\*)\*(?!\*)(?=\S)(.+?)(?<=\S)(?<!\*)\*(?!\*)/g

const BARE_DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?::\d{1,5})?(?:[/?#][^\s]*)?$/i

export function renderInlineMarkdown(text: string): ReactNode {
  const normalized = text.replace(/\0/g, '').trim()
  if (!normalized) return null

  const nodes: ReactNode[] = []
  let lastIndex = 0
  let key = 0

  INLINE_MARKDOWN_RE.lastIndex = 0
  for (const match of normalized.matchAll(INLINE_MARKDOWN_RE)) {
    const start = match.index ?? 0
    if (start > lastIndex) {
      nodes.push(<Fragment key={key++}>{normalized.slice(lastIndex, start)}</Fragment>)
    }
    if (match[1] !== undefined) {
      nodes.push(
        <strong key={key++} className="font-bold">
          <em className="italic">{match[1]}</em>
        </strong>,
      )
    } else if (match[2] !== undefined) {
      nodes.push(
        <strong key={key++} className="font-bold">
          {match[2]}
        </strong>,
      )
    } else if (match[3] !== undefined) {
      nodes.push(
        <em key={key++} className="italic">
          {match[3]}
        </em>,
      )
    }
    lastIndex = start + match[0].length
  }

  if (lastIndex < normalized.length) {
    nodes.push(<Fragment key={key++}>{normalized.slice(lastIndex)}</Fragment>)
  }

  return nodes.length === 1 ? nodes[0] : nodes
}

function safeHref(rawUrl: string | null | undefined): string | null {
  const trimmed = rawUrl?.trim() ?? ''
  if (!trimmed) return null
  const candidate = BARE_DOMAIN_RE.test(trimmed) ? `https://${trimmed}` : trimmed
  try {
    const parsed = new URL(candidate)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.toString()
    }
  } catch {
    return null
  }
  return null
}

interface CanvasIconProps {
  className?: string
  style?: CSSProperties
}

function LinkedInBrandIcon({ className, style }: CanvasIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-canvas-icon="true"
      className={className}
      style={style}
    >
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
    </svg>
  )
}

function GitHubBrandIcon({ className, style }: CanvasIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      data-canvas-icon="true"
      className={className}
      style={style}
    >
      <path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2z" />
    </svg>
  )
}

function linkIconKind(url: string): 'linkedin' | 'github' | 'link' {
  try {
    const host = new URL(safeHref(url) ?? url).hostname.toLowerCase()
    if (host.includes('linkedin')) return 'linkedin'
    if (host.includes('github')) return 'github'
  } catch {
    // Fall through to generic link icon.
  }
  return 'link'
}

function formatDateRange(start?: string | null, end?: string | null): string {
  const s = start?.trim() ?? ''
  const e = end?.trim() ?? ''
  if (s && e) return `${s} \u2013 ${e}`
  return s || e
}

function InlineLink({
  link,
  showIcon,
  accentHex,
}: {
  link: StructuredResumeLink
  showIcon: boolean
  accentHex: string
}) {
  const label = link.label?.trim() || link.url?.trim() || ''
  if (!label) return null
  const href = safeHref(link.url)
  const kind = linkIconKind(link.url ?? '')
  const iconClass = 'inline-block align-[-0.12em] mr-[0.22em]'
  const iconStyle: CSSProperties = { width: '0.88em', height: '0.88em' }
  const content = (
    <>
      {showIcon && (
        kind === 'linkedin' ? (
          <LinkedInBrandIcon className={iconClass} style={iconStyle} />
        ) : kind === 'github' ? (
          <GitHubBrandIcon className={iconClass} style={iconStyle} />
        ) : (
          <Link2
            aria-hidden="true"
            data-canvas-icon="true"
            className={iconClass}
            style={iconStyle}
          />
        )
      )}
      <span className="underline underline-offset-[2px]">{label}</span>
    </>
  )

  if (!href) {
    return (
      <span className="inline-flex items-baseline" style={{ color: accentHex }}>
        {content}
      </span>
    )
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-baseline hover:opacity-80"
      style={{ color: accentHex }}
    >
      {content}
    </a>
  )
}

interface BulletListItem {
  id?: string
  text: string
}

interface CanvasAiBulletProps {
  aiByBulletId?: Map<string, CanvasBulletSuggestion>
  openAiBulletId?: string | null
  onToggleAiBullet?: (bulletId: string) => void
  onApplyAiBullet?: (suggestion: CanvasBulletSuggestion) => void
  onDismissAiBullet?: (suggestion: CanvasBulletSuggestion) => void
  onEditAiBullet?: (suggestion: CanvasBulletSuggestion) => void
}

function CanvasAiBulletCard({
  suggestion,
  onApply,
  onEdit,
  onDismiss,
  onClose,
}: {
  suggestion: CanvasBulletSuggestion
  onApply?: () => void
  onEdit?: () => void
  onDismiss?: () => void
  onClose: () => void
}) {
  return (
    <div
      role="region"
      aria-label="AI bullet suggestion"
      data-canvas-ai-card={suggestion.bulletId}
      data-canvas-entry-action="true"
      onClick={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      className="mt-1.5 rounded-lg border border-amber-300/90 bg-white p-2.5 text-left font-sans text-xs leading-relaxed text-slate-900 shadow-md"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-900">
          <Sparkles className="h-3 w-3 shrink-0 text-amber-600" aria-hidden="true" />
          <span>
            {suggestion.source === 'trim'
              ? `AI trim${suggestion.linesSaved ? ` (saves ~${suggestion.linesSaved} lines)` : ''}`
              : suggestion.source === 'vault'
                ? 'Vault metric upgrade'
                : suggestion.source === 'tailor'
                  ? 'Job match rewrite'
                  : 'Resume review rewrite'}
          </span>
        </span>
        <button
          type="button"
          aria-label="Close AI suggestion"
          onClick={(event) => {
            event.stopPropagation()
            onClose()
          }}
          className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
        >
          <X className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>
      <div className="mt-1.5 space-y-1">
        <p className="text-[11px] text-slate-500 line-through decoration-rose-400">
          {suggestion.improvement.original}
        </p>
        <p className="rounded bg-emerald-50/90 px-1.5 py-1 text-[12px] font-medium text-slate-950">
          {suggestion.improvement.improved}
        </p>
        {suggestion.vaultExcerpt && (
          <p className="rounded bg-amber-50/80 px-1.5 py-1 text-[11px] text-amber-950">
            <span className="font-semibold">Vault note:</span> {suggestion.vaultExcerpt}
          </p>
        )}
        {suggestion.improvement.reason && (
          <p className="text-[11px] text-slate-600">
            {suggestion.improvement.reason}
          </p>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {onApply && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onApply()
            }}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <Check className="h-3 w-3" aria-hidden="true" />
            <span>Apply rewrite</span>
          </button>
        )}
        {onEdit && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onEdit()
            }}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            <span>Edit in form</span>
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation()
              onDismiss()
            }}
            className="ml-auto inline-flex items-center rounded-md px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
          >
            Dismiss
          </button>
        )}
      </div>
    </div>
  )
}

function BulletList({
  items,
  bulletMt,
  bulletGap,
  onEditBullet,
  aiByBulletId,
  openAiBulletId,
  onToggleAiBullet,
  onApplyAiBullet,
  onDismissAiBullet,
  onEditAiBullet,
}: {
  items: BulletListItem[]
  bulletMt: string
  bulletGap: string
  onEditBullet?: (bulletId: string) => void
} & CanvasAiBulletProps) {
  const cleaned = items
    .map((item) => ({ ...item, text: item.text.trim() }))
    .filter((item) => Boolean(item.text))
  if (cleaned.length === 0) return null
  return (
    <ul
      className="list-disc pl-[1.35em]"
      style={{
        marginTop: bulletMt,
        display: 'flex',
        flexDirection: 'column',
        gap: bulletGap,
        fontSize: '0.9em',
      }}
    >
      {cleaned.map((item, index) => {
        const suggestion = item.id ? aiByBulletId?.get(item.id) : undefined
        const isAiOpen = Boolean(suggestion && openAiBulletId === suggestion.bulletId)
        return (
          <li
            key={item.id ?? index}
            data-canvas-bullet={item.id}
            data-canvas-ai-bullet={suggestion?.key}
            title={item.id && onEditBullet ? 'Double-click to edit bullet' : undefined}
            onDoubleClick={
              item.id && onEditBullet
                ? (event) => {
                    if (event.target instanceof Element && event.target.closest('[data-canvas-entry-action]')) return
                    event.stopPropagation()
                    onEditBullet(item.id!)
                  }
                : undefined
            }
            className={`leading-[1.3] ${item.id && onEditBullet ? 'canvas-interactive-bullet' : ''} ${suggestion ? 'canvas-ai-bullet-highlight' : ''}`}
          >
            <span>{renderInlineMarkdown(item.text)}</span>
            {suggestion && onToggleAiBullet && (
              <button
                type="button"
                data-canvas-entry-action="true"
                data-canvas-ai-trigger={suggestion.bulletId}
                aria-expanded={isAiOpen}
                aria-label="Review AI suggestion for bullet"
                title="Review suggested bullet rewrite"
                onClick={(event) => {
                  event.stopPropagation()
                  onToggleAiBullet(suggestion.bulletId)
                }}
                className="ml-1.5 inline-flex items-center gap-0.5 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 align-middle font-sans text-[10px] font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <Sparkles className="h-2.5 w-2.5 shrink-0 text-amber-600" aria-hidden="true" />
                <span>Improve</span>
              </button>
            )}
            {isAiOpen && suggestion && onToggleAiBullet && (
              <CanvasAiBulletCard
                suggestion={suggestion}
                onApply={onApplyAiBullet ? () => onApplyAiBullet(suggestion) : undefined}
                onEdit={onEditAiBullet ? () => onEditAiBullet(suggestion) : undefined}
                onDismiss={onDismissAiBullet ? () => onDismissAiBullet(suggestion) : undefined}
                onClose={() => onToggleAiBullet(suggestion.bulletId)}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}

function EntryEditPill({ label, onEdit }: { label: string; onEdit: () => void }) {
  return (
    <button
      type="button"
      data-canvas-entry-action="true"
      aria-label={`Edit ${label} entry`}
      title={`Edit ${label}`}
      onClick={(event) => {
        event.stopPropagation()
        onEdit()
      }}
      className="canvas-entry-edit-btn absolute right-1 top-0.5 z-10 inline-flex items-center gap-1 rounded-md border border-sky-300/90 bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 shadow-xs hover:bg-sky-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
    >
      <Pencil className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
      <span>Edit</span>
    </button>
  )
}

function resolveSections(document: StructuredResume): StructuredResumeSectionLayout[] {
  const synced = synchronizeResumeSectionOrder(document)
  return (synced.section_layout ?? []).filter((item) => item.visible)
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function findScrollParent(element: HTMLElement | null): HTMLElement | null {
  let current = element?.parentElement ?? null
  while (current && current !== window.document.body) {
    const overflowY = window.getComputedStyle(current).overflowY
    if (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') {
      return current
    }
    current = current.parentElement
  }
  return null
}

function getSectionLayoutBox(
  el: HTMLElement,
  list: HTMLElement,
  listRect: DOMRect,
): { top: number; height: number } {
  if (el.offsetHeight > 0) {
    return { top: el.offsetTop, height: el.offsetHeight }
  }
  const rect = el.getBoundingClientRect()
  return { top: rect.top - listRect.top - list.clientTop, height: rect.height }
}

interface ActivePointerDrag {
  pointerId: number
  sectionId: string
  sectionLabel: string
  handleEl: HTMLButtonElement
  sectionEl: HTMLElement
  scrollParent: HTMLElement | null
  startClientY: number
  lastClientY: number
  startScrollTop: number
  sectionHeight: number
  draggedIndex: number
  dropIndex: number
  orderedIds: string[]
  rafId: number | null
  lastFrameTime: number
  cleanupListeners: () => void
}

export default function InteractiveResumeCanvas({
  document,
  presentation,
  actions,
  aiHighlights,
  showAiHighlights = true,
  pageCount = null,
  compactFitApplied,
  checkingFit = false,
  onAutoFitOnePage,
  onAiTrimOnePage,
  aiTrimLoading = false,
  activeSectionId = null,
}: InteractiveResumeCanvasProps) {
  const isCompactLayoutActive = compactFitApplied ?? checkCompactFitApplied(presentation)
  const style = resolveEffectiveResumeStyle(presentation)
  const spacing = DENSITY_TOKENS[style.density]
  const sections = resolveSections(document)
  const customSectionMap = new Map((document.custom_sections ?? []).map((sec) => [sec.id, sec]))
  const stageRef = useRef<HTMLDivElement | null>(null)
  const paperRef = useRef<HTMLElement | null>(null)
  const sectionsListRef = useRef<HTMLDivElement | null>(null)
  const [pageBreakOffsetsPx, setPageBreakOffsetsPx] = useState<number[]>([])
  const pendingFlipRectsRef = useRef<Map<string, number> | null>(null)
  const pointerDragRef = useRef<ActivePointerDrag | null>(null)
  const ignoringBlurRef = useRef(false)
  const pendingFocusHandleIdRef = useRef<string | null>(null)
  const renameSettledRef = useRef(false)
  const [pinnedBlock, setPinnedBlock] = useState<string | null>(null)
  const [openAiBulletId, setOpenAiBulletId] = useState<string | null>(null)
  const [skillsTrayOpen, setSkillsTrayOpen] = useState(false)
  const [draggingSectionId, setDraggingSectionId] = useState<string | null>(null)
  const [grabbedSection, setGrabbedSection] = useState<{
    sectionId: string
    sectionLabel: string
    originalOrder: string[]
  } | null>(null)
  const [renamingSection, setRenamingSection] = useState<{
    sectionId: string
    draft: string
    fallbackLabel: string
  } | null>(null)
  const [announcement, setAnnouncement] = useState('')
  const interactive = Boolean(actions)
  const activeAiHighlights = interactive && showAiHighlights && aiHighlights && aiHighlights.totalActionableCount > 0
    ? aiHighlights
    : null

  const aiBulletProps: CanvasAiBulletProps = activeAiHighlights
    ? {
        aiByBulletId: activeAiHighlights.byBulletId,
        openAiBulletId,
        onToggleAiBullet: (bulletId) => {
          setOpenAiBulletId((current) => (current === bulletId ? null : bulletId))
        },
        onApplyAiBullet: actions?.onApplyBulletSuggestion
          ? (suggestion) => {
              actions.onApplyBulletSuggestion?.(suggestion)
              setOpenAiBulletId(null)
              setAnnouncement('Applied AI bullet rewrite')
            }
          : undefined,
        onDismissAiBullet: actions?.onDismissAiSuggestion
          ? (suggestion) => {
              actions.onDismissAiSuggestion?.(suggestion.key)
              setOpenAiBulletId(null)
              setAnnouncement('Dismissed AI suggestion')
            }
          : undefined,
        onEditAiBullet: actions
          ? (suggestion) => {
              setOpenAiBulletId(null)
              actions.onEditBlock(suggestion.section, {
                entryId: suggestion.entryId,
                bulletId: suggestion.bulletId,
              })
            }
          : undefined,
      }
    : {}

  const snapshotSectionRects = useCallback((override?: { sectionId: string; top: number }) => {
    const list = sectionsListRef.current
    if (!list || prefersReducedMotion()) {
      pendingFlipRectsRef.current = null
      return
    }
    const map = new Map<string, number>()
    const nodes = Array.from(list.querySelectorAll<HTMLElement>(':scope > [data-canvas-section]'))
    for (const node of nodes) {
      const id = node.getAttribute('data-canvas-section')
      if (!id) continue
      if (override && override.sectionId === id) {
        map.set(id, override.top)
        continue
      }
      node.getAnimations?.().forEach((animation) => animation.finish())
      map.set(id, node.getBoundingClientRect().top)
    }
    pendingFlipRectsRef.current = map
  }, [])

  const applySectionOrder = useCallback((
    sectionId: string,
    targetIndex: number,
    nextOrderedIds: string[],
    currentOrderedIds: string[],
  ) => {
    if (!actions) return
    if (actions.onReorderSection) {
      actions.onReorderSection(sectionId, targetIndex, nextOrderedIds)
      return
    }
    const fromIndex = currentOrderedIds.indexOf(sectionId)
    if (fromIndex < 0 || fromIndex === targetIndex) return
    const direction: -1 | 1 = targetIndex < fromIndex ? -1 : 1
    const neighborId = currentOrderedIds[targetIndex]
    actions.onMoveSection(sectionId, direction, neighborId)
  }, [actions])

  useEffect(() => {
    if (!pinnedBlock && !openAiBulletId) return
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !pointerDragRef.current && !grabbedSection && !renamingSection) {
        event.preventDefault()
        event.stopPropagation()
        if (openAiBulletId) {
          setOpenAiBulletId(null)
          return
        }
        setPinnedBlock(null)
      }
    }
    const handlePointerDown = (event: PointerEvent) => {
      if (stageRef.current && event.target instanceof Node && !stageRef.current.contains(event.target)) {
        setOpenAiBulletId(null)
        setPinnedBlock(null)
      }
    }
    window.addEventListener('keydown', handleKeyDown, true)
    window.addEventListener('pointerdown', handlePointerDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      window.removeEventListener('pointerdown', handlePointerDown)
    }
  }, [grabbedSection, openAiBulletId, pinnedBlock, renamingSection])

  // Reveal the whole section when keyboard focus enters a handle or toolbar control
  useEffect(() => {
    const list = sectionsListRef.current
    if (!list || !interactive) return
    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      let isFocusVisible = false
      try {
        isFocusVisible = target.matches(':focus-visible')
      } catch {
        isFocusVisible = false
      }
      if (!isFocusVisible) return
      const section = target.closest<HTMLElement>('[data-canvas-section]')
      if (!section) return
      if ((section.getAnimations?.() ?? []).some((anim) => anim.playState === 'running')) return
      section.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    }
    list.addEventListener('focusin', handleFocusIn)
    return () => list.removeEventListener('focusin', handleFocusIn)
  }, [interactive])

  // Clean up any active pointer drag on unmount
  useEffect(() => () => {
    const active = pointerDragRef.current
    if (!active) return
    if (active.rafId !== null) window.cancelAnimationFrame(active.rafId)
    active.cleanupListeners()
    active.sectionEl.style.translate = ''
    sectionsListRef.current?.removeAttribute('data-drop')
    sectionsListRef.current?.style.removeProperty('--drop-y')
    window.document.documentElement.classList.remove('canvas-dragging-sections')
    pointerDragRef.current = null
  }, [])

  const initialSectionRef = useRef<string | null>(activeSectionId)
  useEffect(() => {
    if (!activeSectionId || activeSectionId === 'sections') return
    if (initialSectionRef.current === activeSectionId) {
      initialSectionRef.current = null
      return
    }
    initialSectionRef.current = null
    const paper = paperRef.current
    if (!paper) return
    const target =
      activeSectionId === 'contact'
        ? paper.querySelector<HTMLElement>('[data-canvas-block="header"]')
        : paper.querySelector<HTMLElement>(`[data-canvas-section="${activeSectionId}"]`)
    if (!target) return
    const reduced = prefersReducedMotion()
    target.scrollIntoView?.({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'nearest',
    })
  }, [activeSectionId])

  const handleBlockClick = (blockId: string) => (event: MouseEvent<HTMLElement>) => {
    if (!interactive) return
    if (
      event.target instanceof Element
      && event.target.closest('a, [data-canvas-toolbar], [data-canvas-drag-handle], [data-canvas-entry-action], [data-canvas-rename-form]')
    ) {
      return
    }
    event.stopPropagation()
    if (openAiBulletId) setOpenAiBulletId(null)
    setPinnedBlock((current) => (current === blockId ? null : blockId))
    const targetSection = blockId === 'header' ? 'contact' : blockId
    actions?.onSelectSection?.(targetSection)
  }

  const startRename = (item: StructuredResumeSectionLayout, sectionLabel: string) => {
    if (!interactive || !actions?.onRenameSection) return
    renameSettledRef.current = false
    setPinnedBlock(item.section_id)
    setRenamingSection({
      sectionId: item.section_id,
      draft: item.title,
      fallbackLabel: sectionLabel,
    })
  }

  const commitRename = (sectionId: string, nextDraft: string, fallbackLabel: string) => {
    if (renameSettledRef.current) return
    renameSettledRef.current = true
    const trimmed = nextDraft.trim()
    actions?.onRenameSection?.(sectionId, trimmed)
    setRenamingSection(null)
    setAnnouncement(trimmed ? `Renamed section to ${trimmed}` : `Hid heading for ${fallbackLabel}`)
  }

  const cancelRename = (fallbackLabel: string) => {
    if (renameSettledRef.current) return
    renameSettledRef.current = true
    setRenamingSection(null)
    setAnnouncement(`Cancelled renaming ${fallbackLabel}`)
  }

  const fullName = document.contact?.full_name?.trim() ?? ''
  const email = document.contact?.email?.trim() ?? ''
  const phone = document.contact?.phone?.trim() ?? ''
  const location = document.contact?.location?.trim() ?? ''
  const contactLinks = (document.contact?.links ?? []).filter((l) => l.label?.trim() || l.url?.trim())
  const hasHeader = Boolean(fullName || email || phone || location || contactLinks.length > 0)

  const renderHeading = (item: StructuredResumeSectionLayout, sectionLabel: string) => {
    const isRenaming = renamingSection?.sectionId === item.section_id
    const headingStyleObj: CSSProperties = {
      color: style.accentHex,
      fontSize: style.headingSize === 'compact' ? '1.0em' : '1.14em',
      fontWeight: style.headingFace === 'bold' ? 700 : 600,
      fontVariantCaps: style.headingFace === 'small-caps' ? 'small-caps' : 'normal',
      letterSpacing: style.headingFace === 'small-caps' ? '0.04em' : '0',
      borderBottom: style.headingStyle === 'ruled' ? `1px solid ${style.accentHex}` : 'none',
      paddingBottom: style.headingStyle === 'ruled' ? '0.1em' : '0',
      marginBottom: spacing.headingMb,
      lineHeight: 1.2,
    }

    if (isRenaming && renamingSection) {
      const inputId = `canvas-rename-input-${item.section_id}`
      return (
        <form
          data-canvas-rename-form="true"
          data-canvas-heading="true"
          style={headingStyleObj}
          className="flex items-center gap-1"
          onClick={(event) => event.stopPropagation()}
          onSubmit={(event) => {
            event.preventDefault()
            commitRename(item.section_id, renamingSection.draft, renamingSection.fallbackLabel)
          }}
        >
          <label htmlFor={inputId} className="sr-only">
            Rename {sectionLabel} heading
          </label>
          <input
            id={inputId}
            type="text"
            autoFocus
            value={renamingSection.draft}
            placeholder={defaultSectionTitle(item.section_type)}
            onChange={(event) =>
              setRenamingSection((current) =>
                current ? { ...current, draft: event.target.value } : null,
              )
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                if (event.nativeEvent.isComposing || event.keyCode === 229) {
                  return
                }
                const form = event.currentTarget.form
                if (form && typeof form.requestSubmit === 'function') {
                  form.requestSubmit()
                } else {
                  commitRename(item.section_id, renamingSection.draft, renamingSection.fallbackLabel)
                }
              } else if (event.key === 'Escape') {
                event.preventDefault()
                event.stopPropagation()
                cancelRename(renamingSection.fallbackLabel)
              }
            }}
            onBlur={() => {
              commitRename(item.section_id, renamingSection.draft, renamingSection.fallbackLabel)
            }}
            className="min-w-0 flex-1 rounded border border-sky-400 bg-white px-1.5 py-0.5 text-[0.95em] font-semibold normal-case tracking-normal text-slate-950 focus:outline-none focus:ring-2 focus:ring-sky-500"
          />
          <button
            type="submit"
            aria-label={`Save ${sectionLabel} heading`}
            onMouseDown={(event) => event.preventDefault()}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-sky-600 text-white hover:bg-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <Check className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Cancel renaming ${sectionLabel}`}
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              event.stopPropagation()
              cancelRename(renamingSection.fallbackLabel)
            }}
            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border border-slate-300 bg-white text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </form>
      )
    }

    const cleaned = item.title.trim()
    if (!cleaned) return null
    const canRename = Boolean(interactive && actions?.onRenameSection)
    const sectionAi = activeAiHighlights?.bySectionId.get(item.section_id)
    return (
      <div
        data-canvas-heading="true"
        style={headingStyleObj}
        title={canRename ? 'Double-click to rename section heading' : undefined}
        onDoubleClick={
          canRename
            ? (event) => {
                if (event.target instanceof Element && event.target.closest('[data-canvas-entry-action]')) return
                event.stopPropagation()
                startRename(item, sectionLabel)
              }
            : undefined
        }
        className="flex items-center justify-between gap-2"
      >
        <span>{cleaned}</span>
        {(sectionAi || canRename) && (
          <span className="inline-flex items-center gap-1">
            {sectionAi && (
              <button
                type="button"
                data-canvas-entry-action="true"
                data-canvas-section-ai-badge={item.section_id}
                aria-label={`${sectionAi.totalCount} AI ${sectionAi.totalCount === 1 ? 'suggestion' : 'suggestions'} for ${sectionLabel}`}
                title={`Review ${sectionAi.totalCount} AI ${sectionAi.totalCount === 1 ? 'suggestion' : 'suggestions'} for ${sectionLabel}`}
                onClick={(event) => {
                  event.stopPropagation()
                  if (sectionAi.bulletSuggestions.length > 0) {
                    const firstId = sectionAi.bulletSuggestions[0].bulletId
                    setOpenAiBulletId((current) => (current === firstId ? null : firstId))
                  } else if (sectionAi.missingSkills.length > 0) {
                    setSkillsTrayOpen((current) => !current)
                  } else {
                    actions?.onEditBlock(item.section_id)
                  }
                }}
                className="inline-flex items-center gap-1 rounded-full border border-amber-300/90 bg-amber-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold normal-case tracking-normal text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
              >
                <Sparkles className="h-2.5 w-2.5 shrink-0 text-amber-600" aria-hidden="true" />
                <span>{sectionAi.totalCount} {sectionAi.totalCount === 1 ? 'tip' : 'tips'}</span>
              </button>
            )}
            {canRename && (
              <button
                type="button"
                data-canvas-entry-action="true"
                aria-label={`Rename ${sectionLabel} heading`}
                title={`Rename ${sectionLabel} heading`}
                onClick={(event) => {
                  event.stopPropagation()
                  startRename(item, sectionLabel)
                }}
                className="canvas-heading-rename-btn inline-flex items-center gap-1 rounded px-1 py-0.5 text-[10px] font-medium normal-case tracking-normal text-slate-500 hover:bg-sky-50 hover:text-sky-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
              >
                <Pencil className="h-2.5 w-2.5" aria-hidden="true" />
                <span className="sr-only">Rename</span>
              </button>
            )}
          </span>
        )}
      </div>
    )
  }

  const renderCustomEntries = (sectionId: string, entries: StructuredResumeCustomEntry[]) => {
    const rendered = entries
      .map((entry, idx) => {
        const heading = entry.heading?.trim() || entry.subheading?.trim() || ''
        const subheading = entry.heading?.trim() ? (entry.subheading?.trim() || '') : ''
        const entryLocation = entry.location?.trim() ?? ''
        const dateRange = formatDateRange(entry.start_date, entry.end_date)
        const links = (entry.links ?? []).filter((l) => l.label?.trim() || l.url?.trim())
        const details: BulletListItem[] = []
        if (entry.description?.trim()) details.push({ text: entry.description.trim() })
        for (const bullet of entry.bullets ?? []) {
          if (bullet.text?.trim()) details.push({ id: bullet.id, text: bullet.text.trim() })
        }
        if (!heading && details.length === 0) return null

        const twoRow = Boolean(subheading || (entryLocation && dateRange))
        const singleRight = entryLocation || dateRange
        const entryLabel = heading || `Entry ${idx + 1}`

        return (
          <div
            key={entry.id}
            data-canvas-entry={entry.id}
            title={interactive ? 'Double-click to edit entry' : undefined}
            onDoubleClick={
              interactive && actions
                ? (event) => {
                    if (event.target instanceof Element && event.target.closest('a, [data-canvas-entry-action]')) return
                    event.stopPropagation()
                    actions.onEditBlock(sectionId, { entryId: entry.id })
                  }
                : undefined
            }
            className={interactive ? 'canvas-interactive-entry' : undefined}
          >
            {interactive && actions && (
              <EntryEditPill
                label={entryLabel}
                onEdit={() => actions.onEditBlock(sectionId, { entryId: entry.id })}
              />
            )}
            {heading && (
              <div className="pl-[0.45em]">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="font-bold text-slate-950">
                    <span>{heading}</span>
                    {links.length > 0 && (
                      <span className="ml-[0.35em] inline-flex flex-wrap gap-x-[0.4em] font-normal text-[0.92em]">
                        {links.map((link, linkIdx) => (
                          <InlineLink key={linkIdx} link={link} showIcon accentHex={style.accentHex} />
                        ))}
                      </span>
                    )}
                  </div>
                  {(twoRow ? entryLocation : singleRight) && (
                    <div className="shrink-0 text-right text-slate-900">
                      {twoRow ? entryLocation : singleRight}
                    </div>
                  )}
                </div>
                {twoRow && (subheading || dateRange) && (
                  <div className="flex items-baseline justify-between gap-3 italic text-[0.9em] text-slate-800">
                    <div>{subheading}</div>
                    {dateRange && <div className="shrink-0 text-right">{dateRange}</div>}
                  </div>
                )}
              </div>
            )}
            <div className={heading ? 'pl-[0.45em]' : ''}>
              <BulletList
                items={details}
                bulletMt={spacing.bulletMt}
                bulletGap={spacing.bulletGap}
                onEditBullet={
                  interactive && actions
                    ? (bulletId) => actions.onEditBlock(sectionId, { entryId: entry.id, bulletId })
                    : undefined
                }
              />
            </div>
          </div>
        )
      })
      .filter(Boolean)

    if (rendered.length === 0) return null
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.entryGap }}>
        {rendered}
      </div>
    )
  }

  const renderSectionBody = (item: StructuredResumeSectionLayout): ReactNode => {
    switch (item.section_type) {
      case 'summary': {
        const summary = document.summary?.trim()
        if (!summary) return null
        return (
          <p
            data-canvas-entry="summary-body"
            title={interactive ? 'Double-click to edit summary' : undefined}
            onDoubleClick={
              interactive && actions
                ? (event) => {
                    event.stopPropagation()
                    actions.onEditBlock('summary', { entryId: 'summary-body', field: 'summary' })
                  }
                : undefined
            }
            className={`leading-[1.34] text-slate-900 ${interactive ? 'canvas-interactive-entry px-0.5' : ''}`}
            style={{ fontSize: '0.9em' }}
          >
            {renderInlineMarkdown(summary)}
          </p>
        )
      }
      case 'education': {
        const entries = (document.education ?? []).filter(
          (entry) => entry.institution?.trim() || entry.credential?.trim(),
        )
        if (entries.length === 0) return null
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.entryGap }}>
            {entries.map((entry, idx) => {
              const links = (entry.links ?? []).filter((l) => l.label?.trim() || l.url?.trim())
              const dateRange = formatDateRange(entry.start_date, entry.end_date)
              const details: BulletListItem[] = []
              if (entry.gpa?.trim()) details.push({ text: `GPA: ${entry.gpa.trim()}` })
              const honors = (entry.honors ?? []).map((h) => h.trim()).filter(Boolean)
              if (honors.length > 0) details.push({ text: `Honors: ${honors.join(', ')}` })
              const coursework = (entry.coursework ?? []).map((c) => c.trim()).filter(Boolean)
              if (coursework.length > 0) details.push({ text: `Coursework: ${coursework.join(', ')}` })
              for (const detail of entry.details ?? []) {
                if (detail.text?.trim()) details.push({ id: detail.id, text: detail.text.trim() })
              }
              const entryLabel = entry.institution?.trim() || entry.credential?.trim() || `Education ${idx + 1}`
              return (
                <div
                  key={entry.id}
                  data-canvas-entry={entry.id}
                  title={interactive ? 'Double-click to edit education entry' : undefined}
                  onDoubleClick={
                    interactive && actions
                      ? (event) => {
                          if (event.target instanceof Element && event.target.closest('a, [data-canvas-entry-action]')) return
                          event.stopPropagation()
                          actions.onEditBlock('education', { entryId: entry.id })
                        }
                      : undefined
                  }
                  className={`pl-[0.45em] ${interactive ? 'canvas-interactive-entry' : ''}`}
                >
                  {interactive && actions && (
                    <EntryEditPill
                      label={entryLabel}
                      onEdit={() => actions.onEditBlock('education', { entryId: entry.id })}
                    />
                  )}
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="font-bold text-slate-950">
                      <span>{entry.institution?.trim()}</span>
                      {links.length > 0 && (
                        <span className="ml-[0.35em] inline-flex flex-wrap gap-x-[0.4em] font-normal text-[0.92em]">
                          {links.map((link, linkIdx) => (
                            <InlineLink key={linkIdx} link={link} showIcon accentHex={style.accentHex} />
                          ))}
                        </span>
                      )}
                    </div>
                    {entry.location?.trim() && (
                      <div className="shrink-0 text-right text-slate-900">{entry.location.trim()}</div>
                    )}
                  </div>
                  {(entry.credential?.trim() || dateRange) && (
                    <div className="flex items-baseline justify-between gap-3 italic text-[0.9em] text-slate-800">
                      <div>{entry.credential?.trim()}</div>
                      {dateRange && <div className="shrink-0 text-right">{dateRange}</div>}
                    </div>
                  )}
                  <BulletList
                    items={details}
                    bulletMt={spacing.bulletMt}
                    bulletGap={spacing.bulletGap}
                    onEditBullet={
                      interactive && actions
                        ? (bulletId) => actions.onEditBlock('education', { entryId: entry.id, bulletId })
                        : undefined
                    }
                    {...aiBulletProps}
                  />
                </div>
              )
            })}
          </div>
        )
      }
      case 'experience': {
        const entries = (document.experience ?? []).filter(
          (entry) => entry.title?.trim() || entry.organization?.trim() || entry.bullets?.some((b) => b.text?.trim()),
        )
        if (entries.length === 0) return null
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.entryGap }}>
            {entries.map((entry, idx) => {
              const organization = entry.organization?.trim() ?? ''
              const title = entry.title?.trim() ?? ''
              const entryLocation = entry.location?.trim() ?? ''
              const dateRange = formatDateRange(entry.start_date, entry.end_date)
              const bullets: BulletListItem[] = (entry.bullets ?? []).map((b) => ({
                id: b.id,
                text: b.text ?? '',
              }))
              const entryLabel = organization || title || `Experience ${idx + 1}`
              return (
                <div
                  key={entry.id}
                  data-canvas-entry={entry.id}
                  title={interactive ? 'Double-click to edit experience entry' : undefined}
                  onDoubleClick={
                    interactive && actions
                      ? (event) => {
                          if (event.target instanceof Element && event.target.closest('a, [data-canvas-entry-action]')) return
                          event.stopPropagation()
                          actions.onEditBlock('experience', { entryId: entry.id })
                        }
                      : undefined
                  }
                  className={`pl-[0.45em] ${interactive ? 'canvas-interactive-entry' : ''}`}
                >
                  {interactive && actions && (
                    <EntryEditPill
                      label={entryLabel}
                      onEdit={() => actions.onEditBlock('experience', { entryId: entry.id })}
                    />
                  )}
                  {organization ? (
                    <>
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="font-bold text-slate-950">{organization}</div>
                        {entryLocation && <div className="shrink-0 text-right text-slate-900">{entryLocation}</div>}
                      </div>
                      {(title || dateRange) && (
                        <div className="flex items-baseline justify-between gap-3 text-[0.9em] text-slate-800">
                          <div className={entry.title_bold ? 'font-bold not-italic text-slate-950' : 'italic'}>
                            {title}
                          </div>
                          {dateRange && <div className="shrink-0 text-right italic">{dateRange}</div>}
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-baseline justify-between gap-3">
                        <div className={entry.title_bold ? 'font-bold text-slate-950' : 'italic text-slate-900'}>
                          {title}
                        </div>
                        {dateRange && <div className="shrink-0 text-right text-slate-900">{dateRange}</div>}
                      </div>
                      {entryLocation && (
                        <div className="italic text-[0.9em] text-slate-800">{entryLocation}</div>
                      )}
                    </>
                  )}
                  <BulletList
                    items={bullets}
                    bulletMt={spacing.bulletMt}
                    bulletGap={spacing.bulletGap}
                    onEditBullet={
                      interactive && actions
                        ? (bulletId) => actions.onEditBlock('experience', { entryId: entry.id, bulletId })
                        : undefined
                    }
                    {...aiBulletProps}
                  />
                </div>
              )
            })}
          </div>
        )
      }
      case 'projects': {
        const entries = (document.projects ?? []).filter(
          (project) => project.name?.trim() || project.summary?.trim() || project.bullets?.some((b) => b.text?.trim()),
        )
        if (entries.length === 0) return null
        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.entryGap }}>
            {entries.map((project, idx) => {
              const links = (project.links ?? []).filter((l) => l.label?.trim() || l.url?.trim())
              const subtitle = project.subtitle?.trim() ?? ''
              const projectLocation = project.location?.trim() ?? ''
              const dateRange = formatDateRange(project.start_date, project.end_date)
              const twoRow = Boolean(subtitle || (projectLocation && dateRange))
              const singleRight = projectLocation || dateRange
              const bullets: BulletListItem[] = []
              if (project.summary?.trim()) bullets.push({ text: project.summary.trim() })
              for (const bullet of project.bullets ?? []) {
                if (bullet.text?.trim()) bullets.push({ id: bullet.id, text: bullet.text.trim() })
              }
              const technologies = (project.technologies ?? []).map((t) => t.trim()).filter(Boolean)
              if (technologies.length > 0) {
                bullets.push({ text: `Tech Stack: ${technologies.join(', ')}` })
              }
              const entryLabel = project.name?.trim() || `Project ${idx + 1}`
              return (
                <div
                  key={project.id}
                  data-canvas-entry={project.id}
                  title={interactive ? 'Double-click to edit project entry' : undefined}
                  onDoubleClick={
                    interactive && actions
                      ? (event) => {
                          if (event.target instanceof Element && event.target.closest('a, [data-canvas-entry-action]')) return
                          event.stopPropagation()
                          actions.onEditBlock('projects', { entryId: project.id })
                        }
                      : undefined
                  }
                  className={`pl-[0.45em] ${interactive ? 'canvas-interactive-entry' : ''}`}
                >
                  {interactive && actions && (
                    <EntryEditPill
                      label={entryLabel}
                      onEdit={() => actions.onEditBlock('projects', { entryId: project.id })}
                    />
                  )}
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="font-bold text-slate-950">
                      <span>{project.name?.trim()}</span>
                      {links.length > 0 && (
                        <span className="ml-[0.35em] inline-flex flex-wrap gap-x-[0.4em] font-normal text-[0.92em]">
                          {links.map((link, linkIdx) => (
                            <InlineLink key={linkIdx} link={link} showIcon accentHex={style.accentHex} />
                          ))}
                        </span>
                      )}
                    </div>
                    {(twoRow ? projectLocation : singleRight) && (
                      <div className="shrink-0 text-right text-slate-900">
                        {twoRow ? projectLocation : singleRight}
                      </div>
                    )}
                  </div>
                  {twoRow && (subtitle || dateRange) && (
                    <div className="flex items-baseline justify-between gap-3 italic text-[0.9em] text-slate-800">
                      <div>{subtitle ? renderInlineMarkdown(subtitle) : null}</div>
                      {dateRange && <div className="shrink-0 text-right">{dateRange}</div>}
                    </div>
                  )}
                  <BulletList
                    items={bullets}
                    bulletMt={spacing.bulletMt}
                    bulletGap={spacing.bulletGap}
                    onEditBullet={
                      interactive && actions
                        ? (bulletId) => actions.onEditBlock('projects', { entryId: project.id, bulletId })
                        : undefined
                    }
                    {...aiBulletProps}
                  />
                </div>
              )
            })}
          </div>
        )
      }
      case 'achievements': {
        const items = (document.achievements ?? []).filter((item) => item.text?.trim())
        if (items.length === 0) return null
        return (
          <ul
            className="list-disc pl-[1.55em]"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: spacing.bulletGap,
              fontSize: '0.9em',
            }}
          >
            {items.map((item) => {
              const href = safeHref(item.url)
              const suggestion = activeAiHighlights?.byBulletId.get(item.id)
              const isAiOpen = Boolean(suggestion && openAiBulletId === suggestion.bulletId)
              return (
                <li
                  key={item.id}
                  data-canvas-entry={item.id}
                  data-canvas-bullet={item.id}
                  data-canvas-ai-bullet={suggestion?.key}
                  title={interactive ? 'Double-click to edit achievement' : undefined}
                  onDoubleClick={
                    interactive && actions
                      ? (event) => {
                          if (event.target instanceof Element && event.target.closest('a, [data-canvas-entry-action]')) return
                          event.stopPropagation()
                          actions.onEditBlock('achievements', { entryId: item.id, bulletId: item.id })
                        }
                      : undefined
                  }
                  className={`leading-[1.3] ${interactive ? 'canvas-interactive-entry pr-10' : ''} ${suggestion ? 'canvas-ai-bullet-highlight' : ''}`}
                >
                  {renderInlineMarkdown(item.text)}
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Reference link for ${item.text.trim()}`}
                      className="ml-[0.3em] inline-flex align-[-0.1em] hover:opacity-80"
                      style={{ color: style.accentHex }}
                    >
                      <Link2 aria-hidden="true" style={{ width: '0.88em', height: '0.88em' }} />
                    </a>
                  )}
                  {suggestion && aiBulletProps.onToggleAiBullet && (
                    <button
                      type="button"
                      data-canvas-entry-action="true"
                      data-canvas-ai-trigger={suggestion.bulletId}
                      aria-expanded={isAiOpen}
                      aria-label="Review AI suggestion for bullet"
                      onClick={(event) => {
                        event.stopPropagation()
                        aiBulletProps.onToggleAiBullet?.(suggestion.bulletId)
                      }}
                      className="ml-1.5 inline-flex items-center gap-0.5 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 align-middle font-sans text-[10px] font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      <Sparkles className="h-2.5 w-2.5 shrink-0 text-amber-600" aria-hidden="true" />
                      <span>Improve</span>
                    </button>
                  )}
                  {interactive && actions && (
                    <EntryEditPill
                      label={item.text.trim().slice(0, 32)}
                      onEdit={() => actions.onEditBlock('achievements', { entryId: item.id, bulletId: item.id })}
                    />
                  )}
                  {isAiOpen && suggestion && aiBulletProps.onToggleAiBullet && (
                    <CanvasAiBulletCard
                      suggestion={suggestion}
                      onApply={aiBulletProps.onApplyAiBullet ? () => aiBulletProps.onApplyAiBullet?.(suggestion) : undefined}
                      onEdit={aiBulletProps.onEditAiBullet ? () => aiBulletProps.onEditAiBullet?.(suggestion) : undefined}
                      onDismiss={aiBulletProps.onDismissAiBullet ? () => aiBulletProps.onDismissAiBullet?.(suggestion) : undefined}
                      onClose={() => aiBulletProps.onToggleAiBullet?.(suggestion.bulletId)}
                    />
                  )}
                </li>
              )
            })}
          </ul>
        )
      }
      case 'skills': {
        const groups = (document.skills ?? []).filter(
          (group) => group.skills?.some((skill) => skill.trim()),
        )
        const missingSkills = activeAiHighlights?.bySectionId.get('skills')?.missingSkills ?? []
        if (groups.length === 0 && missingSkills.length === 0) return null
        return (
          <div>
            {groups.length > 0 && (
              <ul
                className="list-disc pl-[1.55em]"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: spacing.bulletGap,
                  fontSize: '0.9em',
                }}
              >
                {groups.map((group, idx) => {
                  const skills = group.skills.map((skill) => skill.trim()).filter(Boolean)
                  const label = group.label?.trim()
                  const entryLabel = label || `Skill group ${idx + 1}`
                  return (
                    <li
                      key={group.id}
                      data-canvas-entry={group.id}
                      title={interactive ? 'Double-click to edit skill group' : undefined}
                      onDoubleClick={
                        interactive && actions
                          ? (event) => {
                              if (event.target instanceof Element && event.target.closest('a, [data-canvas-entry-action]')) return
                              event.stopPropagation()
                              actions.onEditBlock('skills', { entryId: group.id, bulletId: group.id })
                            }
                          : undefined
                      }
                      className={`leading-[1.3] ${interactive ? 'canvas-interactive-entry pr-10' : ''}`}
                    >
                      {label && <strong className="font-bold text-slate-950">{label}: </strong>}
                      <span>{skills.join(', ')}.</span>
                      {interactive && actions && (
                        <EntryEditPill
                          label={entryLabel}
                          onEdit={() => actions.onEditBlock('skills', { entryId: group.id, bulletId: group.id })}
                        />
                      )}
                    </li>
                  )
                })}
              </ul>
            )}
            {interactive && actions?.onAddMissingSkill && missingSkills.length > 0 && (
              <div
                data-canvas-entry-action="true"
                onClick={(event) => event.stopPropagation()}
                className="mt-2 font-sans"
              >
                <button
                  type="button"
                  aria-expanded={skillsTrayOpen}
                  onClick={() => setSkillsTrayOpen((current) => !current)}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                >
                  <Sparkles className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  <span>
                    {skillsTrayOpen
                      ? 'Hide suggested skills'
                      : `+ ${missingSkills.length} suggested ${missingSkills.length === 1 ? 'skill' : 'skills'}`}
                  </span>
                </button>
                {skillsTrayOpen && (
                  <div
                    role="region"
                    aria-label="Suggested skills to add"
                    className="mt-1.5 rounded-lg border border-amber-200 bg-amber-50/70 p-2"
                  >
                    <p className="text-[11px] text-amber-900">
                      Add only skills you have used:
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {missingSkills.map((skill) => (
                        <button
                          key={skill}
                          type="button"
                          aria-label={`Add ${skill} to Skills`}
                          onClick={() => {
                            actions.onAddMissingSkill?.(skill)
                            setAnnouncement(`Added ${skill} to Skills`)
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-950 hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                        >
                          <Plus className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                          <span>{skill}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      }
      case 'custom': {
        const section = customSectionMap.get(item.section_id)
        if (!section || section.entries.length === 0) return null
        return renderCustomEntries(item.section_id, section.entries)
      }
      default:
        return null
    }
  }

  const renderedSections = sections.flatMap((item) => {
    const body = renderSectionBody(item)
    return body ? [{ item, body }] : []
  })
  const renderedIds = renderedSections.map(({ item }) => item.section_id)
  const renderedOrderKey = renderedIds.join('|')

  // FLIP animation + focus restoration after section reorders
  useLayoutEffect(() => {
    const list = sectionsListRef.current
    const focusHandleId = pendingFocusHandleIdRef.current
    if (focusHandleId && list) {
      pendingFocusHandleIdRef.current = null
      const escapedId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
        ? CSS.escape(focusHandleId)
        : focusHandleId.replace(/["\\]/g, '\\$&')
      const sectionEl = list.querySelector<HTMLElement>(`:scope > [data-canvas-section="${escapedId}"]`)
      const handleEl = sectionEl?.querySelector<HTMLButtonElement>('[data-canvas-drag-handle]')
      sectionEl?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
      handleEl?.focus?.({ preventScroll: true })
      ignoringBlurRef.current = false
    }

    const previousTops = pendingFlipRectsRef.current
    pendingFlipRectsRef.current = null
    if (!previousTops || !list || prefersReducedMotion()) return

    const nodes = Array.from(list.querySelectorAll<HTMLElement>(':scope > [data-canvas-section]'))
    for (const node of nodes) {
      const id = node.getAttribute('data-canvas-section')
      if (!id) continue
      const oldTop = previousTops.get(id)
      if (oldTop === undefined) continue
      node.getAnimations?.().forEach((animation) => animation.finish())
      const newTop = node.getBoundingClientRect().top
      const deltaY = oldTop - newTop
      if (Math.abs(deltaY) < 1 || typeof node.animate !== 'function') continue
      const token = String(Date.now() + Math.random())
      node.dataset.settling = 'true'
      node.dataset.settleToken = token
      const animation = node.animate(
        [{ translate: `0 ${deltaY}px` }, { translate: '0 0' }],
        { duration: 200, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      )
      const clearSettling = () => {
        if (node.dataset.settleToken === token && pointerDragRef.current?.sectionId !== id) {
          delete node.dataset.settling
          delete node.dataset.settleToken
        }
      }
      animation.onfinish = clearSettling
      animation.oncancel = clearSettling
    }
  }, [renderedOrderKey])

  const startPointerDrag = (
    sectionId: string,
    sectionLabel: string,
    draggedIndex: number,
  ) => (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!interactive || !actions || renderedIds.length <= 1) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (event.isPrimary === false) return
    if (pointerDragRef.current) return

    const list = sectionsListRef.current
    const handleEl = event.currentTarget
    const sectionEl = handleEl.closest<HTMLElement>('[data-canvas-section]')
    if (!list || !sectionEl) return

    event.preventDefault()
    event.stopPropagation()

    // Cancel any settling animation on re-grab
    sectionEl.getAnimations?.().forEach((anim) => anim.cancel())
    delete sectionEl.dataset.settling
    delete sectionEl.dataset.settleToken

    setGrabbedSection(null)
    setPinnedBlock(sectionId)
    setDraggingSectionId(sectionId)

    const scrollParent = findScrollParent(list)
    const startScrollTop = scrollParent?.scrollTop ?? 0
    const sectionHeight = sectionEl.offsetHeight || sectionEl.getBoundingClientRect().height || 80
    const initialOrderedIds = [...renderedIds]

    window.document.documentElement.classList.add('canvas-dragging-sections')
    try {
      handleEl.setPointerCapture?.(event.pointerId)
    } catch {
      // Synthetic pointer events in tests may not support capture.
    }

    const updateDropMarker = (drag: ActivePointerDrag) => {
      const listRect = list.getBoundingClientRect()
      const siblings = Array.from(list.querySelectorAll<HTMLElement>(':scope > [data-canvas-section]'))
      if (siblings.length === 0) return

      const boxes = siblings.map((el) => getSectionLayoutBox(el, list, listRect))
      const totalHeight = list.scrollHeight > 0
        ? list.scrollHeight
        : boxes.reduce((max, box) => Math.max(max, box.top + box.height), 0)
      const clampedPointerY = Math.max(
        0,
        Math.min(totalHeight, drag.lastClientY - listRect.top - list.clientTop),
      )

      let dropIndex = siblings.length
      for (let idx = 0; idx < boxes.length; idx += 1) {
        const midpoint = boxes[idx].top + boxes[idx].height / 2
        if (clampedPointerY < midpoint) {
          dropIndex = idx
          break
        }
      }
      drag.dropIndex = dropIndex

      const isNoOp = dropIndex === drag.draggedIndex || dropIndex === drag.draggedIndex + 1
      if (isNoOp) {
        list.removeAttribute('data-drop')
        list.style.removeProperty('--drop-y')
        return
      }

      let dropY: number
      if (dropIndex === 0) {
        dropY = Math.max(0, boxes[0].top - 4)
      } else if (dropIndex >= boxes.length) {
        const last = boxes[boxes.length - 1]
        dropY = last.top + last.height + 4
      } else {
        const prev = boxes[dropIndex - 1]
        const next = boxes[dropIndex]
        dropY = (prev.top + prev.height + next.top) / 2
      }

      list.setAttribute('data-drop', 'true')
      list.style.setProperty('--drop-y', `${dropY}px`)
    }

    const updateDraggedTranslate = (drag: ActivePointerDrag) => {
      const currentScrollTop = drag.scrollParent?.scrollTop ?? 0
      const deltaY = (drag.lastClientY - drag.startClientY) + (currentScrollTop - drag.startScrollTop)
      drag.sectionEl.style.translate = `0 ${deltaY}px`
      return deltaY
    }

    const finishDrag = (mode: 'drop' | 'cancel') => {
      const active = pointerDragRef.current
      if (!active) return
      pointerDragRef.current = null

      if (active.rafId !== null) {
        window.cancelAnimationFrame(active.rafId)
      }
      active.cleanupListeners()
      try {
        if (active.handleEl.hasPointerCapture?.(active.pointerId)) {
          active.handleEl.releasePointerCapture(active.pointerId)
        }
      } catch {
        // Ignore if capture was already released.
      }
      window.document.documentElement.classList.remove('canvas-dragging-sections')
      list.removeAttribute('data-drop')
      list.style.removeProperty('--drop-y')
      setDraggingSectionId(null)

      const isNoOp = active.dropIndex === active.draggedIndex || active.dropIndex === active.draggedIndex + 1
      const currentScrollTop = active.scrollParent?.scrollTop ?? 0
      const releasedDeltaY = (active.lastClientY - active.startClientY) + (currentScrollTop - active.startScrollTop)

      if (mode === 'drop' && !isNoOp) {
        const currentVisualTop = active.sectionEl.getBoundingClientRect().top
        snapshotSectionRects({ sectionId: active.sectionId, top: currentVisualTop })
        active.sectionEl.style.translate = ''

        const nextIds = active.orderedIds.filter((id) => id !== active.sectionId)
        const insertAt = active.dropIndex > active.draggedIndex ? active.dropIndex - 1 : active.dropIndex
        nextIds.splice(insertAt, 0, active.sectionId)

        applySectionOrder(active.sectionId, insertAt, nextIds, active.orderedIds)
        active.sectionEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
        setAnnouncement(`Moved ${active.sectionLabel} to position ${insertAt + 1} of ${nextIds.length}`)
        return
      }

      active.sectionEl.style.translate = ''
      if (mode === 'cancel') {
        active.sectionEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
        setAnnouncement(`Cancelled reordering ${active.sectionLabel}`)
      }
      if (!prefersReducedMotion() && Math.abs(releasedDeltaY) > 1 && typeof active.sectionEl.animate === 'function') {
        active.sectionEl.animate(
          [{ translate: `0 ${releasedDeltaY}px` }, { translate: '0 0' }],
          { duration: 180, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        )
      }
    }

    const onPointerMove = (moveEvent: PointerEvent) => {
      const active = pointerDragRef.current
      if (!active || moveEvent.pointerId !== active.pointerId) return
      active.lastClientY = moveEvent.clientY
      updateDraggedTranslate(active)
      updateDropMarker(active)
    }

    const onPointerUp = (upEvent: PointerEvent) => {
      const active = pointerDragRef.current
      if (!active || upEvent.pointerId !== active.pointerId) return
      active.lastClientY = upEvent.clientY
      updateDropMarker(active)
      finishDrag('drop')
    }

    const onPointerCancel = (cancelEvent: PointerEvent) => {
      const active = pointerDragRef.current
      if (!active || cancelEvent.pointerId !== active.pointerId) return
      finishDrag('cancel')
    }

    const onLostPointerCapture = (lostEvent: PointerEvent) => {
      const active = pointerDragRef.current
      if (!active || lostEvent.pointerId !== active.pointerId) return
      finishDrag('cancel')
    }

    const onKeyDown = (keyEvent: globalThis.KeyboardEvent) => {
      if (keyEvent.key === 'Escape') {
        keyEvent.preventDefault()
        keyEvent.stopPropagation()
        finishDrag('cancel')
      }
    }

    const cleanupListeners = () => {
      window.document.removeEventListener('pointermove', onPointerMove)
      window.document.removeEventListener('pointerup', onPointerUp)
      window.document.removeEventListener('pointercancel', onPointerCancel)
      window.document.removeEventListener('keydown', onKeyDown, true)
      handleEl.removeEventListener('lostpointercapture', onLostPointerCapture)
    }

    const activeDrag: ActivePointerDrag = {
      pointerId: event.pointerId,
      sectionId,
      sectionLabel,
      handleEl,
      sectionEl,
      scrollParent,
      startClientY: event.clientY,
      lastClientY: event.clientY,
      startScrollTop,
      sectionHeight,
      draggedIndex,
      dropIndex: draggedIndex,
      orderedIds: initialOrderedIds,
      rafId: null,
      lastFrameTime: typeof performance !== 'undefined' ? performance.now() : Date.now(),
      cleanupListeners,
    }
    pointerDragRef.current = activeDrag

    window.document.addEventListener('pointermove', onPointerMove)
    window.document.addEventListener('pointerup', onPointerUp)
    window.document.addEventListener('pointercancel', onPointerCancel)
    window.document.addEventListener('keydown', onKeyDown, true)
    handleEl.addEventListener('lostpointercapture', onLostPointerCapture)

    // Smooth auto-scroll near scroll container edges during drag
    if (scrollParent && typeof window.requestAnimationFrame === 'function') {
      const stepScroll = (now: number) => {
        const active = pointerDragRef.current
        if (!active || !active.scrollParent) return
        const dt = Math.min(48, Math.max(0, now - active.lastFrameTime))
        active.lastFrameTime = now

        const containerRect = active.scrollParent.getBoundingClientRect()
        const edgeZone = Math.min(active.sectionHeight, active.scrollParent.clientHeight / 3)
        if (edgeZone > 0) {
          let velocity = 0
          if (active.lastClientY < containerRect.top + edgeZone) {
            const depth = (containerRect.top + edgeZone - active.lastClientY) / edgeZone
            velocity = -Math.min(1.6, depth) * 0.55
          } else if (active.lastClientY > containerRect.bottom - edgeZone) {
            const depth = (active.lastClientY - (containerRect.bottom - edgeZone)) / edgeZone
            velocity = Math.min(1.6, depth) * 0.55
          }
          if (velocity !== 0) {
            const before = active.scrollParent.scrollTop
            active.scrollParent.scrollTop = before + velocity * dt
            if (active.scrollParent.scrollTop !== before) {
              updateDraggedTranslate(active)
              updateDropMarker(active)
            }
          }
        }
        active.rafId = window.requestAnimationFrame(stepScroll)
      }
      activeDrag.rafId = window.requestAnimationFrame(stepScroll)
    }
  }

  const handleDragHandleKeyDown = (
    sectionId: string,
    sectionLabel: string,
    index: number,
  ) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!interactive || !actions || renderedIds.length <= 1) return
    const isGrabbed = grabbedSection?.sectionId === sectionId

    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      event.stopPropagation()
      if (!isGrabbed) {
        setPinnedBlock(sectionId)
        setGrabbedSection({
          sectionId,
          sectionLabel,
          originalOrder: [...renderedIds],
        })
        setAnnouncement(
          `Picked up ${sectionLabel}, position ${index + 1} of ${renderedIds.length}. Use Up and Down arrows to move, Space or Enter to drop, Escape to cancel.`,
        )
      } else {
        setGrabbedSection(null)
        setAnnouncement(`Dropped ${sectionLabel} at position ${index + 1} of ${renderedIds.length}`)
      }
      return
    }

    if (!isGrabbed) return

    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      const direction: -1 | 1 = event.key === 'ArrowUp' ? -1 : 1
      const targetIndex = index + direction
      if (targetIndex < 0 || targetIndex >= renderedIds.length) return

      const nextIds = renderedIds.filter((id) => id !== sectionId)
      nextIds.splice(targetIndex, 0, sectionId)

      snapshotSectionRects()
      ignoringBlurRef.current = true
      pendingFocusHandleIdRef.current = sectionId
      applySectionOrder(sectionId, targetIndex, nextIds, renderedIds)
      queueMicrotask(() => {
        ignoringBlurRef.current = false
      })
      setAnnouncement(`Moved ${sectionLabel} to position ${targetIndex + 1} of ${renderedIds.length}`)
      return
    }

    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      const origOrder = grabbedSection.originalOrder
      const origIndex = origOrder.indexOf(sectionId)
      if (origIndex >= 0 && origIndex !== index) {
        snapshotSectionRects()
        ignoringBlurRef.current = true
        pendingFocusHandleIdRef.current = sectionId
        applySectionOrder(sectionId, origIndex, origOrder, renderedIds)
        queueMicrotask(() => {
          ignoringBlurRef.current = false
        })
      } else {
        ignoringBlurRef.current = false
      }
      setGrabbedSection(null)
      setAnnouncement(`Cancelled reordering ${sectionLabel}`)
    }
  }

  const hiddenSections = Array.isArray(document.section_layout)
    ? document.section_layout.filter((item) => !item.visible)
    : []

  const hasAnyContent = hasHeader || renderedSections.length > 0

  const pageBreakCount = hasAnyContent && pageCount != null && pageCount > 1 ? pageCount - 1 : 0

  // Measure US Letter (8.5 x 11) page break boundaries only when the compiled PDF spans > 1 page.
  // Renders strictly (pageCount - 1) divider lines: 0 for 1 page, 1 for 2 pages, 2 for 3 pages, etc.
  useEffect(() => {
    const paper = paperRef.current
    if (!paper || pageBreakCount <= 0) {
      setPageBreakOffsetsPx([])
      return
    }
    const measure = () => {
      const width = paper.clientWidth
      if (width <= 0) {
        setPageBreakOffsetsPx([])
        return
      }
      const pageOneHeight = Math.round(width * (11 / 8.5))
      const maxTop = Math.max(40, paper.scrollHeight - 28)
      const offsets: number[] = []
      for (let pageIdx = 1; pageIdx <= pageBreakCount; pageIdx += 1) {
        const idealTop = pageOneHeight * pageIdx
        offsets.push(Math.min(idealTop, maxTop))
      }
      setPageBreakOffsetsPx(offsets)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(paper)
    return () => observer.disconnect()
  }, [pageBreakCount, document, presentation, style.fontSizePt, style.marginInches, style.density])

  return (
    <div ref={stageRef} className="resume-paper-stage mx-auto w-full max-w-[46rem]">
      {interactive && (
        <p
          role="status"
          aria-label="Canvas action status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          {announcement}
        </p>
      )}
      <article
        ref={paperRef}
        aria-label="Interactive resume preview"
        data-testid="interactive-resume-canvas"
        data-template-id={style.templateId}
        data-font-family={style.fontFamily}
        data-font-size={String(style.fontSize)}
        data-font-size-pt={String(style.fontSizePt)}
        data-density={style.density}
        data-margin={String(style.margin)}
        data-margin-in={style.marginInches.toFixed(2)}
        data-heading-style={style.headingStyle}
        data-accent-color={style.accentColor}
        data-header-alignment={style.headerAlignment}
        data-contact-icons={String(style.contactIcons)}
        onClick={() => {
          if (openAiBulletId) setOpenAiBulletId(null)
          if (pinnedBlock) setPinnedBlock(null)
        }}
        className="resume-paper-sheet relative w-full rounded-[2px] border border-slate-300/90 dark:border-slate-700 bg-white text-slate-950 shadow-sm transition-[padding,font-size] duration-150 motion-reduce:transition-none"
        style={{
          fontFamily: FONT_STACKS[style.fontFamily],
          ['--paper-font-scale' as string]: String(Number((style.fontSizePt / 11).toFixed(4))),
          ['--paper-margin-scale' as string]: String(Number((style.marginInches / 0.65).toFixed(4))),
        }}
      >
        {!hasAnyContent ? (
          <div className="grid min-h-[20rem] place-items-center text-center text-slate-500">
            <p className="max-w-xs text-sm leading-6">
              Enter your full name or add resume details on the right to see your layout update live.
            </p>
          </div>
        ) : (
          <>
            {hasHeader && (
              <header
                data-canvas-block="header"
                data-pinned={interactive ? String(pinnedBlock === 'header') : undefined}
                data-active-section={activeSectionId === 'contact' ? 'true' : undefined}
                title={interactive ? 'Click to adjust header · Double-click to edit contact details' : undefined}
                onClick={handleBlockClick('header')}
                onDoubleClick={
                  interactive && actions
                    ? (event) => {
                        if (event.target instanceof Element && event.target.closest('a, [data-canvas-toolbar]')) return
                        event.stopPropagation()
                        actions.onEditBlock('contact', { field: 'contact' })
                      }
                    : undefined
                }
                className={`${style.headerAlignment === 'left' ? 'text-left' : 'text-center'} ${
                  interactive ? 'canvas-interactive-block cursor-pointer scroll-my-6' : ''
                }`}
                style={{ marginBottom: spacing.headerMb }}
              >
                {interactive && actions && (
                  <CanvasHeaderToolbar
                    style={style}
                    actions={actions}
                    pinned={pinnedBlock === 'header'}
                    onAnnounce={setAnnouncement}
                    onDismiss={() => setPinnedBlock(null)}
                  />
                )}
                {fullName && (
                  <div
                    data-canvas-name="true"
                    className="text-slate-950"
                    style={{
                      fontSize: '1.85em',
                      lineHeight: 1.15,
                      fontWeight: 500,
                      fontVariantCaps: 'small-caps',
                      letterSpacing: '0.03em',
                      marginBottom: '0.22em',
                    }}
                  >
                    {fullName}
                  </div>
                )}
                {(email || phone || location || contactLinks.length > 0) && (
                  <div
                    className={`flex flex-wrap items-baseline gap-x-[0.8em] gap-y-[0.18em] text-slate-900 ${
                      style.headerAlignment === 'left' ? 'justify-start' : 'justify-center'
                    }`}
                    style={{ fontSize: '0.86em' }}
                  >
                    {email && (
                      email.includes('@') ? (
                        <a
                          href={`mailto:${encodeURI(email)}`}
                          className="inline-flex items-baseline hover:opacity-80"
                          style={{ color: style.accentHex }}
                        >
                          {style.contactIcons && (
                            <Mail
                              aria-hidden="true"
                              data-canvas-icon="true"
                              className="inline-block align-[-0.12em] mr-[0.22em]"
                              style={{ width: '0.88em', height: '0.88em' }}
                            />
                          )}
                          <span className="underline underline-offset-[2px]">{email}</span>
                        </a>
                      ) : (
                        <span className="inline-flex items-baseline">
                          {style.contactIcons && (
                            <Mail
                              aria-hidden="true"
                              data-canvas-icon="true"
                              className="inline-block align-[-0.12em] mr-[0.22em] text-slate-700"
                              style={{ width: '0.88em', height: '0.88em' }}
                            />
                          )}
                          <span>{email}</span>
                        </span>
                      )
                    )}
                    {phone && (
                      <span className="inline-flex items-baseline">
                        {style.contactIcons && (
                          <Phone
                            aria-hidden="true"
                            data-canvas-icon="true"
                            className="inline-block align-[-0.12em] mr-[0.22em] text-slate-700"
                            style={{ width: '0.88em', height: '0.88em' }}
                          />
                        )}
                        <span>{phone}</span>
                      </span>
                    )}
                    {location && (
                      <span className="inline-flex items-baseline">
                        {style.contactIcons && (
                          <MapPin
                            aria-hidden="true"
                            data-canvas-icon="true"
                            className="inline-block align-[-0.12em] mr-[0.22em] text-slate-700"
                            style={{ width: '0.88em', height: '0.88em' }}
                          />
                        )}
                        <span>{location}</span>
                      </span>
                    )}
                    {contactLinks.map((link, index) => (
                      <InlineLink
                        key={index}
                        link={link}
                        showIcon={style.contactIcons}
                        accentHex={style.accentHex}
                      />
                    ))}
                  </div>
                )}
              </header>
            )}

            <div ref={sectionsListRef} className="canvas-sections-list relative">
              {renderedSections.map(({ item, body }, index) => {
                const sectionLabel = item.title.trim() || defaultSectionTitle(item.section_type)
                const prevSectionId = index > 0 ? renderedSections[index - 1].item.section_id : null
                const nextSectionId = index < renderedSections.length - 1
                  ? renderedSections[index + 1].item.section_id
                  : null
                const isDragging = draggingSectionId === item.section_id
                const isGrabbed = grabbedSection?.sectionId === item.section_id
                const canDragReorder = Boolean(interactive && actions && renderedSections.length > 1)
                return (
                  <section
                    key={item.section_id}
                    data-canvas-section={item.section_id}
                    data-canvas-section-type={item.section_type}
                    data-pinned={interactive ? String(pinnedBlock === item.section_id) : undefined}
                    data-active-section={activeSectionId === item.section_id ? 'true' : undefined}
                    data-dragging={isDragging ? 'true' : undefined}
                    data-grabbed={isGrabbed ? 'true' : undefined}
                    onClick={handleBlockClick(item.section_id)}
                    className={interactive ? 'canvas-interactive-block cursor-pointer scroll-my-6' : undefined}
                    style={{ marginTop: spacing.sectionMt }}
                  >
                    {canDragReorder && (
                      <div
                        className="canvas-section-drag-bar absolute left-0 top-0 z-20 -translate-y-full pb-1.5 inline-flex items-center gap-1.5"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <button
                          type="button"
                          data-canvas-drag-handle={item.section_id}
                          aria-label={`Drag to reorder ${sectionLabel}`}
                          aria-pressed={isGrabbed}
                          title={`Drag to reorder ${sectionLabel} (or press Space)`}
                          onPointerDown={startPointerDrag(item.section_id, sectionLabel, index)}
                          onKeyDown={handleDragHandleKeyDown(item.section_id, sectionLabel, index)}
                          onBlur={() => {
                            if (grabbedSection?.sectionId === item.section_id && !ignoringBlurRef.current) {
                              setGrabbedSection(null)
                            }
                          }}
                          className="canvas-drag-handle"
                        >
                          <GripVertical className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        </button>
                        <span aria-hidden="true" className="canvas-drag-key-hint">
                          {isGrabbed ? 'Arrows to move · Space to drop · Esc to cancel' : 'Space to reorder'}
                        </span>
                      </div>
                    )}
                    {interactive && actions && (
                      <CanvasSectionToolbar
                        sectionId={item.section_id}
                        sectionLabel={sectionLabel}
                        isSummary={item.section_type === 'summary'}
                        hasVisibleTitle={Boolean(item.title.trim())}
                        prevSectionId={prevSectionId}
                        nextSectionId={nextSectionId}
                        style={style}
                        actions={actions}
                        pinned={pinnedBlock === item.section_id}
                        onBeforeMove={() => snapshotSectionRects()}
                        onAnnounce={setAnnouncement}
                        onDismiss={() => setPinnedBlock(null)}
                      />
                    )}
                    {renderHeading(item, sectionLabel)}
                    {body}
                  </section>
                )
              })}
            </div>
          </>
        )}
        {pageBreakCount > 0 && Array.from({ length: pageBreakCount }, (_, idx) => {
          const pageNumber = idx + 1
          const topPx = pageBreakOffsetsPx[idx] ?? null
          const isFirstBreak = pageNumber === 1
          return (
            <div
              key={`page-break-${pageNumber}`}
              data-testid={isFirstBreak ? 'canvas-page-break-guide' : `canvas-page-break-guide-${pageNumber}`}
              role="note"
              aria-label={`End of page ${pageNumber} guide`}
              onClick={(event) => event.stopPropagation()}
              style={
                topPx !== null
                  ? { top: `${topPx}px` }
                  : { bottom: `${12 + (pageBreakCount - pageNumber) * 32}px` }
              }
              className="pointer-events-none absolute inset-x-0 z-10 flex items-center font-sans"
            >
              <span aria-hidden="true" className="flex-1 border-t border-dashed border-amber-500/85" />
              <div className="pointer-events-auto mx-2 inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50/95 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 shadow-xs">
                <span>End of Page {pageNumber}</span>
                {isFirstBreak && (!isCompactLayoutActive && onAutoFitOnePage ? (
                  <button
                    type="button"
                    onClick={() => {
                      onAutoFitOnePage()
                      setAnnouncement('Applied compact 1-page fit')
                    }}
                    title="Switch to Condensed layout, 9.5pt text, tight spacing, and 0.40in margins"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-amber-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 cursor-pointer"
                  >
                    <Minimize2 className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                    <span>Fit to 1 page</span>
                  </button>
                ) : checkingFit ? (
                  <button
                    type="button"
                    disabled
                    aria-busy="true"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-500/80 px-2 py-0.5 text-[10px] font-bold text-white opacity-90"
                  >
                    <LoaderCircle className="h-2.5 w-2.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    <span>Checking fit...</span>
                  </button>
                ) : onAiTrimOnePage ? (
                  <button
                    type="button"
                    disabled={aiTrimLoading}
                    onClick={() => onAiTrimOnePage()}
                    title="Compact layout is already applied. Trim filler words from long bullets while keeping all metrics"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-600 px-2 py-0.5 text-[10px] font-bold text-white hover:bg-amber-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 disabled:opacity-50 cursor-pointer"
                  >
                    {aiTrimLoading ? (
                      <LoaderCircle className="h-2.5 w-2.5 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                    ) : (
                      <Scissors className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{aiTrimLoading ? 'Trimming...' : 'AI trim bullets'}</span>
                  </button>
                ) : null)}
              </div>
              <span aria-hidden="true" className="w-6 border-t border-dashed border-amber-500/85" />
            </div>
          )
        })}
      </article>

      {interactive && actions?.aiUndoLabel && actions?.onUndoAiEdit && (
        <div
          role="region"
          aria-label="Recent AI edit"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/60 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200 shadow-xs"
        >
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>{actions.aiUndoLabel}</span>
          </span>
          <button
            type="button"
            aria-label="Undo last AI edit"
            onClick={() => {
              actions.onUndoAiEdit?.()
              setAnnouncement('Undid last AI edit')
            }}
            className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {interactive && actions?.onToggleSectionVisible && hiddenSections.length > 0 && (
        <div
          role="region"
          aria-label="Hidden resume sections"
          className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 px-3 py-2 text-xs text-slate-600 dark:text-slate-300 shadow-xs"
        >
          <span className="font-medium text-slate-500 dark:text-slate-400 mr-1">
            Hidden sections:
          </span>
          {hiddenSections.map((item) => {
            const label = item.title.trim() || defaultSectionTitle(item.section_type)
            return (
              <button
                key={item.section_id}
                type="button"
                aria-label={`Show ${label} section`}
                onClick={() => {
                  actions.onToggleSectionVisible?.(item.section_id, true)
                  setPinnedBlock(item.section_id)
                  setAnnouncement(`Restored ${label} section`)
                }}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700 dark:hover:border-sky-500 dark:hover:bg-sky-950/60 dark:hover:text-sky-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
              >
                <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
