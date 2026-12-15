import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { VAPID_PUBLIC_KEY } from '@/config/push'
import { toAppError } from '@/lib/errors'
import { useNotificationsEnabled } from '../hooks/use-notifications'
import {
  useDisablePhoneNotifications,
  useEnablePhoneNotifications,
  usePhoneNotifications,
} from '../hooks/use-push'
import { pushSupportFor, readPushEnvironment, type PushSupport } from '../push/push-support'

type PhoneNotificationsProps = {
  /** `undefined` uses the build's VAPID public key; `null` means this build has none. */
  vapidPublicKey?: string | null
  /** Defaults to what this browser can do. Tests pass one. */
  support?: PushSupport
}

/**
 * Turns phone notifications on or off for this browser. Each browser is separate: turning them on
 * on a phone does not turn them on for a laptop. The copy says what an iPhone needs first, because
 * web push there works only for an app added to the Home Screen.
 */
export function PhoneNotifications({ vapidPublicKey, support }: PhoneNotificationsProps) {
  const headingId = useId()
  const { enabled } = useNotificationsEnabled()
  const [detected] = useState<PushSupport>(() => pushSupportFor(readPushEnvironment()))
  const current = support ?? detected
  // Members only, and only when the build has a key. Nothing is read or shown otherwise.
  const key = vapidPublicKey === undefined ? VAPID_PUBLIC_KEY : vapidPublicKey
  // The browser is asked about its subscription only when this section is shown and the browser can do it.
  const endpoint = usePhoneNotifications({
    active: enabled && Boolean(key) && current === 'supported',
  })
  const enable = useEnablePhoneNotifications()
  const disable = useDisablePhoneNotifications()
  if (!enabled || !key) return null

  const busy = enable.isPending || disable.isPending
  const failure = enable.error ?? disable.error
  const blocked =
    current === 'supported' &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'denied'

  return (
    <section aria-labelledby={headingId} className="grid gap-3 pt-2">
      <div className="grid gap-0.5">
        <h3 id={headingId} className="mb-0 font-display text-[19px]/[1.2] font-medium">
          Phone notifications
        </h3>
        <p className="subtitle text-[13px]">
          Get a notification on this device when something happens, even when The Mirror is closed.
        </p>
      </div>

      {current === 'unsupported' && (
        <p className="text-[14px]">This browser can’t receive phone notifications.</p>
      )}

      {current === 'needs-home-screen' && (
        <p className="text-[14px]">
          On iPhone and iPad, first add The Mirror to your Home Screen (Share, then Add to Home
          Screen). Open it from there and turn this on.
        </p>
      )}

      {current === 'supported' &&
        (endpoint.isError ? (
          <p role="alert" className="text-[13px] font-semibold text-destructive">
            {toAppError(endpoint.error).message}
          </p>
        ) : endpoint.isPending ? (
          <p className="text-[14px] text-muted-foreground">Checking this browser…</p>
        ) : endpoint.data ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[14px] font-semibold">On for this browser.</p>
            <Button variant="secondary" disabled={busy} onClick={() => disable.mutate()}>
              Turn off
            </Button>
          </div>
        ) : (
          <div className="grid gap-2">
            <div>
              <Button disabled={busy || blocked} onClick={() => enable.mutate(key)}>
                Turn on phone notifications
              </Button>
            </div>
            {blocked && (
              <p className="text-[13px] text-muted-foreground">
                Notifications are blocked for The Mirror. Allow them in your browser or phone
                settings, then try again.
              </p>
            )}
          </div>
        ))}

      {failure && (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {toAppError(failure).message}
        </p>
      )}
    </section>
  )
}
