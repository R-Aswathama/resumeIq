// @vitest-environment node
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import postcss, { type Root } from 'postcss'
import tailwindcss from 'tailwindcss'
import loadConfig from 'tailwindcss/loadConfig'
import { beforeAll, describe, expect, it } from 'vitest'

const buttonClasses = [
  'journey-btn-primary',
  'journey-btn-secondary',
  'journey-btn-quiet',
  'journey-btn-danger',
]
let stylesheet: Root

beforeAll(async () => {
  const config = loadConfig(fileURLToPath(new URL('../tailwind.config.js', import.meta.url)))
  const classes = [
    ...buttonClasses,
    'journey-tab', 'journey-disclosure', 'journey-input', 'journey-upload', 'journey-focus-target',
    'journey-title', 'journey-heading', 'journey-subheading', 'journey-copy', 'journey-label',
    'journey-metric-label', 'journey-panel', 'journey-metrics', 'journey-metric-pair',
    'btn-primary', 'input', 'label', 'border-brand-200', 'text-brand-800', 'text-brand-900',
    'editor-workspace', 'editor-view-switch', 'editor-layout', 'editor-preview-pane', 'editor-edit-pane',
  ]
  const sourcePath = new URL('./index.css', import.meta.url)
  const result = await postcss([
    tailwindcss({ ...config, content: [{ raw: `<div class="${classes.join(' ')}"></div>`, extension: 'html' }] }),
  ]).process(readFileSync(sourcePath, 'utf8'), { from: fileURLToPath(sourcePath) })
  stylesheet = result.root
})

function declarations(selector: string, media?: string): Record<string, string> {
  const values: Record<string, string> = {}
  stylesheet.walkRules((rule) => {
    const ruleMedia = rule.parent?.type === 'atrule' && rule.parent.name === 'media' ? rule.parent.params : undefined
    if (ruleMedia !== media) return
    const selectors = rule.selector.replace(/['"]/g, '').split(',').map((item) => item.trim())
    if (!selectors.includes(selector)) return
    rule.nodes.forEach((node) => {
      if (node.type === 'decl') values[node.prop] = node.value
    })
  })
  return values
}

function luminance(color: string): number {
  const match = color.match(/rgb\((\d+) (\d+) (\d+)/)
  if (!match) throw new Error(`Expected an opaque RGB color, received ${color}`)
  const channels = match.slice(1).map((channel) => {
    const value = Number(channel) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}

function contrast(foreground: string, background: string): number {
  const values = [luminance(foreground), luminance(background)].sort((left, right) => right - left)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

describe('Analysis and report visual foundations', () => {
  it('generates the brand shades already referenced by the report', () => {
    expect(declarations('.border-brand-200')['border-color']).toContain('199 210 254')
    expect(declarations('.text-brand-800').color).toContain('55 48 163')
    expect(declarations('.text-brand-900').color).toContain('49 46 129')
  })

  it.each(buttonClasses)('gives %s the shared geometry and keyboard focus', (name) => {
    const style = declarations(`.${name}`)
    expect(style['min-height']).toBe('2.75rem')
    expect(style['border-radius']).toBe('0.75rem')
    expect(style['font-size']).toBe('0.875rem')
    expect(style['line-height']).toBe('1.25rem')
    const focus = declarations(`.${name}:focus-visible`)
    expect(focus['--tw-ring-color']).toContain('79 70 229')
    expect(focus['--tw-ring-offset-width']).toBe('2px')
    expect(declarations(`.${name}:disabled`).opacity).toBe('0.5')
  })

  it('uses the same active treatment for report tabs and input-mode controls', () => {
    expect(declarations('.journey-tab')['min-height']).toBe('2.75rem')
    expect(declarations('.journey-tab[aria-selected=true]')).toEqual(declarations('.journey-tab[aria-pressed=true]'))
    expect(declarations('.journey-tab[aria-selected=true]')).toEqual(declarations('.journey-tab[aria-current=step]'))
    expect(declarations('.journey-tab[aria-selected=true]')['border-color']).toContain('79 70 229')
  })

  it('keeps readable field text and explicit invalid/upload states', () => {
    expect(declarations('.journey-input')['font-size']).toBe('1rem')
    expect(declarations('.journey-input')['min-height']).toBe('2.75rem')
    expect(declarations('.journey-input[aria-invalid=true]')['border-color']).toContain('225 29 72')
    expect(declarations('.journey-upload[aria-invalid=true]')['border-color']).toContain('225 29 72')
    expect(declarations('.journey-upload[data-drag-over=true]')['border-color']).toContain('79 70 229')
  })

  it('meets contrast targets for active controls, body text, field boundaries, and focus', () => {
    for (const name of ['journey-btn-primary', 'journey-btn-secondary', 'journey-btn-danger']) {
      const style = declarations(`.${name}`)
      expect(contrast(style.color, style['background-color'])).toBeGreaterThanOrEqual(4.5)
    }
    const input = declarations('.journey-input')
    expect(contrast(declarations('.journey-copy').color, input['background-color'])).toBeGreaterThanOrEqual(4.5)
    expect(contrast(input['border-color'], input['background-color'])).toBeGreaterThanOrEqual(3)
    expect(contrast(declarations('.journey-input:focus')['--tw-ring-color'], input['background-color'])).toBeGreaterThanOrEqual(3)
  })

  it('shares heading, body, and responsive panel spacing rules', () => {
    expect(declarations('.journey-heading')['font-size']).toBe('1.25rem')
    expect(declarations('.journey-subheading')['font-size']).toBe('1rem')
    expect(declarations('.journey-copy')['line-height']).toBe('1.5rem')
    expect(declarations('.journey-panel').padding).toBe('1.25rem')
    expect(declarations('.journey-panel', '(min-width: 640px)').padding).toBe('1.5rem')
  })

  it('respects reduced motion for controls without changing legacy control rules', () => {
    expect(declarations('.journey-btn-primary', '(prefers-reduced-motion: reduce)')['transition-property']).toBe('none')
    expect(declarations('.journey-input', '(prefers-reduced-motion: reduce)')['transition-property']).toBe('none')
    expect(declarations('.btn-primary')['padding-top']).toBe('0.75rem')
    expect(declarations('.btn-primary:focus')['--tw-ring-color']).toContain('129 140 248')
    expect(declarations('.input')['padding-top']).toBe('0.625rem')
    expect(declarations('.input:focus')['--tw-ring-color']).toContain('99 102 241')
  })

  it('lets metric pairs reflow using text-relative widths rather than fixed viewport columns', () => {
    expect(declarations('.journey-metrics')['grid-template-columns']).toBe('repeat(auto-fit, minmax(min(100%, 34rem), 1fr))')
    expect(declarations('.journey-metric-pair')['grid-template-columns']).toBe('repeat(auto-fit, minmax(min(100%, 16rem), 1fr))')
  })

  it('switches editor panes only when their container has enough text-relative space', () => {
    expect(declarations('.editor-workspace')['container-type']).toBe('inline-size')
    expect(declarations('.editor-workspace')['container-name']).toBe('resume-editor')
    expect(declarations('.editor-preview-pane[data-active=false]').display).toBe('none')
    expect(declarations('.editor-edit-pane[data-active=false]').display).toBe('none')
    const queries: string[] = []
    stylesheet.walkAtRules('container', (rule) => { queries.push(rule.params) })
    expect(queries).toContain('resume-editor (min-width: 65.25em)')
  })
})
