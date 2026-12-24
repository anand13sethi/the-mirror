import { Switch } from 'radix-ui'
import { useEffect, useId } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { toAppError } from '@/lib/errors'
import {
  useNotificationPreferences,
  useNotificationsEnabled,
  useSaveNotificationPreferences,
} from '../hooks/use-notifications'
import type { NotificationPreferences } from '../types'
import { PhoneNotifications } from './PhoneNotifications'

type Row = {
  field: keyof NotificationPreferences
  label: string
  description: string
}

/** How long "Preferences saved." stays on screen. */
const SAVED_MESSAGE_MS = 3000

// The two switches the owner specified. Both are stored per member and default to on. Each says what
// it covers: the list matches which kinds the database sends under which switch (wants_notification).
const ROWS: Row[] = [
  {
    field: 'activity',
    label: 'Activity notifications',
    description:
      'New posts and check-ins, reactions, comments, replies and mentions, ratings, membership votes and the weekly report.',
  },
  {
    field: 'nudges',
    label: 'Accountability nudges',
    description:
      'Check-in and weigh-in reminders, streak and comeback nudges, and pokes from friends.',
  },
]

type SwitchRowProps = Row & {
  checked: boolean
  disabled: boolean
  onChange: (checked: boolean) => void
}

function SwitchRow({ label, description, checked, disabled, onChange }: SwitchRowProps) {
  const labelId = useId()
  const descriptionId = useId()
  return (
    <li className="flex items-center justify-between gap-4 py-3.5">
      <span className="min-w-0">
        <span id={labelId} className="block text-[15px] font-semibold">
          {label}
        </span>
        <span id={descriptionId} className="subtitle block text-[13px]">
          {description}
        </span>
      </span>
      <Switch.Root
        checked={checked}
        disabled={disabled}
        onCheckedChange={onChange}
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full bg-input transition-colors outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid disabled:cursor-not-allowed disabled:opacity-60 data-[state=checked]:bg-primary"
      >
        <Switch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-card shadow transition-transform data-[state=checked]:translate-x-[22px]" />
      </Switch.Root>
    </li>
  )
}

/**
 * The two notification switches. Each change saves both values for the signed-in member at once.
 * The switches show the saved values: a failed save leaves them where they were, with a safe message.
 */
export function NotificationPreferencesForm() {
  const { enabled } = useNotificationsEnabled()
  const preferences = useNotificationPreferences()
  const save = useSaveNotificationPreferences()
  const { isSuccess, reset } = save

  // The confirmation is brief: it goes away on its own.
  useEffect(() => {
    if (!isSuccess) return
    const timer = setTimeout(reset, SAVED_MESSAGE_MS)
    return () => clearTimeout(timer)
  }, [isSuccess, reset])

  if (!enabled) return null

  if (preferences.data === undefined) {
    if (preferences.isError) {
      return (
        <ErrorState
          as="h3"
          title="Your preferences couldn't be loaded"
          message={toAppError(preferences.error).message}
          onRetry={() => void preferences.refetch()}
          className="px-0 py-6"
        />
      )
    }
    return <LoadingState label="Loading your preferences…" lines={2} />
  }

  const current = preferences.data
  return (
    <div className="grid gap-4">
      <ul className="divide-y divide-border border-y border-border">
        {ROWS.map((row) => (
          <SwitchRow
            key={row.field}
            {...row}
            checked={current[row.field]}
            disabled={save.isPending}
            onChange={(checked) => save.mutate({ ...current, [row.field]: checked })}
          />
        ))}
      </ul>
      <p className="subtitle -mt-2 text-[13px]">
        These two switches apply to phone notifications too.
      </p>
      {save.isError && (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {toAppError(save.error).message}
        </p>
      )}
      {save.isSuccess && !save.isPending && (
        <p role="status" className="text-[13px] font-semibold text-success">
          Preferences saved.
        </p>
      )}
      <PhoneNotifications />
    </div>
  )
}
