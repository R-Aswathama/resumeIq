import { useEffect, useRef, useState } from 'react'
import { createReportShareLink, getReportShareLinks, revokeReportShareLink } from '../api/client'
import { buildShowcaseUrl } from '../showcaseUrl'
import type { AnalysisResponse, ReportShareLink } from '../types'
import CandidateShowcase from './CandidateShowcase'

type LinkRow = ReportShareLink & { url?: string }

export default function ReportSharing({ report, ensureReportId }: {
  report: AnalysisResponse
  ensureReportId: () => Promise<string>
}) {
  const [links, setLinks] = useState<LinkRow[]>([])
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [listError, setListError] = useState('')
  const [reload, setReload] = useState(0)
  const [notice, setNotice] = useState('')
  const [preview, setPreview] = useState(false)
  const [now, setNow] = useState(Date.now)
  const dialog = useRef<HTMLDialogElement>(null)
  const previewButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!report.id) return
    let active = true
    setListError('')
    getReportShareLinks(report.id).then(rows => {
      if (!active) return
      // Keep changes made while the list request was in flight, including newly issued URLs.
      setLinks(current => {
        const localIds = new Set(current.map(link => link.id))
        return [...current, ...rows.filter(row => !localIds.has(row.id))]
      })
    }).catch(() => { if (active) setListError('Could not load existing share links.') })
    return () => { active = false }
  }, [report.id, reload])

  useEffect(() => {
    const next = Math.min(...links.filter(link => !link.revoked_at)
      .map(link => Date.parse(link.expires_at)).filter(expiry => expiry > now))
    if (!Number.isFinite(next)) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(Math.max(0, next - Date.now()), 2_147_483_647))
    return () => window.clearTimeout(timer)
  }, [links, now])

  useEffect(() => {
    if (!preview) return
    const node = dialog.current
    if (!node) return
    if (typeof node.showModal === 'function') node.showModal()
    else node.setAttribute('open', '')
    return () => {
      node.close?.()
      previewButton.current?.focus()
    }
  }, [preview])

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setNotice('Link copied.')
    } catch {
      setNotice('Select the link below to copy it manually.')
    }
  }

  async function createLink() {
    if (pending) return
    setPending('create')
    setError('')
    setNotice('')
    try {
      const id = await ensureReportId()
      const { token, ...link } = await createReportShareLink(id)
      const url = buildShowcaseUrl(token)
      setLinks(current => [{ ...link, url }, ...current.filter(item => item.id !== link.id)])
      await copy(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the link.')
    } finally {
      setPending(null)
    }
  }

  async function revoke(id: string) {
    if (pending || !report.id) return
    setPending(id)
    setError('')
    setNotice('')
    try {
      await revokeReportShareLink(report.id, id)
      setLinks(current => current.map(link => link.id === id
        ? { ...link, revoked_at: new Date().toISOString(), url: undefined } : link))
      setNotice('Link revoked.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke the link.')
    } finally {
      setPending(null)
    }
  }

  return <section id="report-sharing" tabIndex={-1} aria-labelledby="report-sharing-heading" className="card min-w-0 scroll-mt-24 p-5 sm:p-6">
    <h2 id="report-sharing-heading" className="text-lg font-bold text-slate-900 dark:text-white">Share this report</h2>
    <p className="journey-copy mt-1">Anyone with the link can see the candidate’s name, role, scores, strengths and summary. Matched requirements can include excerpts from the resume and job description.</p>
    <p className="journey-copy mt-2">Links expire after 24 hours by default. You can revoke each link here at any time.</p>
    <div className="mt-4 flex flex-wrap gap-2">
      <button type="button" ref={previewButton} onClick={() => setPreview(true)} className="btn-outline">Preview what others see</button>
      <button type="button" disabled={Boolean(pending)} onClick={() => void createLink()} className="btn-primary">{pending === 'create' ? 'Creating link…' : 'Create share link'}</button>
    </div>
    {notice && <p role="status" className="journey-copy mt-3">{notice}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-rose-700 dark:text-rose-300">{error}</p>}
    {listError && <p role="alert" className="journey-copy mt-3">{listError} <button type="button" onClick={() => setReload(n => n + 1)} className="font-semibold underline">Retry</button></p>}
    {links.length > 0 && <ul aria-label="Share links" className="mt-4 divide-y divide-slate-200 border-t border-slate-200 dark:divide-zinc-700 dark:border-zinc-700">
      {links.map(link => {
        const expires = new Date(link.expires_at)
        const active = !link.revoked_at && expires.getTime() > Math.max(now, Date.now())
        const date = expires.toLocaleString()
        const url = link.url
        return <li key={link.id} className="flex flex-wrap items-center gap-3 py-3">
          <p className="min-w-0 flex-1 text-sm font-medium">{link.revoked_at ? 'Revoked' : active ? 'Active until' : 'Expired'} · <time dateTime={link.revoked_at ?? link.expires_at}>{link.revoked_at ? new Date(link.revoked_at).toLocaleString() : date}</time></p>
          {active && <button type="button" className="journey-btn-danger" disabled={Boolean(pending)} onClick={() => void revoke(link.id)}>Revoke link</button>}
          {active && url && <div className="flex w-full flex-wrap gap-2">
            <input aria-label="Share link URL" className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950" readOnly value={url} onFocus={event => event.target.select()} />
            <button type="button" className="btn-outline" onClick={() => void copy(url)}>Copy link</button>
          </div>}
        </li>
      })}
    </ul>}
    {preview && <dialog ref={dialog} aria-labelledby="recipient-preview-heading" onCancel={event => { event.preventDefault(); setPreview(false) }}
      className="m-auto max-h-[90dvh] w-[min(70rem,95vw)] max-w-[95vw] overscroll-contain rounded-2xl border border-slate-200 bg-slate-50 p-0 text-slate-900 backdrop:bg-slate-950/55 dark:border-zinc-700 dark:bg-zinc-950 dark:text-white">
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-4 py-3 dark:border-zinc-700 dark:bg-zinc-900">
        <h2 id="recipient-preview-heading" className="font-bold">Recipient preview</h2>
        <button type="button" autoFocus className="btn-outline" onClick={() => setPreview(false)}>Close preview</button>
      </div>
      <div className="p-4 sm:p-6"><CandidateShowcase preview report={{ demo: report.provider === 'mock', result: report.result }} /></div>
    </dialog>}
  </section>
}
