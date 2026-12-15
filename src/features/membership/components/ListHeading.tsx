import type { ReactNode } from 'react'

/** The small serif heading above each list in the circle sheet. Level 3: the sheet title is level 2. */
export function ListHeading({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h3 id={id} className="mb-1 font-display text-[19px]/[1.2] font-medium tracking-[-0.01em]">
      {children}
    </h3>
  )
}
