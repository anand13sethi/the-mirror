import { Bell } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useId, useState } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Button } from '@/components/ui/button'
import { toAppError } from '@/lib/errors'
import { BELL_COPY, notificationCopy } from '../copy'
import {
  useMarkAllRead,
  useNotificationList,
  useNotificationsEnabled,
  useUnreadCount,
} from '../hooks/use-notifications'
import type { Notification } from '../types'

/** "15 Dec, 6:40 PM". Invalid input shows a neutral word, not a bad date. */
function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/**
 * The bell in the topbar. It shows the unread count, and opens a panel with the newest notifications
 * and a "mark all as read" button. Only members see it (the Ghost and visitors get nothing). Escape
 * closes the panel and returns focus to the bell.
 */
export function NotificationBell() {
  const { enabled } = useNotificationsEnabled()
  const [open, setOpen] = useState(false)
  const unread = useUnreadCount()
  const list = useNotificationList(open)
  const markAll = useMarkAllRead()
  const titleId = useId()

  if (!enabled) return null

  const count = unread.data ?? 0
  const label = count > 0 ? `${BELL_COPY.label}, ${count} unread` : BELL_COPY.label

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={label}
          className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid [&_svg]:size-5"
        >
          <Bell aria-hidden="true" />
          {count > 0 && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-0.5 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] leading-4 font-bold text-primary-foreground"
            >
              {count > 99 ? '99+' : count}
            </span>
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-labelledby={titleId}
          className="z-(--z-toast) flex max-h-[min(70dvh,480px)] w-[min(340px,calc(100vw-24px))] flex-col rounded-xl border border-border bg-card p-[15px] text-card-foreground shadow-modal outline-none"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 id={titleId} className="text-[15px] font-bold">
              {BELL_COPY.title}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              disabled={count === 0 || markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              {BELL_COPY.markAllRead}
            </Button>
          </div>
          {markAll.isError && (
            <p role="alert" className="mb-2 text-[12px] text-destructive">
              {toAppError(markAll.error).message}
            </p>
          )}
          <NotificationList
            notifications={list.data}
            isPending={list.isPending}
            isError={list.isError}
            error={list.error}
            onRetry={() => void list.refetch()}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

type NotificationListProps = {
  notifications: Notification[] | undefined
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
}

function NotificationList({
  notifications,
  isPending,
  isError,
  error,
  onRetry,
}: NotificationListProps) {
  // Decide on the data first: a failed refresh keeps the list that was already on screen.
  if (notifications === undefined) {
    if (isError) {
      return (
        <ErrorState
          as="h3"
          title={BELL_COPY.loadFailed}
          message={toAppError(error).message}
          onRetry={onRetry}
          retryLabel={BELL_COPY.retry}
          className="px-0 py-6"
        />
      )
    }
    if (isPending) return <LoadingState label={BELL_COPY.loading} lines={3} />
  }
  if (!notifications || notifications.length === 0) {
    return <p className="subtitle py-4 text-center text-[13px]">{BELL_COPY.empty}</p>
  }
  return (
    <ul className="-mx-1 grid gap-1 overflow-y-auto">
      {notifications.map((notification) => (
        <li
          key={notification.id}
          className="flex items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-muted"
        >
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] leading-snug">
              {notificationCopy(notification.kind, notification.actorName, notification.id)}
            </span>
            <time dateTime={notification.createdAt} className="subtitle block text-[11px]">
              {formatTime(notification.createdAt)}
            </time>
          </span>
          {notification.readAt === null && (
            <span className="mt-1.5 flex shrink-0 items-center">
              <span aria-hidden="true" className="size-2 rounded-full bg-primary" />
              <span className="sr-only">{BELL_COPY.unread}</span>
            </span>
          )}
        </li>
      ))}
    </ul>
  )
}
