/** The `aria-describedby` value for a control that may have a hint and an error under it. */
export function describedBy(id: string, hasHint: boolean, error: string | undefined) {
  const parts = [hasHint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : undefined
}
