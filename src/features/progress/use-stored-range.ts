import { useState } from 'react'
import { DEFAULT_RANGE, parseRange, type RangeKey } from './ranges'

// The chosen range is remembered on this device, per person (like the baseline prompt).
const rangeKey = (userId: string) => `themirror.progress-range.${userId}`

function read(userId: string | null): RangeKey {
  if (userId === null) return DEFAULT_RANGE
  try {
    return parseRange(window.localStorage.getItem(rangeKey(userId)))
  } catch {
    return DEFAULT_RANGE // storage can be blocked; the default then applies on every visit
  }
}

/** The time range of the Progress page, kept on this device. */
export function useStoredRange(userId: string | null): [RangeKey, (next: RangeKey) => void] {
  const [range, setRange] = useState(() => read(userId))
  return [
    range,
    (next) => {
      setRange(next)
      if (userId === null) return
      try {
        window.localStorage.setItem(rangeKey(userId), next)
      } catch {
        // Nothing else to do: the range then lasts until the page is closed.
      }
    },
  ]
}
