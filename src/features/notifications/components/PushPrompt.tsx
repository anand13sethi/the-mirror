import { useEffect, useId, useReducer, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { VAPID_PUBLIC_KEY } from '@/config/push'
import { toAppError } from '@/lib/errors'
import { PROMPT_COPY } from '../copy'
import { useNotificationsEnabled } from '../hooks/use-notifications'
import { useEnablePhoneNotifications, usePhoneNotifications } from '../hooks/use-push'
import {
  dismissPushPrompt,
  PUSH_PROMPT_OFFER_EVENT,
  readPushPromptState,
  reofferPushPrompt,
} from '../push/push-prompt-store'
import { pushSupportFor, readPushEnvironment, type PushSupport } from '../push/push-support'

type PushPromptProps = {
  /** `undefined` uses the build's VAPID public key; `null` means this build has none. */
  vapidPublicKey?: string | null
  /** Defaults to what this browser can do. Tests pass one. */
  support?: PushSupport
}

/**
 * The one-time card on Home that asks a member to turn on phone notifications, because a reminder
 * that never reaches the phone does not hold anyone accountable. It shows until the person is
 * subscribed or says "Not now" (remembered per person on this device), and comes back once after
 * their first check-in (`offerPushPrompt`). What it says depends on the phone: the Home Screen steps
 * for an iPhone that has not installed the app, a button where push works, and fix-it steps where the
 * permission was refused. Members only; nothing is read for anyone else.
 */
export function PushPrompt({ vapidPublicKey, support }: PushPromptProps) {
  const headingId = useId()
  const { userId, enabled } = useNotificationsEnabled()
  const [detected] = useState<PushSupport>(() => pushSupportFor(readPushEnvironment()))
  const current = support ?? detected
  const key = vapidPublicKey === undefined ? VAPID_PUBLIC_KEY : vapidPublicKey
  // The saved choice is read from the device every time, and this makes the card read it again.
  const [, refresh] = useReducer((count: number) => count + 1, 0)
  const dismissed = userId === null || readPushPromptState(userId).dismissed

  const active = enabled && Boolean(key) && !dismissed
  const endpoint = usePhoneNotifications({ active: active && current === 'supported' })
  const enable = useEnablePhoneNotifications()

  useEffect(() => {
    if (userId === null) return
    const onOffer = () => {
      if (reofferPushPrompt(userId)) refresh()
    }
    window.addEventListener(PUSH_PROMPT_OFFER_EVENT, onOffer)
    return () => window.removeEventListener(PUSH_PROMPT_OFFER_EVENT, onOffer)
  }, [userId])

  if (!active || !key || current === 'unsupported') return null
  if (current === 'supported' && (endpoint.isPending || endpoint.data)) return null

  const blocked =
    current === 'supported' &&
    typeof Notification !== 'undefined' &&
    Notification.permission === 'denied'

  function notNow() {
    if (userId !== null) dismissPushPrompt(userId)
    refresh()
  }

  return (
    <Card variant="soft" className="mb-8 grid gap-4" role="region" aria-labelledby={headingId}>
      <div className="grid gap-1">
        <h2 id={headingId} className="mb-0">
          {current === 'needs-home-screen'
            ? PROMPT_COPY.installTitle
            : blocked
              ? PROMPT_COPY.blockedTitle
              : PROMPT_COPY.enableTitle}
        </h2>
        <p className="subtitle text-[15px]">
          {current === 'needs-home-screen'
            ? PROMPT_COPY.installBody
            : blocked
              ? PROMPT_COPY.blockedBody
              : PROMPT_COPY.enableBody}
        </p>
      </div>

      {current === 'needs-home-screen' && <Steps steps={PROMPT_COPY.installSteps} />}
      {blocked && <Steps steps={PROMPT_COPY.blockedSteps} />}

      {enable.isError && (
        <p role="alert" className="text-[13px] font-semibold text-destructive">
          {toAppError(enable.error).message}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {current === 'supported' && !blocked && (
          <Button disabled={enable.isPending} onClick={() => enable.mutate(key)}>
            {PROMPT_COPY.enableButton}
          </Button>
        )}
        {blocked && <Button onClick={refresh}>{PROMPT_COPY.checkAgain}</Button>}
        <Button variant="ghost" onClick={notNow}>
          {PROMPT_COPY.notNow}
        </Button>
      </div>
    </Card>
  )
}

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <ol className="grid list-decimal gap-1.5 pl-5 text-[15px] marker:font-semibold marker:text-muted-foreground">
      {steps.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  )
}
