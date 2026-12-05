export function buildShowcaseUrl(token: string): string {
  const configured = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.trim()
  const origin = configured || (typeof window !== 'undefined' ? window.location.origin : 'https://tryresumeiq.com')
  return `${origin.replace(/\/+$/, '')}/showcase/${encodeURIComponent(token)}`
}
