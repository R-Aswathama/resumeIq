import { useEffect, useRef, type KeyboardEvent, type MouseEvent } from 'react'
import {
  AlignCenter,
  AlignLeft,
  ArrowDown,
  ArrowUp,
  EyeOff,
  Heading,
  Minus,
  Pencil,
  Sparkles,
} from 'lucide-react'
import type { ResumeExtendedStyleValues } from '../../types'
import type { CanvasBulletSuggestion } from './canvasAiHighlights'
import { ACCENT_COLOR_HEX, type ResolvedResumeStyle } from './resumeStyleState'

export interface CanvasEditTarget {
  section: string
  entryId?: string
  bulletId?: string
  field?: 'contact' | 'summary' | 'heading'
}

export interface InteractiveCanvasActions {
  onEditBlock: (target: string, details?: Omit<CanvasEditTarget, 'section'>) => void
  onSelectSection?: (section: string) => void
  onMoveSection: (sectionId: string, direction: -1 | 1, neighborSectionId?: string) => void
  onReorderSection?: (sectionId: string, targetIndex: number, orderedVisibleIds: string[]) => void
  onRenameSection?: (sectionId: string, title: string) => void
  onToggleSectionVisible?: (sectionId: string, visible: boolean) => void
  onToggleSectionTitle?: (sectionId: string) => void
  onUpdateStyle?: <Key extends keyof ResumeExtendedStyleValues>(
    key: Key,
    value: ResumeExtendedStyleValues[Key],
  ) => void
  canEditExtendedStyle?: boolean
  onApplyBulletSuggestion?: (suggestion: CanvasBulletSuggestion) => void
  onAddMissingSkill?: (skill: string) => void
  onDismissAiSuggestion?: (key: string) => void
  onUndoAiEdit?: () => void
  aiUndoLabel?: string | null
}

const ACCENT_OPTIONS: Array<{
  value: ResumeExtendedStyleValues['accent_color']
  label: string
}> = [
  { value: 'black', label: 'Black' },
  { value: 'navy', label: 'Navy' },
  { value: 'teal', label: 'Teal' },
  { value: 'slate', label: 'Slate' },
  { value: 'forest', label: 'Forest' },
]

function hasNativeFocusgroup(): boolean {
  return typeof HTMLElement !== 'undefined' && 'focusGroup' in HTMLElement.prototype
}

function getToolbarButtons(toolbar: HTMLElement): HTMLButtonElement[] {
  return Array.from(toolbar.querySelectorAll<HTMLButtonElement>('button[type="button"]'))
}

function useToolbarRovingFocus(onDismiss?: () => void) {
  const toolbarRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const bar = toolbarRef.current
    if (!bar || hasNativeFocusgroup()) return

    const buttons = getToolbarButtons(bar)
    if (buttons.length === 0) return

    const hasZero = buttons.some((button) => button.tabIndex === 0)
    if (!hasZero) {
      buttons.forEach((button, index) => {
        button.tabIndex = index === 0 ? 0 : -1
      })
    }

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target
      if (!(target instanceof HTMLButtonElement)) return
      const currentButtons = getToolbarButtons(bar)
      if (!currentButtons.includes(target)) return
      currentButtons.forEach((button) => {
        button.tabIndex = button === target ? 0 : -1
      })
    }

    bar.addEventListener('focusin', handleFocusIn)
    return () => bar.removeEventListener('focusin', handleFocusIn)
  })

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onDismiss?.()
      return
    }
    if (hasNativeFocusgroup()) return
    const bar = toolbarRef.current
    if (!bar) return
    const buttons = getToolbarButtons(bar)
    if (buttons.length === 0) return

    const activeIndex = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const rtl = typeof window !== 'undefined' && window.getComputedStyle(bar).direction === 'rtl'
    let nextIndex: number | null = null

    if (event.key === 'ArrowRight') {
      const step = rtl ? -1 : 1
      nextIndex = activeIndex < 0 ? 0 : (activeIndex + step + buttons.length) % buttons.length
    } else if (event.key === 'ArrowLeft') {
      const step = rtl ? 1 : -1
      nextIndex = activeIndex < 0 ? 0 : (activeIndex + step + buttons.length) % buttons.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = buttons.length - 1
    }

    if (nextIndex !== null) {
      event.preventDefault()
      buttons.forEach((button, index) => {
        button.tabIndex = index === nextIndex ? 0 : -1
      })
      buttons[nextIndex].focus()
    }
  }

  return { toolbarRef, handleKeyDown }
}

const focusgroupProps = { focusgroup: 'toolbar wrap' } as Record<string, string>

function stopBubble(event: MouseEvent) {
  event.stopPropagation()
}

function ToolbarSeparator() {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      className="mx-0.5 h-3.5 w-0 border-l border-slate-600/80 dark:border-zinc-700"
    />
  )
}

interface CanvasHeaderToolbarProps {
  style: ResolvedResumeStyle
  actions: InteractiveCanvasActions
  pinned: boolean
  onAnnounce: (message: string) => void
  onDismiss: () => void
}

export function CanvasHeaderToolbar({
  style,
  actions,
  pinned,
  onAnnounce,
  onDismiss,
}: CanvasHeaderToolbarProps) {
  const { toolbarRef, handleKeyDown } = useToolbarRovingFocus(onDismiss)
  const canStyle = Boolean(actions.onUpdateStyle)
  const canAlign = Boolean(actions.onUpdateStyle && actions.canEditExtendedStyle)

  return (
    <div
      data-canvas-toolbar="header"
      data-pinned={String(pinned)}
      onClick={stopBubble}
      className="canvas-block-toolbar absolute right-0 top-0 z-20 -translate-y-full pb-1.5"
    >
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Header quick actions"
        onKeyDown={handleKeyDown}
        {...focusgroupProps}
        className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-slate-700/90 bg-slate-900/95 px-1.5 py-1 text-slate-100 shadow-lg backdrop-blur-sm dark:border-zinc-700 dark:bg-zinc-900/95"
      >
        {canAlign && (
          <>
            <div role="group" aria-label="Quick header alignment" className="inline-flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Center header"
                aria-pressed={style.headerAlignment === 'center'}
                title="Center header"
                onClick={() => {
                  actions.onUpdateStyle?.('header_alignment', 'center')
                  onAnnounce('Header aligned center')
                }}
                className="canvas-toolbar-btn"
              >
                <AlignCenter className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="Align header left"
                aria-pressed={style.headerAlignment === 'left'}
                title="Align header left"
                onClick={() => {
                  actions.onUpdateStyle?.('header_alignment', 'left')
                  onAnnounce('Header aligned left')
                }}
                className="canvas-toolbar-btn"
              >
                <AlignLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <ToolbarSeparator />
          </>
        )}

        {canStyle && (
          <>
            <div role="group" aria-label="Header options" className="inline-flex items-center gap-0.5">
              <button
                type="button"
                aria-label="Toggle contact icons"
                aria-pressed={style.contactIcons}
                title={style.contactIcons ? 'Hide contact icons' : 'Show contact icons'}
                onClick={() => {
                  const next = !style.contactIcons
                  actions.onUpdateStyle?.('contact_icons', next)
                  onAnnounce(next ? 'Contact icons shown' : 'Contact icons hidden')
                }}
                className="canvas-toolbar-btn gap-1 px-1.5 text-[11px] font-medium"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Icons</span>
              </button>
            </div>
            <ToolbarSeparator />
            <div role="group" aria-label="Quick accent color" className="inline-flex items-center gap-1 px-0.5">
              {ACCENT_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-label={`Set accent color to ${option.label}`}
                  aria-pressed={style.accentColor === option.value}
                  title={`Accent: ${option.label}`}
                  onClick={() => {
                    actions.onUpdateStyle?.('accent_color', option.value)
                    onAnnounce(`Accent color set to ${option.label}`)
                  }}
                  className="canvas-toolbar-btn canvas-toolbar-swatch"
                >
                  <span
                    aria-hidden="true"
                    className="h-3 w-3 rounded-full border border-white/70"
                    style={{ backgroundColor: ACCENT_COLOR_HEX[option.value] }}
                  />
                </button>
              ))}
            </div>
            <ToolbarSeparator />
          </>
        )}

        <div role="group" aria-label="Header edit" className="inline-flex items-center">
          <button
            type="button"
            aria-label="Edit contact details"
            title="Edit contact details"
            onClick={() => actions.onEditBlock('contact')}
            className="canvas-toolbar-btn gap-1 px-1.5 text-[11px] font-medium"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            <span>Edit</span>
          </button>
        </div>
      </div>
    </div>
  )
}

interface CanvasSectionToolbarProps {
  sectionId: string
  sectionLabel: string
  isSummary: boolean
  hasVisibleTitle: boolean
  prevSectionId: string | null
  nextSectionId: string | null
  style: ResolvedResumeStyle
  actions: InteractiveCanvasActions
  pinned: boolean
  onBeforeMove?: () => void
  onAnnounce: (message: string) => void
  onDismiss: () => void
}

export function CanvasSectionToolbar({
  sectionId,
  sectionLabel,
  isSummary,
  hasVisibleTitle,
  prevSectionId,
  nextSectionId,
  style,
  actions,
  pinned,
  onBeforeMove,
  onAnnounce,
  onDismiss,
}: CanvasSectionToolbarProps) {
  const { toolbarRef, handleKeyDown } = useToolbarRovingFocus(onDismiss)
  const canStyle = Boolean(actions.onUpdateStyle)
  const canHide = Boolean(actions.onToggleSectionVisible)
  const canToggleTitle = Boolean((isSummary || !hasVisibleTitle) && actions.onToggleSectionTitle)
  const canMoveUp = Boolean(prevSectionId)
  const canMoveDown = Boolean(nextSectionId)

  return (
    <div
      data-canvas-toolbar={sectionId}
      data-pinned={String(pinned)}
      onClick={stopBubble}
      className="canvas-block-toolbar absolute right-0 top-0 z-20 -translate-y-full pb-1.5"
    >
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label={`${sectionLabel} section actions`}
        onKeyDown={handleKeyDown}
        {...focusgroupProps}
        className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-slate-700/90 bg-slate-900/95 px-1.5 py-1 text-slate-100 shadow-lg backdrop-blur-sm dark:border-zinc-700 dark:bg-zinc-900/95"
      >
        <div role="group" aria-label="Reorder section" className="inline-flex items-center gap-0.5">
          <button
            type="button"
            aria-label={`Move ${sectionLabel} up`}
            aria-disabled={!canMoveUp}
            title={canMoveUp ? `Move ${sectionLabel} up` : `${sectionLabel} is already first`}
            onClick={() => {
              if (!prevSectionId) return
              onBeforeMove?.()
              actions.onMoveSection(sectionId, -1, prevSectionId)
              onAnnounce(`Moved ${sectionLabel} up`)
            }}
            className="canvas-toolbar-btn"
          >
            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={`Move ${sectionLabel} down`}
            aria-disabled={!canMoveDown}
            title={canMoveDown ? `Move ${sectionLabel} down` : `${sectionLabel} is already last`}
            onClick={() => {
              if (!nextSectionId) return
              onBeforeMove?.()
              actions.onMoveSection(sectionId, 1, nextSectionId)
              onAnnounce(`Moved ${sectionLabel} down`)
            }}
            className="canvas-toolbar-btn"
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {(canStyle || canToggleTitle || canHide) && (
          <>
            <ToolbarSeparator />
            <div role="group" aria-label="Section display" className="inline-flex items-center gap-0.5">
              {canStyle && (
                <button
                  type="button"
                  aria-label="Toggle section dividers"
                  aria-pressed={style.headingStyle === 'ruled'}
                  title={style.headingStyle === 'ruled' ? 'Hide section divider lines' : 'Show section divider lines'}
                  onClick={() => {
                    const next = style.headingStyle === 'ruled' ? 'clean' : 'ruled'
                    actions.onUpdateStyle?.('heading_style', next)
                    onAnnounce(next === 'ruled' ? 'Section dividers shown' : 'Section dividers hidden')
                  }}
                  className="canvas-toolbar-btn gap-1 px-1.5 text-[11px] font-medium"
                >
                  <Minus className="h-3 w-3" aria-hidden="true" />
                  <span>Line</span>
                </button>
              )}
              {canToggleTitle && (
                <button
                  type="button"
                  aria-label={isSummary ? 'Toggle Summary heading' : `Show ${sectionLabel} heading`}
                  aria-pressed={hasVisibleTitle}
                  title={hasVisibleTitle ? `Hide ${sectionLabel} heading` : `Show ${sectionLabel} heading`}
                  onClick={() => {
                    actions.onToggleSectionTitle?.(sectionId)
                    onAnnounce(hasVisibleTitle ? `${sectionLabel} heading hidden` : `${sectionLabel} heading shown`)
                  }}
                  className="canvas-toolbar-btn gap-1 px-1.5 text-[11px] font-medium"
                >
                  <Heading className="h-3 w-3" aria-hidden="true" />
                  <span>Title</span>
                </button>
              )}
              {canHide && (
                <button
                  type="button"
                  aria-label={`Hide ${sectionLabel} section`}
                  title={`Hide ${sectionLabel} from resume`}
                  onClick={() => {
                    actions.onToggleSectionVisible?.(sectionId, false)
                    onAnnounce(`Hidden ${sectionLabel} section`)
                    onDismiss()
                  }}
                  className="canvas-toolbar-btn gap-1 px-1.5 text-[11px] font-medium hover:text-amber-200"
                >
                  <EyeOff className="h-3 w-3" aria-hidden="true" />
                  <span>Hide</span>
                </button>
              )}
            </div>
          </>
        )}

        <ToolbarSeparator />
        <div role="group" aria-label="Section edit" className="inline-flex items-center">
          <button
            type="button"
            aria-label={`Edit ${sectionLabel}`}
            title={`Edit ${sectionLabel}`}
            onClick={() => actions.onEditBlock(sectionId)}
            className="canvas-toolbar-btn gap-1 px-1.5 text-[11px] font-medium"
          >
            <Pencil className="h-3 w-3" aria-hidden="true" />
            <span>Edit</span>
          </button>
        </div>
      </div>
    </div>
  )
}
