import { useEffect, useRef, useState } from 'react'
import type { CanvasBulletSuggestion } from './canvasAiHighlights'

function quantities(text: string) {
  return text.match(/[$€£]?\d+(?:[,.]\d+)*(?:\s?(?:%|ms\b|seconds?\b|hours?\b|minutes?\b|days?\b|million\b|billion\b|[kmbx]\b))?/gi) ?? []
}

function missingNumbers(text: string, before: string, excerpt = '') {
  const known = new Set(quantities(before + ' ' + excerpt).map(number => number.toLowerCase()))
  return [...new Set(quantities(text).filter(number => !known.has(number.toLowerCase())))]
}

function ChangedWording({ before, after }: { before: string; after: string }) {
  const original = before.split(/(\s+)/)
  const words = after.split(/(\s+)/)
  let start = 0
  let end = 0
  const limit = Math.min(original.length, words.length)
  while (start < limit && original[start] === words[start]) start++
  while (end < limit - start && original[original.length - end - 1] === words[words.length - end - 1]) end++
  const stop = words.length - end
  return <>{words.slice(0, start).join('')}<mark className="rounded bg-brand-50 text-brand-900 dark:bg-brand-950 dark:text-brand-200">{words.slice(start, stop).join('')}</mark>{words.slice(stop).join('')}</>
}

function BulletComparison({ item, onApply, onSkip }: {
  item: CanvasBulletSuggestion
  onApply: (item: CanvasBulletSuggestion) => void
  onSkip: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [wording, setWording] = useState(item.improvement.improved)
  const before = item.currentText ?? item.improvement.original
  const missing = missingNumbers(wording, before, item.vaultExcerpt)
  return <div className="grid gap-3 text-sm">
    <div><h3 className="font-semibold">Current bullet</h3><p className="mt-1 text-content-secondary">{before}</p></div>
    <div><h3 className="font-semibold">Suggested edit</h3>
      {editing ? <textarea autoFocus aria-label="Edit wording" className="journey-input mt-1" rows={3} value={wording} onChange={e => setWording(e.target.value)} /> :
        <p className="mt-1"><ChangedWording before={before} after={wording} /></p>}
    </div>
    {item.improvement.reason && <p className="text-content-secondary">{item.improvement.reason}</p>}
    {item.vaultExcerpt && <blockquote className="border-l-2 border-brand-500 pl-3"><strong>Career Vault excerpt</strong><p>{item.vaultExcerpt}</p></blockquote>}
    {missing.length > 0 && <p role="note" className="rounded-lg bg-amber-50 p-2 text-amber-900 dark:bg-amber-950 dark:text-amber-200">Check {missing.join(', ')} before applying. These numbers do not appear in the source text shown here.</p>}
    <div className="flex flex-wrap gap-2">
      <button className="btn-primary" disabled={!wording.trim() || wording.trim() === before.trim()} onClick={() => onApply({ ...item, improvement: { ...item.improvement, improved: wording.trim() } })}>Apply edit</button>
      {!editing && <button className="btn-outline" onClick={() => setEditing(true)}>Edit wording</button>}
      <button className="journey-btn-quiet" onClick={onSkip}>Skip</button>
    </div>
  </div>
}

export default function BulletReviewDialog({ items, onApply, onBulk, onUndo, onClose, onAudit }: {
  items: CanvasBulletSuggestion[]
  onApply: (item: CanvasBulletSuggestion) => void
  onBulk: (items: CanvasBulletSuggestion[]) => void
  onUndo?: () => void
  onClose: () => void
  onAudit: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const [message, setMessage] = useState('')
  const [skipped, setSkipped] = useState<string[]>([])
  const remaining = items.filter(change => !skipped.includes(change.key))
  const item = remaining[0]
  useEffect(() => {
    const dialog = ref.current!
    const trigger = document.activeElement as HTMLElement | null
    if (typeof dialog.showModal === 'function') dialog.showModal()
    else dialog.setAttribute('open', '')
    return () => { dialog.close?.(); trigger?.focus({ preventScroll: true }) }
  }, [])
  function announce(value: string) {
    setMessage(value)
    heading.current?.focus()
    ref.current?.scrollTo?.(0, 0)
  }
  return <dialog ref={ref} aria-labelledby="bullet-review-title" onCancel={onClose} onKeyDown={event => event.stopPropagation()}
    className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%_-_1rem)] max-w-xl overflow-y-auto rounded-xl border border-border-theme bg-surface p-4 text-content-primary backdrop:bg-black/50 sm:p-6">
    <div className="mb-3 flex items-center justify-between gap-2">
      <h2 id="bullet-review-title" ref={heading} tabIndex={-1} className="text-lg font-bold">Review suggestions</h2>
      <button autoFocus className="journey-btn-quiet" onClick={onClose}>Close</button>
    </div>
    <div className="flex flex-wrap items-center gap-2 text-sm"><p role="status">{message}</p>{message.endsWith('applied.') && onUndo && <button className="journey-btn-quiet" onClick={() => { onUndo(); announce('Edit undone.') }}>Undo</button>}</div>
    {item ? <>
      <p className="mb-3 text-xs font-semibold text-content-secondary"><span className="capitalize">{item.section}</span> · {remaining.length} pending</p>
      <BulletComparison key={item.key + item.bulletId} item={item} onApply={edit => { onApply(edit); announce('Edit applied.') }} onSkip={() => { setSkipped(previous => [...previous, item.key]); announce('Suggestion skipped.') }} />
    </> : <p className="my-3 text-sm">No more bullet edits in this review.</p>}
    {remaining.length > 1 && <details className="mt-4 border-t border-border-theme py-2 text-sm">
      <summary className="cursor-pointer py-2 font-semibold">Review all {remaining.length} edits</summary>
      <ul className="divide-y divide-border-theme">{remaining.map(change => {
        const missing = missingNumbers(change.improvement.improved, change.currentText ?? change.improvement.original, change.vaultExcerpt)
        return <li key={change.bulletId} className="py-2">{change.improvement.improved}{missing.length > 0 && <p className="font-semibold">Check numbers against your records: {missing.join(', ')}</p>}</li>
      })}</ul>
      <button className="btn-outline" onClick={() => { onBulk(remaining); announce('Bullet edits applied.') }}>Apply all ({remaining.length})</button>
    </details>}
    <button className="journey-btn-quiet mt-3" onClick={onAudit}>Open full resume review</button>
  </dialog>
}
