import { useId } from 'react'

export type LogoVariant = 'full' | 'mark'
export type LogoSize = 'sm' | 'md' | 'lg' | 'xl'

interface BrandLogoProps {
  variant?: LogoVariant
  size?: LogoSize
  /** Plays the trajectory "draw" micro-interaction on hover / keyboard focus. */
  animated?: boolean
  showTagline?: boolean
  className?: string
}

const SIZES: Record<LogoSize, { mark: number; text: string }> = {
  sm: { mark: 24, text: 'text-base' },
  md: { mark: 32, text: 'text-lg' },
  lg: { mark: 44, text: 'text-2xl' },
  xl: { mark: 72, text: 'text-4xl' },
}

/**
 * Zig-zag career trajectory crossing the "R": starts outside the resume (raw draft),
 * climbs through milestones with realistic small dips, and ends at a glowing apex (the offer).
 */
const NODES: ReadonlyArray<readonly [number, number]> = [
  [5, 34],
  [15, 26],
  [21, 29],
  [29, 19],
  [34, 22],
  [43, 9],
]
const TRAJECTORY_POINTS = NODES.map(([x, y]) => `${x},${y}`).join(' ')

/** Bold geometric "R" (outer shape + bowl counter, rendered with evenodd). */
const R_PATH =
  'M10 8H26C32.6 8 37 12.4 37 18C37 22.4 34.4 25.6 30.6 26.8L38 40H29L22.4 27.6H18V40H10Z' +
  'M18 15V21H25.5C27.4 21 28.8 19.7 28.8 18C28.8 16.3 27.4 15 25.5 15Z'

export function BrandMark({
  size = 32,
  animated = true,
  className = '',
}: {
  size?: number
  animated?: boolean
  className?: string
}) {
  // Unique per instance so Nav + Footer logos never share gradient/mask/filter IDs.
  const uid = useId().replace(/:/g, '')
  const gradientId = `brand-r-fill-${uid}`
  const streamGradientId = `brand-stream-${uid}`
  const maskId = `brand-r-gap-${uid}`
  const glowId = `brand-glow-${uid}`
  const lastIndex = NODES.length - 1

  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      focusable="false"
      data-testid="brand-mark"
      className={`shrink-0 overflow-visible ${animated ? 'brand-mark-animated' : ''} ${className}`}
    >
      <defs>
        <linearGradient id={gradientId} x1="10" y1="8" x2="38" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#007ba7" />
        </linearGradient>

        {/* High-contrast luminous gradient for the kinetic moving flow beam */}
        <linearGradient id={streamGradientId} x1="5" y1="34" x2="43" y2="9" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="50%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#ff2d95" />
        </linearGradient>

        {/* Cuts a clean gap into the R wherever the trajectory crosses it — works on any background. */}
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
          <rect width="48" height="48" fill="white" />
          <polyline
            points={TRAJECTORY_POINTS}
            fill="none"
            stroke="black"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {NODES.map(([x, y], i) => (
            <circle key={`gap-${x}-${y}`} cx={x} cy={y} r={i === lastIndex ? 5.4 : 4.4} fill="black" />
          ))}
        </mask>

        <filter id={glowId} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="1.4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <path className="brand-r-path" d={R_PATH} fillRule="evenodd" fill={`url(#${gradientId})`} mask={`url(#${maskId})`} />

      {/* Trajectory base line */}
      <polyline
        className="brand-trajectory stroke-brand-500 dark:stroke-brand-400"
        points={TRAJECTORY_POINTS}
        pathLength={1}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={`url(#${glowId})`}
      />

      {/* Kinetic stream flow (active energized light beam moving forward on hover) */}
      <polyline
        className="brand-trajectory-stream"
        points={TRAJECTORY_POINTS}
        pathLength={1}
        stroke={`url(#${streamGradientId})`}
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={`url(#${glowId})`}
      />

      {/* Apex beacon ring (radiates outward at milestone offer apex on hover) */}
      <circle
        className="brand-apex-ping stroke-brand-400 dark:stroke-brand-300"
        cx={43}
        cy={9}
        r={3.4}
        fill="none"
        strokeWidth="1.4"
      />

      {NODES.map(([x, y], i) => (
        <circle
          key={`node-${x}-${y}`}
          className={`brand-node ${
            i === lastIndex
              ? 'fill-white stroke-[#ff2d95] dark:fill-[#0a0a0a] dark:stroke-[#ff2d95]'
              : 'fill-white stroke-brand-500 dark:fill-brand-950 dark:stroke-brand-400'
          }`}
          style={{ animationDelay: `${i * 100}ms` }}
          cx={x}
          cy={y}
          r={i === lastIndex ? 3.4 : 2.4}
          strokeWidth="1.6"
          filter={i === lastIndex ? `url(#${glowId})` : undefined}
        />
      ))}
    </svg>
  )
}

export default function BrandLogo({
  variant = 'full',
  size = 'md',
  animated = true,
  showTagline = false,
  className = '',
}: BrandLogoProps) {
  const s = SIZES[size]

  return (
    <span className={`brand-logo inline-flex select-none items-center gap-2 ${className}`}>
      <BrandMark size={s.mark} animated={animated} />
      {variant === 'full' ? (
        <span className="flex flex-col leading-none">
          <span className={`${s.text} font-bold tracking-tight text-slate-900 dark:text-white`}>
            TryResume<span className="text-brand-600 dark:text-brand-400">IQ</span>
          </span>
          {showTagline && (
            <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Resume to career trajectory
            </span>
          )}
        </span>
      ) : (
        <span className="sr-only">TryResumeIQ</span>
      )}
    </span>
  )
}
