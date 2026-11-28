import { useEffect, useRef, useState } from 'react'

export function useStudioClipboard() {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const [manualCopy, setManualCopy] = useState<{ text: string } | null>(null)
  useEffect(() => {
    if (!copiedKey) return
    const timer = window.setTimeout(() => setCopiedKey(null), 2000)
    return () => window.clearTimeout(timer)
  }, [copiedKey])

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text)
      setManualCopy(null)
      setCopiedKey(key)
    } catch {
      setCopiedKey(null)
      setManualCopy({ text })
    }
  }
  return { copy, copiedKey, manualCopy, dismiss: () => setManualCopy(null) }
}

export function ManualCopy({ value, dismiss }: { value: { text: string }, dismiss: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { ref.current?.focus(); ref.current?.select() }, [value])
  return <div className="my-3 space-y-2 rounded-xl bg-slate-50 p-3 text-sm dark:bg-zinc-800">
    <label className="block font-semibold">Copy the selected text manually
      <textarea ref={ref} readOnly value={value.text} rows={4} className="mt-2 w-full rounded-lg border bg-white p-2 font-normal dark:border-zinc-600 dark:bg-zinc-950" />
    </label>
    <button type="button" onClick={dismiss} className="font-semibold underline">Done</button>
  </div>
}
