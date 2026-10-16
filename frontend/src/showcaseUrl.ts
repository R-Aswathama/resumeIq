/**
 * Constructs the canonical public showcase URL for an executive candidate share link.
 *
 * Priority:
 * 1. Explicit VITE_PUBLIC_APP_URL override if present.
 * 2. Current origin for local development (localhost / 127.0.0.1 / [::1]).
 * 3. Canonical production host: https://tryresumeiq.com
 */
export function buildShowcaseUrl(token: string): string {
  const configured = (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined)?.trim()
  if (configured) {
    return `${configured.replace(/\/+$/, '')}/showcase/${encodeURIComponent(token)}`
  }

  if (typeof window !== 'undefined' && window.location) {
    const { hostname, origin } = window.location
    if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]') {
      return `${origin}/showcase/${encodeURIComponent(token)}`
    }
  }

  return `https://tryresumeiq.com/showcase/${encodeURIComponent(token)}`
}
