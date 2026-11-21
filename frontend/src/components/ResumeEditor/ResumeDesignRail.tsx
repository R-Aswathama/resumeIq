import {
  AlignCenter,
  AlignLeft,
  Check,
  ChevronDown,
  ChevronUp,
  LayoutGrid,
  LoaderCircle,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  ToggleLeft,
  Type,
  Undo2,
  X,
} from 'lucide-react'
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react'
import type { ResumeExtendedStyleValues, ResumePresentation } from '../../types'
import ResumeTemplateGallery from './ResumeTemplateGallery'
import { RESUME_DESIGN_PRESETS, RESUME_STYLE_RECIPES } from './resumeDesignPresets'
import {
  ACCENT_COLOR_HEX,
  DEFAULT_RESUME_STYLE_OPTIONS,
  FONT_SIZE_STEP_PT,
  MARGIN_STEP_IN,
  MAX_FONT_SIZE_PT,
  MAX_MARGIN_IN,
  MIN_FONT_SIZE_PT,
  MIN_MARGIN_IN,
  applyCompactFitPreset,
  countActiveStyleOverrides,
  fontSizeToPt,
  isCompactFitApplied as checkCompactFitApplied,
  marginToInches,
  normalizeFontSizeOverride,
  normalizeMarginOverride,
  presentationsMatch,
  resolveEffectiveResumeStyle,
  selectedResumeStyle,
  stepMarginInches,
  updateResumeStyle,
} from './resumeStyleState'

export type DesignRailTab = 'layout' | 'type' | 'color' | 'space' | 'details'

export interface ResumeDesignRailProps {
  presentation: ResumePresentation
  stylePanelEnabled: boolean
  onSelectLayout: (templateId: ResumePresentation['template_id']) => void
  onChange: (presentation: ResumePresentation) => void
  pageCount?: number | null
  canUndo?: boolean
  onUndo?: () => void
  onAiTrimOnePage?: () => void
  aiTrimLoading?: boolean
  checkingFit?: boolean
}

const FONT_OPTIONS: Array<{
  id: ResumeExtendedStyleValues['font_family']
  label: string
}> = [
  { id: 'lato', label: 'Lato · Clean sans' },
  { id: 'source-sans', label: 'Source Sans · Modern' },
  { id: 'libertinus', label: 'Libertinus · Editorial serif' },
]

const ACCENTS: Array<{
  id: ResumeExtendedStyleValues['accent_color']
  label: string
  swatch: string
}> = [
  { id: 'black', label: 'Black', swatch: 'bg-neutral-950' },
  { id: 'navy', label: 'Navy', swatch: 'bg-[#1f3a5f]' },
  { id: 'teal', label: 'Teal', swatch: 'bg-[#0f6266]' },
  { id: 'slate', label: 'Slate', swatch: 'bg-[#475569]' },
  { id: 'forest', label: 'Forest', swatch: 'bg-[#1b593a]' },
]

const DENSITY_STEPS: ResumeExtendedStyleValues['density'][] = ['compact', 'balanced', 'spacious']
const DENSITY_LABELS: Record<ResumeExtendedStyleValues['density'], string> = {
  compact: 'Tight',
  balanced: 'Balanced',
  spacious: 'Open',
}

const HOVER_OPEN_DELAY_MS = 140
const HOVER_CLOSE_DELAY_MS = 220

const SEG_ACTIVE = 'bg-slate-900 text-white shadow-2xs dark:bg-white dark:text-zinc-950'
const SEG_INACTIVE = 'text-content-muted hover:text-content-primary'

function updateMultipleStyles(
  presentation: ResumePresentation,
  updates: Partial<{ [K in keyof ResumeExtendedStyleValues]: ResumeExtendedStyleValues[K] | null }>,
): ResumePresentation {
  let next = presentation
  for (const [key, value] of Object.entries(updates)) {
    next = updateResumeStyle(
      next,
      key as keyof ResumeExtendedStyleValues,
      value as ResumeExtendedStyleValues[keyof ResumeExtendedStyleValues] | null,
    )
  }
  return next
}

export default function ResumeDesignRail({
  presentation,
  stylePanelEnabled,
  onSelectLayout,
  onChange,
  pageCount = null,
  canUndo = false,
  onUndo,
  onAiTrimOnePage,
  aiTrimLoading = false,
  checkingFit = false,
}: ResumeDesignRailProps) {
  const [pinnedTab, setPinnedTab] = useState<DesignRailTab | null>(null)
  const [hoveredTab, setHoveredTab] = useState<DesignRailTab | null>(null)
  const [showSamples, setShowSamples] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const [activeToolbarIndex, setActiveToolbarIndex] = useState(0)
  const [flyoutTopPx, setFlyoutTopPx] = useState(8)

  const rootRef = useRef<HTMLDivElement>(null)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const flyoutRef = useRef<HTMLDivElement>(null)
  const triggerRefs = useRef<Partial<Record<DesignRailTab, HTMLButtonElement | null>>>({})
  const openTimerRef = useRef<number | null>(null)
  const closeTimerRef = useRef<number | null>(null)
  const nativeFocusGroup =
    typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype

  const railId = useId()
  const fontSelectId = useId()
  const sizeInputId = useId()
  const densitySliderId = useId()
  const marginInputId = useId()

  const activeTab = pinnedTab ?? hoveredTab
  const effective = resolveEffectiveResumeStyle(presentation)
  const customizedCount = countActiveStyleOverrides(presentation)
  const customized = customizedCount > 0

  const activeFont = selectedResumeStyle(presentation, 'font_family')
  const activeAccent = selectedResumeStyle(presentation, 'accent_color')
  const activeDensity = selectedResumeStyle(presentation, 'density')
  const activeMargin = selectedResumeStyle(presentation, 'margin')
  const activeHeadingStyle = selectedResumeStyle(presentation, 'heading_style')
  const activeContactIcons = selectedResumeStyle(presentation, 'contact_icons')
  const activeHeaderAlignment = selectedResumeStyle(presentation, 'header_alignment')
  const activeFontSize = selectedResumeStyle(presentation, 'font_size')

  const effectiveSizePt = fontSizeToPt(activeFontSize, presentation.template_id)
  const [sizeDraft, setSizeDraft] = useState(() => String(effectiveSizePt))
  const effectiveMarginIn = marginToInches(activeMargin, presentation.template_id)
  const [marginDraft, setMarginDraft] = useState(() => effectiveMarginIn.toFixed(2))

  useEffect(() => {
    setSizeDraft(String(effectiveSizePt))
  }, [effectiveSizePt])

  useEffect(() => {
    setMarginDraft(effectiveMarginIn.toFixed(2))
  }, [effectiveMarginIn])

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current)
      openTimerRef.current = null
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }, [])

  useEffect(() => clearTimers, [clearTimers])

  const closeFlyout = useCallback((restoreFocusToTrigger = false) => {
    clearTimers()
    const targetTab = pinnedTab ?? hoveredTab
    setPinnedTab(null)
    setHoveredTab(null)
    if (restoreFocusToTrigger && targetTab) {
      triggerRefs.current[targetTab]?.focus()
    }
  }, [clearTimers, hoveredTab, pinnedTab])

  const pinActiveIfHovered = useCallback(() => {
    clearTimers()
    setPinnedTab((current) => current ?? hoveredTab)
  }, [clearTimers, hoveredTab])

  // Escape (capture phase so closing the flyout doesn't also close other surfaces) + click-outside
  useEffect(() => {
    if (!activeTab) return
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        closeFlyout(true)
      }
    }
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null
      if (target && rootRef.current?.contains(target)) return
      closeFlyout(false)
    }
    window.addEventListener('keydown', handleKeyDown, true)
    document.addEventListener('pointerdown', handlePointerDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
      document.removeEventListener('pointerdown', handlePointerDown, true)
    }
  }, [activeTab, closeFlyout])

  // Keep desktop flyout vertically aligned beside its trigger and clamped inside the preview rail container
  useLayoutEffect(() => {
    if (!activeTab) return
    const container = rootRef.current
    const trigger = triggerRefs.current[activeTab]
    const flyout = flyoutRef.current
    if (!container || !trigger || !flyout) return
    const containerRect = container.getBoundingClientRect()
    const triggerRect = trigger.getBoundingClientRect()
    const flyoutHeight = flyout.offsetHeight || 220
    const rawTop = triggerRect.top - containerRect.top
    const maxTop = Math.max(8, containerRect.height - flyoutHeight - 8)
    setFlyoutTopPx(Math.max(8, Math.min(rawTop, maxTop)))
  }, [activeTab, showSamples, pageCount, customized])

  function supportsHoverPointer(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true
    return window.matchMedia('(hover: hover)').matches
  }

  function handleTriggerMouseEnter(tab: DesignRailTab) {
    if (!supportsHoverPointer()) return
    clearTimers()
    if (pinnedTab) return
    // Immediate switch when sliding between rail icons while already previewing; gentle delay from idle
    if (hoveredTab !== null) {
      setHoveredTab(tab)
      return
    }
    openTimerRef.current = window.setTimeout(() => {
      openTimerRef.current = null
      setHoveredTab(tab)
    }, HOVER_OPEN_DELAY_MS)
  }

  function handleRegionMouseLeave() {
    if (pinnedTab) return
    clearTimers()
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null
      setHoveredTab(null)
    }, HOVER_CLOSE_DELAY_MS)
  }

  function handleRegionMouseEnter() {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
  }

  function handleTriggerClick(tab: DesignRailTab) {
    clearTimers()
    setHoveredTab(null)
    setPinnedTab((current) => (current === tab ? null : tab))
  }

  // Roving tabindex fallback for toolbar arrow-key navigation when native focusgroup is unsupported
  function handleToolbarKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (nativeFocusGroup) return
    const bar = toolbarRef.current
    if (!bar) return
    const items = Array.from(bar.querySelectorAll<HTMLButtonElement>('[data-rail-item="true"]'))
    if (items.length === 0) return
    if (!(event.target instanceof HTMLButtonElement)) return
    const currentIndex = items.indexOf(event.target)
    if (currentIndex === -1) return

    const computed = typeof window !== 'undefined' ? getComputedStyle(bar) : null
    const vertical = computed
      ? computed.flexDirection === 'column' || bar.getAttribute('aria-orientation') === 'vertical'
      : bar.getAttribute('aria-orientation') === 'vertical'
    const rtl = computed?.direction === 'rtl'
    let nextIndex: number | null = null

    if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = items.length - 1
    } else if (vertical && event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % items.length
    } else if (vertical && event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + items.length) % items.length
    } else if (!vertical && event.key === 'ArrowRight') {
      nextIndex = (currentIndex + (rtl ? -1 : 1) + items.length) % items.length
    } else if (!vertical && event.key === 'ArrowLeft') {
      nextIndex = (currentIndex + (rtl ? 1 : -1) + items.length) % items.length
    }

    if (nextIndex !== null) {
      event.preventDefault()
      setActiveToolbarIndex(nextIndex)
      items[nextIndex].focus()
    }
  }

  function updateStyle<Key extends keyof ResumeExtendedStyleValues>(
    key: Key,
    value: ResumeExtendedStyleValues[Key] | null,
  ) {
    pinActiveIfHovered()
    onChange(updateResumeStyle(presentation, key, value))
  }

  function applyNumericSize(pt: number) {
    pinActiveIfHovered()
    const normalized = normalizeFontSizeOverride(pt)
    const snappedPt = fontSizeToPt(normalized, presentation.template_id)
    setSizeDraft(String(snappedPt))
    onChange(updateResumeStyle(presentation, 'font_size', normalized))
  }

  function handleSizeInputChange(raw: string) {
    pinActiveIfHovered()
    setSizeDraft(raw)
    const trimmed = raw.trim()
    if (!trimmed || trimmed.endsWith('.')) return
    const parsed = Number(trimmed)
    if (
      Number.isFinite(parsed)
      && parsed >= MIN_FONT_SIZE_PT
      && parsed <= MAX_FONT_SIZE_PT
      && Math.abs(parsed * 2 - Math.round(parsed * 2)) < 1e-9
    ) {
      onChange(updateResumeStyle(presentation, 'font_size', normalizeFontSizeOverride(parsed)))
    }
  }

  function commitSizeDraft() {
    const trimmed = sizeDraft.trim()
    if (!trimmed) {
      onChange(updateResumeStyle(presentation, 'font_size', null))
      setSizeDraft(String(fontSizeToPt(null, presentation.template_id)))
      return
    }
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed)) {
      setSizeDraft(String(effectiveSizePt))
      return
    }
    applyNumericSize(parsed)
  }

  function stepSize(delta: number) {
    const base = Number.isFinite(Number(sizeDraft.trim())) && sizeDraft.trim() !== ''
      ? Number(sizeDraft.trim())
      : effectiveSizePt
    applyNumericSize(base + delta)
  }

  function applyNumericMargin(inches: number) {
    pinActiveIfHovered()
    const normalized = normalizeMarginOverride(inches)
    const snapped = marginToInches(normalized, presentation.template_id)
    setMarginDraft(snapped.toFixed(2))
    onChange(updateResumeStyle(presentation, 'margin', normalized))
  }

  function handleMarginInputChange(raw: string) {
    pinActiveIfHovered()
    setMarginDraft(raw)
    const trimmed = raw.trim()
    if (!trimmed || trimmed.endsWith('.')) return
    const parsed = Number(trimmed)
    if (
      Number.isFinite(parsed)
      && parsed >= MIN_MARGIN_IN - 1e-9
      && parsed <= MAX_MARGIN_IN + 1e-9
      && Math.abs(parsed * 20 - Math.round(parsed * 20)) < 1e-9
    ) {
      onChange(updateResumeStyle(presentation, 'margin', normalizeMarginOverride(parsed)))
    }
  }

  function commitMarginDraft() {
    const trimmed = marginDraft.trim()
    if (!trimmed) {
      onChange(updateResumeStyle(presentation, 'margin', null))
      setMarginDraft(marginToInches(null, presentation.template_id).toFixed(2))
      return
    }
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed)) {
      setMarginDraft(effectiveMarginIn.toFixed(2))
      return
    }
    applyNumericMargin(parsed)
  }

  function stepMargin(delta: number) {
    const base = Number.isFinite(Number(marginDraft.trim())) && marginDraft.trim() !== ''
      ? Number(marginDraft.trim())
      : effectiveMarginIn
    applyNumericMargin(stepMarginInches(base, delta))
  }

  function handleRestoreDefaults() {
    if (!customized) return
    onChange({
      ...presentation,
      style_options: { ...DEFAULT_RESUME_STYLE_OPTIONS },
    })
    setAnnouncement('Restored layout default styling')
  }

  function handleUndo() {
    if (!canUndo || !onUndo) return
    onUndo()
    setAnnouncement('Undid last design change')
  }

  function handleAutoFit() {
    pinActiveIfHovered()
    if (stylePanelEnabled) {
      onChange(applyCompactFitPreset(presentation))
    } else if (presentation.template_id !== 'compact') {
      onSelectLayout('compact')
    }
  }

  const typeCustomized = activeFont !== null || activeFontSize !== null
  const accentCustomized = activeAccent !== null
  const spaceCustomized = activeDensity !== null || activeMargin !== null
  const detailsCustomized =
    activeHeaderAlignment !== null || activeHeadingStyle !== null || activeContactIcons !== null
  const showPageOverflow = pageCount != null && pageCount > 1
  const isCompactFitApplied = checkCompactFitApplied(presentation, stylePanelEnabled)

  const densityIndex = DENSITY_STEPS.indexOf(effective.density)
  const activeAccentMeta = ACCENTS.find((item) => item.id === effective.accentColor) ?? ACCENTS[0]
  const densityScore = effective.density === 'compact' ? 0 : effective.density === 'balanced' ? 14 : 28
  const marginScore = Math.round((effective.marginInches - MIN_MARGIN_IN) * 35)
  const sizeScore = Math.round((effective.fontSizePt - 8.5) * 9)
  const estimatedSpacePct = Math.min(100, Math.max(24, 30 + sizeScore + densityScore + marginScore))

  const railItems: Array<{
    id: DesignRailTab
    label: string
    ariaLabel: string
    title: string
    modified: boolean
    warning?: boolean
    badge?: string
  }> = [
    {
      id: 'layout',
      label: 'Layout',
      ariaLabel: 'Layout and recipes',
      title: `Layout: ${RESUME_DESIGN_PRESETS[presentation.template_id].name}`,
      modified: false,
    },
    ...(stylePanelEnabled
      ? [
          {
            id: 'type' as const,
            label: 'Type',
            ariaLabel: 'Typography and text size',
            title: `Type: ${effectiveSizePt}pt`,
            modified: typeCustomized,
            badge: `${effectiveSizePt}`,
          },
          {
            id: 'color' as const,
            label: 'Color',
            ariaLabel: 'Accent color',
            title: `Accent color: ${activeAccentMeta.label}`,
            modified: accentCustomized,
          },
          {
            id: 'space' as const,
            label: 'Space',
            ariaLabel: 'Spacing and margins',
            title: showPageOverflow
              ? `Spans ${pageCount} pages. Open Space to tighten layout.`
              : `Spacing: ${DENSITY_LABELS[effective.density]} · ${effective.marginInches.toFixed(2)}"`,
            modified: spaceCustomized,
            warning: showPageOverflow,
          },
          {
            id: 'details' as const,
            label: 'Details',
            ariaLabel: 'Header and line details',
            title: 'Header alignment, section lines, and contact icons',
            modified: detailsCustomized,
          },
        ]
      : []),
  ]

  const flyoutId = `${railId}-flyout`
  const toolbarItemIndexOffset = railItems.length

  const renderRailIcon = (id: DesignRailTab) => {
    switch (id) {
      case 'layout':
        return <LayoutGrid className="h-4 w-4 shrink-0" aria-hidden="true" />
      case 'type':
        return <Type className="h-4 w-4 shrink-0" aria-hidden="true" />
      case 'color':
        return (
          <span
            aria-hidden="true"
            className="h-4 w-4 shrink-0 rounded-full border border-slate-400/70 dark:border-zinc-500 shadow-2xs"
            style={{ backgroundColor: ACCENT_COLOR_HEX[effective.accentColor] }}
          />
        )
      case 'space':
        return <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
      case 'details':
        return <ToggleLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
    }
  }

  return (
    <div
      ref={rootRef}
      data-testid="design-icon-rail"
      onMouseEnter={handleRegionMouseEnter}
      onMouseLeave={handleRegionMouseLeave}
      className="relative flex shrink-0 sm:flex-col border-t sm:border-t-0 sm:border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 select-none"
    >
      {/* Screen reader status for rail action buttons (outside role="toolbar") */}
      <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </p>

      {/* Vertical icon rail on sm+, compact horizontal strip on mobile */}
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Quick design rail"
        aria-orientation="vertical"
        {...({ focusgroup: 'toolbar wrap block' } as Record<string, string>)}
        onKeyDown={handleToolbarKeyDown}
        onFocus={(event) => {
          const bar = toolbarRef.current
          if (!bar) return
          const items = Array.from(bar.querySelectorAll<HTMLButtonElement>('[data-rail-item="true"]'))
          if (!(event.target instanceof HTMLButtonElement)) return
          const idx = items.indexOf(event.target)
          if (idx >= 0) setActiveToolbarIndex(idx)
        }}
        className="flex flex-1 flex-row sm:flex-col items-center justify-between sm:justify-start gap-1 overflow-x-auto sm:overflow-visible px-1.5 py-1.5 sm:w-[58px] sm:py-2"
      >
        <div role="group" aria-label="Design categories" className="flex flex-row sm:flex-col items-center gap-1">
          {railItems.map((item, idx) => {
            const isOpen = activeTab === item.id
            const isPinned = pinnedTab === item.id
            return (
              <button
                key={item.id}
                ref={(node) => {
                  triggerRefs.current[item.id] = node
                }}
                type="button"
                data-rail-item="true"
                data-rail-tab={item.id}
                tabIndex={nativeFocusGroup ? undefined : activeToolbarIndex === idx ? 0 : -1}
                aria-label={item.ariaLabel}
                aria-expanded={isOpen}
                aria-controls={isOpen ? flyoutId : undefined}
                title={item.title}
                onMouseEnter={() => handleTriggerMouseEnter(item.id)}
                onClick={() => handleTriggerClick(item.id)}
                className={`design-rail-btn relative flex min-h-11 min-w-11 sm:w-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-1 ${
                  isOpen
                    ? isPinned
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-zinc-950 shadow-xs'
                      : 'bg-slate-100 text-slate-900 dark:bg-slate-800 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 hover:text-slate-950 dark:hover:bg-slate-800/90 dark:hover:text-white'
                }`}
              >
                {renderRailIcon(item.id)}
                <span className="leading-none tracking-tight">
                  {item.badge ? `${item.badge}pt` : item.label}
                </span>
                {item.warning ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500 ring-2 ring-white dark:ring-slate-900"
                  />
                ) : item.modified ? (
                  <span
                    aria-hidden="true"
                    className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-brand-600 dark:bg-sky-400"
                  />
                ) : null}
              </button>
            )
          })}
        </div>

        {(onUndo || stylePanelEnabled) && (
          <>
            <span
              role="separator"
              aria-orientation="horizontal"
              className="hidden sm:block my-1 w-7 border-t border-slate-200 dark:border-slate-700"
            />
            <div role="group" aria-label="Design history" className="flex flex-row sm:flex-col items-center gap-1 sm:mt-auto">
              {onUndo && (
                <button
                  type="button"
                  data-rail-item="true"
                  tabIndex={nativeFocusGroup ? undefined : activeToolbarIndex === toolbarItemIndexOffset ? 0 : -1}
                  aria-label="Undo design change from rail"
                  aria-disabled={!canUndo}
                  title={canUndo ? 'Undo last design change' : 'No design change to undo'}
                  onClick={handleUndo}
                  className={`design-rail-btn flex min-h-10 min-w-10 sm:w-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                    canUndo
                      ? 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 hover:text-slate-950 dark:hover:bg-slate-800 dark:hover:text-white'
                      : 'text-slate-400 dark:text-slate-600 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="leading-none">Undo</span>
                </button>
              )}
              {stylePanelEnabled && (
                <button
                  type="button"
                  data-rail-item="true"
                  tabIndex={
                    nativeFocusGroup
                      ? undefined
                      : activeToolbarIndex === toolbarItemIndexOffset + (onUndo ? 1 : 0)
                        ? 0
                        : -1
                  }
                  aria-label="Reset all style overrides"
                  aria-disabled={!customized}
                  title={customized ? `Reset ${customizedCount} custom setting${customizedCount === 1 ? '' : 's'}` : 'Using layout defaults'}
                  onClick={handleRestoreDefaults}
                  className={`design-rail-btn flex min-h-10 min-w-10 sm:w-12 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                    customized
                      ? 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 hover:text-slate-950 dark:hover:bg-slate-800 dark:hover:text-white'
                      : 'text-slate-400 dark:text-slate-600 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="leading-none">Reset</span>
                </button>
              )}
            </div>
          </>
        )}
      </div>

      {/* Flyout Popover: opens cleanly to the left of the rail on desktop, above/below on mobile */}
      {activeTab && (
        <div
          ref={flyoutRef}
          id={flyoutId}
          role="region"
          aria-label={`${railItems.find((r) => r.id === activeTab)?.label ?? 'Design'} options`}
          data-testid={`design-rail-flyout-${activeTab}`}
          onMouseEnter={handleRegionMouseEnter}
          onMouseDown={pinActiveIfHovered}
          onFocusCapture={pinActiveIfHovered}
          style={{ ['--flyout-top' as string]: `${flyoutTopPx}px` }}
          className="design-rail-flyout absolute bottom-[calc(100%+6px)] right-2 sm:bottom-auto sm:right-[calc(100%+8px)] sm:top-[var(--flyout-top)] z-30 w-[min(19.5rem,calc(100vw-2rem))] rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-3.5 shadow-xl shadow-slate-900/15 dark:shadow-black/50"
        >
          {/* Flyout Header */}
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-border-theme pb-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold text-content-primary">
                {activeTab === 'layout' && 'Layout & recipes'}
                {activeTab === 'type' && 'Typography'}
                {activeTab === 'color' && 'Accent color'}
                {activeTab === 'space' && 'Space & page fit'}
                {activeTab === 'details' && 'Header & lines'}
              </span>
              {!pinnedTab && (
                <span className="text-[10px] font-medium text-content-muted">(click to pin)</span>
              )}
            </div>
            <button
              type="button"
              aria-label="Close design options"
              onClick={() => closeFlyout(true)}
              className="grid h-6 w-6 place-items-center rounded-md text-content-muted hover:bg-surface-hover hover:text-content-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* LAYOUT FLYOUT */}
          {activeTab === 'layout' && (
            <div className="space-y-3">
              <div>
                <div
                  role="group"
                  aria-label="Rail layout preset"
                  className="grid grid-cols-3 gap-1 rounded-lg border border-border-theme bg-surface-subtle p-0.5"
                >
                  {Object.values(RESUME_DESIGN_PRESETS).map((option) => {
                    const active = option.id === presentation.template_id
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-label={`${option.name} template`}
                        aria-pressed={active}
                        title={option.description}
                        onClick={() => {
                          pinActiveIfHovered()
                          onSelectLayout(option.id)
                        }}
                        className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                          active ? SEG_ACTIVE : SEG_INACTIVE
                        }`}
                      >
                        {option.name}
                      </button>
                    )
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-content-muted">
                  {RESUME_DESIGN_PRESETS[presentation.template_id].description}
                </p>
              </div>

              {stylePanelEnabled && (
                <div className="border-t border-border-theme pt-2.5">
                  <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-content-muted">
                    <Sparkles className="h-3 w-3 text-brand-600 dark:text-sky-400" aria-hidden="true" />
                    <span>Quick recipes</span>
                  </div>
                  <div className="grid gap-1">
                    {RESUME_STYLE_RECIPES.map((recipe) => {
                      const active = presentationsMatch(presentation, recipe.presentation)
                      return (
                        <button
                          key={recipe.id}
                          type="button"
                          aria-label={`Apply ${recipe.name} recipe`}
                          aria-pressed={active}
                          onClick={() => {
                            pinActiveIfHovered()
                            onChange(recipe.presentation)
                          }}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white dark:border-white dark:bg-white dark:text-zinc-950'
                              : 'border-border-theme bg-surface text-content-primary hover:bg-surface-subtle'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold leading-tight">{recipe.name}</div>
                            <div className={`text-[10px] truncate ${active ? 'opacity-80' : 'text-content-muted'}`}>
                              {recipe.subtitle}
                            </div>
                          </div>
                          {active && <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              <div className="border-t border-border-theme pt-2">
                <button
                  type="button"
                  aria-expanded={showSamples}
                  onClick={() => {
                    pinActiveIfHovered()
                    setShowSamples((current) => !current)
                  }}
                  className="inline-flex w-full items-center justify-between rounded-md px-1 py-1 text-xs font-medium text-content-muted hover:text-content-primary transition-colors"
                >
                  <span>Compare template samples</span>
                  {showSamples ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
                {showSamples && (
                  <div className="mt-2 max-h-60 overflow-y-auto pr-1">
                    <ResumeTemplateGallery
                      embedded
                      selected={presentation.template_id}
                      onSelect={(id) => {
                        pinActiveIfHovered()
                        onSelectLayout(id)
                      }}
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TYPE FLYOUT */}
          {activeTab === 'type' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <label htmlFor={fontSelectId} className="block text-[11px] font-medium text-content-muted">
                  Font family
                </label>
                <select
                  id={fontSelectId}
                  aria-label="Rail font family"
                  value={activeFont ?? ''}
                  onChange={(event) => {
                    const value = event.target.value
                    updateStyle(
                      'font_family',
                      value ? (value as ResumeExtendedStyleValues['font_family']) : null,
                    )
                  }}
                  className="h-8 w-full rounded-lg border border-border-theme bg-surface-subtle px-2.5 text-xs font-medium text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                >
                  <option value="">Layout default</option>
                  {FONT_OPTIONS.map((font) => (
                    <option key={font.id} value={font.id}>
                      {font.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor={sizeInputId} className="text-[11px] font-medium text-content-muted">
                    Text size (8.5 to 13 pt)
                  </label>
                  {activeFontSize !== null && (
                    <button
                      type="button"
                      onClick={() => updateStyle('font_size', null)}
                      className="text-[11px] font-medium text-brand-600 hover:underline dark:text-sky-400"
                    >
                      Default
                    </button>
                  )}
                </div>
                <div className="inline-flex h-9 w-full items-center rounded-lg border border-border-theme bg-surface-subtle overflow-hidden focus-within:ring-2 focus-within:ring-brand-600">
                  <button
                    type="button"
                    aria-label="Decrease rail text size"
                    disabled={effectiveSizePt <= MIN_FONT_SIZE_PT}
                    onClick={() => stepSize(-FONT_SIZE_STEP_PT)}
                    className="grid h-full w-9 place-items-center text-content-muted hover:bg-surface-hover hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <input
                    id={sizeInputId}
                    type="number"
                    inputMode="decimal"
                    min={MIN_FONT_SIZE_PT}
                    max={MAX_FONT_SIZE_PT}
                    step={FONT_SIZE_STEP_PT}
                    aria-label="Rail text size in pt"
                    value={sizeDraft}
                    onChange={(event) => handleSizeInputChange(event.target.value)}
                    onBlur={commitSizeDraft}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitSizeDraft()
                      }
                    }}
                    className="studio-pt-input h-full flex-1 bg-transparent text-center text-sm font-semibold tabular-nums text-content-primary focus:outline-none"
                  />
                  <span className="pr-2 text-xs font-medium text-content-muted select-none">pt</span>
                  <button
                    type="button"
                    aria-label="Increase rail text size"
                    disabled={effectiveSizePt >= MAX_FONT_SIZE_PT}
                    onClick={() => stepSize(FONT_SIZE_STEP_PT)}
                    className="grid h-full w-9 place-items-center text-content-muted hover:bg-surface-hover hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {typeCustomized && (
                <button
                  type="button"
                  onClick={() => {
                    pinActiveIfHovered()
                    onChange(updateMultipleStyles(presentation, { font_family: null, font_size: null }))
                  }}
                  className="text-[11px] font-medium text-content-muted hover:text-content-primary underline underline-offset-2"
                >
                  Reset typography to default
                </button>
              )}
            </div>
          )}

          {/* COLOR FLYOUT */}
          {activeTab === 'color' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 py-1">
                <div className="flex items-center gap-3">
                  {ACCENTS.map((accent) => {
                    const isOverride = activeAccent === accent.id
                    const isEffective = effective.accentColor === accent.id
                    return (
                      <button
                        key={accent.id}
                        type="button"
                        aria-label={`Rail ${accent.label} accent`}
                        aria-pressed={isOverride}
                        title={accent.label}
                        onClick={() => updateStyle('accent_color', accent.id)}
                        className={`h-6 w-6 shrink-0 rounded-full border border-slate-400/50 dark:border-zinc-500/70 transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2 focus-visible:ring-offset-surface motion-reduce:transition-none ${accent.swatch} ${
                          isOverride
                            ? 'ring-2 ring-slate-900 ring-offset-2 ring-offset-surface dark:ring-white'
                            : isEffective
                              ? 'ring-1 ring-slate-400 ring-offset-2 ring-offset-surface dark:ring-zinc-400'
                              : ''
                        }`}
                      />
                    )
                  })}
                </div>
                <span className="text-xs font-medium text-content-secondary">{activeAccentMeta.label}</span>
              </div>
              {accentCustomized && (
                <button
                  type="button"
                  onClick={() => updateStyle('accent_color', null)}
                  className="text-[11px] font-medium text-content-muted hover:text-content-primary underline underline-offset-2"
                >
                  Reset accent color to default
                </button>
              )}
            </div>
          )}

          {/* SPACE FLYOUT */}
          {activeTab === 'space' && (
            <div className="space-y-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor={densitySliderId} className="font-medium text-content-muted">
                    Spacing rhythm
                  </label>
                  <span className="font-semibold text-content-primary">{DENSITY_LABELS[effective.density]}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateStyle('density', 'compact')}
                    className="text-[11px] font-medium text-content-muted hover:text-content-primary"
                  >
                    Tight
                  </button>
                  <input
                    id={densitySliderId}
                    type="range"
                    min={0}
                    max={2}
                    step={1}
                    value={densityIndex}
                    aria-label="Rail spacing density"
                    aria-valuetext={DENSITY_LABELS[effective.density]}
                    onChange={(event) => {
                      const next = DENSITY_STEPS[Number(event.target.value)] ?? 'balanced'
                      updateStyle('density', next)
                    }}
                    className="studio-range-slider flex-1"
                    style={{
                      '--attr-min': 0,
                      '--attr-max': 2,
                      '--control-value': densityIndex,
                    } as CSSProperties}
                  />
                  <button
                    type="button"
                    onClick={() => updateStyle('density', 'spacious')}
                    className="text-[11px] font-medium text-content-muted hover:text-content-primary"
                  >
                    Open
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor={marginInputId} className="text-[11px] font-medium text-content-muted">
                    Page margins (0.40 to 0.85 in)
                  </label>
                  {activeMargin !== null && (
                    <button
                      type="button"
                      onClick={() => updateStyle('margin', null)}
                      className="text-[11px] font-medium text-brand-600 hover:underline dark:text-sky-400"
                    >
                      Default
                    </button>
                  )}
                </div>
                <div className="inline-flex h-9 w-full items-center rounded-lg border border-border-theme bg-surface-subtle overflow-hidden focus-within:ring-2 focus-within:ring-brand-600">
                  <button
                    type="button"
                    aria-label="Decrease rail margin"
                    disabled={effectiveMarginIn <= MIN_MARGIN_IN}
                    onClick={() => stepMargin(-MARGIN_STEP_IN)}
                    className="grid h-full w-9 place-items-center text-content-muted hover:bg-surface-hover hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors"
                  >
                    <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <input
                    id={marginInputId}
                    type="number"
                    inputMode="decimal"
                    min={MIN_MARGIN_IN}
                    max={MAX_MARGIN_IN}
                    step={MARGIN_STEP_IN}
                    aria-label="Rail margin in inches"
                    value={marginDraft}
                    onChange={(event) => handleMarginInputChange(event.target.value)}
                    onBlur={commitMarginDraft}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        commitMarginDraft()
                      }
                    }}
                    className="studio-pt-input h-full flex-1 bg-transparent text-center text-sm font-semibold tabular-nums text-content-primary focus:outline-none"
                  />
                  <span className="pr-2 text-xs font-medium text-content-muted select-none">in</span>
                  <button
                    type="button"
                    aria-label="Increase rail margin"
                    disabled={effectiveMarginIn >= MAX_MARGIN_IN}
                    onClick={() => stepMargin(MARGIN_STEP_IN)}
                    className="grid h-full w-9 place-items-center text-content-muted hover:bg-surface-hover hover:text-content-primary disabled:opacity-35 disabled:pointer-events-none transition-colors"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="border-t border-border-theme pt-2.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  {showPageOverflow ? (
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      Spans {pageCount} pages
                    </span>
                  ) : pageCount === 1 ? (
                    <span className="font-medium text-emerald-700 dark:text-emerald-300">
                      Fits on 1 page
                    </span>
                  ) : (
                    <span className="text-content-muted">Space budget</span>
                  )}
                  {showPageOverflow && (!isCompactFitApplied ? (
                    <button
                      type="button"
                      onClick={handleAutoFit}
                      title="Apply Condensed layout, 9.5pt text, tight spacing, and 0.40in margins"
                      className="journey-btn-secondary !min-h-6 !py-0.5 !px-2 text-[11px] inline-flex items-center gap-1"
                    >
                      <Minimize2 className="h-3 w-3" aria-hidden="true" />
                      <span>Fit to 1 page</span>
                    </button>
                  ) : checkingFit ? (
                    <button
                      type="button"
                      disabled
                      aria-busy="true"
                      className="inline-flex min-h-6 items-center gap-1 rounded-lg border border-amber-300/90 dark:border-amber-700/70 bg-amber-50/70 dark:bg-amber-950/40 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 opacity-80"
                    >
                      <LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      <span>Checking fit...</span>
                    </button>
                  ) : onAiTrimOnePage ? (
                    <button
                      type="button"
                      disabled={aiTrimLoading}
                      onClick={() => {
                        pinActiveIfHovered()
                        onAiTrimOnePage()
                      }}
                      title="Compact layout is already applied. Trim filler words from long bullets while keeping all metrics"
                      className="inline-flex min-h-6 items-center gap-1 rounded-lg border border-amber-300/90 dark:border-amber-700/70 bg-amber-50/90 dark:bg-amber-950/50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {aiTrimLoading ? (
                        <LoaderCircle className="h-3 w-3 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                      ) : (
                        <Scissors className="h-3 w-3" aria-hidden="true" />
                      )}
                      <span>{aiTrimLoading ? 'Trimming...' : 'AI trim bullets'}</span>
                    </button>
                  ) : (
                    <span className="text-[11px] font-medium text-content-muted">Compact fit</span>
                  ))}
                </div>
                {showPageOverflow && isCompactFitApplied && !checkingFit && (
                  <p className="text-[10px] leading-snug text-content-muted">
                    Minimum layout applied (9.5pt, 0.40in). Still {pageCount} pages.
                  </p>
                )}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
                  <div
                    className={`h-full rounded-full transition-all duration-200 motion-reduce:transition-none ${
                      showPageOverflow
                        ? 'bg-amber-500'
                        : pageCount === 1
                          ? 'bg-emerald-500'
                          : 'bg-slate-900 dark:bg-zinc-200'
                    }`}
                    style={{ width: `${showPageOverflow ? 100 : estimatedSpacePct}%` }}
                  />
                </div>
              </div>

              {spaceCustomized && (
                <button
                  type="button"
                  onClick={() => {
                    pinActiveIfHovered()
                    onChange(updateMultipleStyles(presentation, { density: null, margin: null }))
                  }}
                  className="text-[11px] font-medium text-content-muted hover:text-content-primary underline underline-offset-2"
                >
                  Reset spacing and margins
                </button>
              )}
            </div>
          )}

          {/* DETAILS FLYOUT */}
          {activeTab === 'details' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-content-muted">Header align</span>
                <div
                  role="group"
                  aria-label="Rail header alignment"
                  className="inline-flex h-7 items-center rounded-lg border border-border-theme bg-surface-subtle p-0.5"
                >
                  <button
                    type="button"
                    aria-label="Rail centered header"
                    aria-pressed={activeHeaderAlignment === 'center'}
                    onClick={() => updateStyle('header_alignment', 'center')}
                    className={`inline-flex h-full items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors ${
                      effective.headerAlignment === 'center' ? SEG_ACTIVE : SEG_INACTIVE
                    }`}
                  >
                    <AlignCenter className="h-3 w-3" aria-hidden="true" />
                    Center
                  </button>
                  <button
                    type="button"
                    aria-label="Rail left header"
                    aria-pressed={activeHeaderAlignment === 'left'}
                    onClick={() => updateStyle('header_alignment', 'left')}
                    className={`inline-flex h-full items-center gap-1 rounded-md px-2 text-[11px] font-semibold transition-colors ${
                      effective.headerAlignment === 'left' ? SEG_ACTIVE : SEG_INACTIVE
                    }`}
                  >
                    <AlignLeft className="h-3 w-3" aria-hidden="true" />
                    Left
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-content-muted">Section lines</span>
                <button
                  type="button"
                  aria-label="Rail section dividers"
                  aria-pressed={effective.headingStyle === 'ruled'}
                  onClick={() =>
                    updateStyle('heading_style', effective.headingStyle === 'ruled' ? 'clean' : 'ruled')
                  }
                  className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                    effective.headingStyle === 'ruled'
                      ? 'border-border-theme bg-surface-subtle text-content-primary'
                      : 'border-border-theme bg-surface text-content-muted'
                  }`}
                >
                  {effective.headingStyle === 'ruled' ? 'On' : 'Off'}
                </button>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-content-muted">Contact icons</span>
                <button
                  type="button"
                  aria-label="Rail contact icons"
                  aria-pressed={effective.contactIcons}
                  onClick={() => updateStyle('contact_icons', !effective.contactIcons)}
                  className={`inline-flex h-7 items-center rounded-lg border px-2.5 text-[11px] font-semibold transition-colors ${
                    effective.contactIcons
                      ? 'border-border-theme bg-surface-subtle text-content-primary'
                      : 'border-border-theme bg-surface text-content-muted'
                  }`}
                >
                  {effective.contactIcons ? 'On' : 'Off'}
                </button>
              </div>

              {detailsCustomized && (
                <button
                  type="button"
                  onClick={() => {
                    pinActiveIfHovered()
                    onChange(
                      updateMultipleStyles(presentation, {
                        header_alignment: null,
                        heading_style: null,
                        contact_icons: null,
                      }),
                    )
                  }}
                  className="text-[11px] font-medium text-content-muted hover:text-content-primary underline underline-offset-2"
                >
                  Reset layout details
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
