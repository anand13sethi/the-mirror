import { WifiOff } from 'lucide-react'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { cn } from '@/lib/utils'

/**
 * A quiet strip shown while the browser reports no connection. The wrapper is always in the DOM
 * (an empty live region takes no space), so assistive technology reliably announces the message
 * when it appears. The copy does not promise that anything is saved: nothing is, offline.
 */
export function OfflineBanner({
  className,
  bannerClassName,
}: {
  /** Classes for the always-present live region. Must not add space of its own. */
  className?: string
  /** Classes for the visible strip, e.g. its margin. */
  bannerClassName?: string
}) {
  const online = useOnlineStatus()
  return (
    <div role="status" aria-live="polite" className={className}>
      {!online && (
        <div
          className={cn(
            'flex items-center gap-2 rounded-lg bg-warning-soft px-[14px] py-3 text-[12px] font-semibold text-warning',
            bannerClassName,
          )}
        >
          <WifiOff aria-hidden="true" className="size-4 shrink-0" />
          <span>You&rsquo;re offline. What you see may be out of date.</span>
        </div>
      )}
    </div>
  )
}
