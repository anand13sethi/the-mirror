import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react'
import { cn } from '@/lib/utils'
import { nearestIndex } from '../series'

const TOOLTIP_WIDTH = 176
const TOOLTIP_HEIGHT = 88

type Props = {
  /** The chart's name, for assistive technology: "Weight over time". */
  label: string
  width: number
  height: number
  /** The x of each thing that can be selected, left to right. */
  xs: readonly number[]
  /** The y a tooltip points at, for the thing at that index. */
  anchorY: (index: number) => number
  /** The selected thing in words, spoken when the arrow keys move to it. */
  describe: (index: number) => string
  /** The tooltip's lines, shown for a tap, a hover or the keyboard. */
  tooltip: (index: number) => ReactNode
  /** The drawing. Receives the selected index so it can mark it. */
  children: (active: number | null) => ReactNode
  className?: string
}

/**
 * The shared frame of every chart on Progress: it holds the SVG, finds the nearest entry for a
 * tap or a hover, and moves between entries with the arrow keys (Home and End jump, Escape clears).
 * One tab stop for the whole chart, with the selected entry read out in a status line; the sr-only
 * table that each chart adds beside it carries the same facts for people who browse instead.
 * The tooltip never animates.
 */
export function ChartFrame({
  label,
  width,
  height,
  xs,
  anchorY,
  describe,
  tooltip,
  children,
  className,
}: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number | null>(null)
  const shown = active !== null && active < xs.length ? active : null

  // A tap on the page outside the chart dismisses its tooltip (iOS does not blur on such a tap).
  useEffect(() => {
    if (shown === null) return
    const outside = (event: Event) => {
      if (box.current && event.target instanceof Node && !box.current.contains(event.target)) {
        setActive(null)
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [shown])

  function pick(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    const index = nearestIndex(xs, event.clientX - rect.left)
    if (index >= 0) setActive(index)
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const last = xs.length - 1
    if (last < 0) return
    const current = shown
    let next: number
    switch (event.key) {
      case 'ArrowLeft':
      case 'ArrowUp':
        next = current === null ? last : Math.max(0, current - 1)
        break
      case 'ArrowRight':
      case 'ArrowDown':
        next = current === null ? 0 : Math.min(last, current + 1)
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = last
        break
      case 'Escape':
        if (current === null) return
        event.preventDefault()
        setActive(null)
        return
      default:
        return
    }
    event.preventDefault()
    setActive(next)
  }

  const x = shown === null ? 0 : (xs[shown] ?? 0)
  const y = shown === null ? 0 : anchorY(shown)
  const tooltipWidth = Math.min(TOOLTIP_WIDTH, width - 8)
  const left = Math.min(Math.max(x - tooltipWidth / 2, 4), width - tooltipWidth - 4)
  const above = y - 12 - TOOLTIP_HEIGHT >= 0
  // Above the point when there is room, otherwise below it (a short chart lets it hang below).
  const place = above ? { bottom: height - y + 12 } : { top: y + 14 }

  return (
    <div
      ref={box}
      role="group"
      tabIndex={xs.length > 0 ? 0 : -1}
      aria-label={`${label}. Use the left and right arrow keys to move between entries.`}
      onKeyDown={onKeyDown}
      onBlur={() => setActive(null)}
      onPointerDown={pick}
      onPointerMove={(event) => {
        if (event.pointerType === 'mouse' || event.buttons > 0) pick(event)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse') setActive(null)
      }}
      style={{ width, height, touchAction: 'pan-y' }}
      className={cn(
        'relative max-w-full rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <svg
        aria-hidden="true"
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="block max-w-full overflow-visible text-foreground"
      >
        {children(shown)}
      </svg>
      {shown !== null && (
        <div
          aria-hidden="true"
          style={{ left, ...place, width: tooltipWidth }}
          className="pointer-events-none absolute rounded-lg bg-ink px-3 py-2 text-[12px]/[1.4] text-primary-foreground shadow-float"
        >
          {tooltip(shown)}
        </div>
      )}
      <p role="status" className="sr-only">
        {shown === null ? '' : describe(shown)}
      </p>
    </div>
  )
}

export type LegendItem = { key: string; label: string; mark: ReactNode }

/** The little key under a chart. Decorative: each chart's table says the same in words. */
export function ChartLegend({ items }: { items: readonly LegendItem[] }) {
  return (
    <ul
      aria-hidden="true"
      className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-muted-foreground"
    >
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1.5">
          <svg width="18" height="10" viewBox="0 0 18 10" className="text-foreground">
            {item.mark}
          </svg>
          {item.label}
        </li>
      ))}
    </ul>
  )
}
