import { Bell } from 'lucide-react'
import { Popover } from 'radix-ui'
import { useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { toAppError } from '@/lib/errors'
import { bellRows, type BellRow } from '../bell-rows'
import { BELL_COPY, notificationCopy } from '../copy'
import { useAppBadge, useNotificationNavigation } from '../hooks/use-notification-shell'
import {
  useMarkAllRead,
  useMarkRead,
  useNotificationList,
  useNotificationsEnabled,
  useUnreadCount,
} from '../hooks/use-notifications'
import { notificationPath } from '../notification-path'
import type { Notification } from '../types'
import { NotificationSettingsSheet } from './NotificationSettingsSheet'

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
 * The bell in the topbar: a quiet icon with a small dot when something is unread (the count lives
 * in its accessible name). It opens a calm panel with the newest notifications, "mark all as read"
 * and a link to the notification settings sheet. Each line opens what it is about and marks itself
 * read. Only members see it (the admin and visitors get nothing). Escape closes the panel and returns
 * focus to the bell. The bell also carries two small jobs for members: the count on the app icon, and
 * going to the page a tapped phone notification names (without a reload).
 */
export function NotificationBell() {
  const { enabled } = useNotificationsEnabled()
  const [open, setOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const bellRef = useRef<HTMLButtonElement>(null)
  // Set while the panel closes to open the settings: focus then belongs to the sheet, not the bell.
  const openingSettings = useRef(false)
  const unread = useUnreadCount()
  const list = useNotificationList(open)
  const markAll = useMarkAllRead()
  const markRead = useMarkRead()
  const navigate = useNavigate()
  const titleId = useId()
  const count = unread.data ?? 0
  useAppBadge(enabled, count)
  useNotificationNavigation(enabled)

  if (!enabled) return null

  const label = count > 0 ? `${BELL_COPY.label}, ${count} unread` : BELL_COPY.label

  return (
    <>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger asChild>
          <button
            ref={bellRef}
            type="button"
            aria-label={label}
            className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors outline-none hover:bg-soft hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid [&_svg]:size-5"
          >
            <Bell aria-hidden="true" />
            {count > 0 && (
              <span
                aria-hidden="true"
                data-testid="unread-dot"
                className="absolute top-2.5 right-2.5 size-2.5 rounded-full bg-clay ring-2 ring-background"
              />
            )}
          </button>
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content
            align="end"
            sideOffset={8}
            collisionPadding={12}
            aria-labelledby={titleId}
            onCloseAutoFocus={(event) => {
              if (!openingSettings.current) return
              openingSettings.current = false
              event.preventDefault()
            }}
            className="z-(--z-toast) flex max-h-[min(72dvh,520px)] w-[min(360px,calc(100vw-24px))] flex-col rounded-2xl bg-popover p-4 text-popover-foreground shadow-modal outline-none data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in"
          >
            <div className="mb-1 flex items-center justify-between gap-3">
              <h2 id={titleId} className="mb-0 text-[22px]">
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
              <p role="alert" className="mb-2 text-[13px] text-destructive">
                {toAppError(markAll.error).message}
              </p>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <NotificationList
                notifications={list.data}
                isPending={list.isPending}
                isError={list.isError}
                error={list.error}
                onRetry={() => void list.refetch()}
                onOpen={(row) => {
                  if (row.notification.readAt === null) markRead.mutate(row.ids)
                  setOpen(false)
                  void navigate(
                    row.groupedPosts > 0
                      ? '/home'
                      : notificationPath(row.notification.kind, row.notification.subjectId),
                  )
                }}
              />
            </div>
            <div className="mt-1 border-t border-border pt-2">
              <Button
                variant="ghost"
                size="sm"
                className="-ml-4"
                onClick={() => {
                  openingSettings.current = true
                  setOpen(false)
                  setSettingsOpen(true)
                }}
              >
                Notification settings
              </Button>
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      <NotificationSettingsSheet
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          bellRef.current?.focus()
        }}
      />
    </>
  )
}

type NotificationListProps = {
  notifications: Notification[] | undefined
  isPending: boolean
  isError: boolean
  error: unknown
  onRetry: () => void
  onOpen: (row: BellRow) => void
}

function NotificationList({
  notifications,
  isPending,
  isError,
  error,
  onRetry,
  onOpen,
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
    return <p className="subtitle py-5 text-center">{BELL_COPY.empty}</p>
  }
  return (
    <ul className="divide-y divide-border">
      {bellRows(notifications).map((row) => {
        const { notification } = row
        const isUnread = notification.readAt === null
        return (
          <li key={notification.id}>
            <button
              type="button"
              onClick={() => onOpen(row)}
              className="flex min-h-11 w-full items-start gap-3 rounded-lg py-3 text-left outline-none hover:bg-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"
            >
              <span className="min-w-0 flex-1">
                <span className={cn('block text-[14px] leading-snug', isUnread && 'font-semibold')}>
                  {row.groupedPosts > 0
                    ? BELL_COPY.newPosts(row.groupedPosts)
                    : notificationCopy(notification.kind, notification.actorName, notification.id)}
                </span>
                <time
                  dateTime={notification.createdAt}
                  className="subtitle mt-0.5 block text-[12px]"
                >
                  {formatTime(notification.createdAt)}
                </time>
              </span>
              {isUnread && (
                <span className="mt-1.5 flex shrink-0 items-center">
                  <span aria-hidden="true" className="size-2 rounded-full bg-clay" />
                  <span className="sr-only">{BELL_COPY.unread}</span>
                </span>
              )}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
