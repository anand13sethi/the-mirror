import { useRef, type KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'
import { UPDATE_MODES, type UpdateMode } from '../modes'

type ModeTabsProps = {
  mode: UpdateMode
  onChange: (mode: UpdateMode) => void
  /** Prefix for the tab ids, so the panel can name itself after the selected tab. */
  idBase: string
  /** The id of the one tab panel. Only the selected tab points at it. */
  panelId: string
}

/**
 * A quiet segmented control for the three modes. It is a real tablist: the selected tab is the only
 * one in the tab order, and the arrow keys (plus Home and End) move between tabs and select them,
 * since switching is instant and cheap.
 */
export function ModeTabs({ mode, onChange, idBase, panelId }: ModeTabsProps) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = UPDATE_MODES.findIndex((item) => item.value === mode)
    const last = UPDATE_MODES.length - 1
    let next: number
    if (event.key === 'ArrowRight') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    else return
    event.preventDefault()
    const target = UPDATE_MODES[next]
    if (!target) return
    onChange(target.value)
    refs.current[target.value]?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label="What to leave"
      onKeyDown={onKeyDown}
      className="mb-6 flex w-full gap-1 rounded-pill bg-soft p-1 sm:inline-flex sm:w-auto"
    >
      {UPDATE_MODES.map((item) => {
        const selected = item.value === mode
        return (
          <button
            key={item.value}
            ref={(node) => {
              refs.current[item.value] = node
            }}
            type="button"
            role="tab"
            id={`${idBase}-${item.value}`}
            aria-selected={selected}
            aria-controls={selected ? panelId : undefined}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(item.value)}
            className={cn(
              'min-h-11 flex-auto rounded-pill px-2 text-center text-[13px]/[1.2] font-semibold transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid sm:flex-none sm:px-5 sm:text-[14px]',
              selected
                ? 'bg-surface text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        )
      })}
    </div>
  )
}
