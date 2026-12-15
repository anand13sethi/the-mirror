import { useEffect, useState } from 'react'

/**
 * A temporary `blob:` URL for a chosen file, so it can be shown before it is uploaded. The URL is
 * released when the file changes or the component goes away: object URLs keep the file in memory
 * until they are revoked. Creating one is a side effect that needs that cleanup, so it cannot be
 * made while rendering; it is made in an effect and handed back through state.
 */
export function useObjectUrl(file: File | null): string | null {
  const [entry, setEntry] = useState<{ file: File; url: string } | null>(null)
  useEffect(() => {
    if (file === null) return
    const url = URL.createObjectURL(file)
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the URL only exists after this side effect
    setEntry({ file, url })
    return () => URL.revokeObjectURL(url)
  }, [file])
  // A URL made for an earlier file (or for none) is never shown for this one.
  return entry !== null && entry.file === file ? entry.url : null
}
