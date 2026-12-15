import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { BodyCheckinForm, type BodyCheckin } from '@/features/checkins'
import { useAuth } from '@/features/auth'
import { joinBaseline } from '../summary'

// "Hide on this device" is remembered on this device, per person. "Skip for now" is only for this visit.
const dismissKey = (userId: string) => `themirror.baseline-dismissed.${userId}`

function isDismissed(userId: string | null): boolean {
  if (userId === null) return false
  try {
    return window.localStorage.getItem(dismissKey(userId)) === '1'
  } catch {
    return false // storage can be blocked; the prompt then simply shows again
  }
}

function rememberDismissal(userId: string) {
  try {
    window.localStorage.setItem(dismissKey(userId), '1')
  } catch {
    // Nothing else to do: the prompt shows again on the next visit.
  }
}

/**
 * The join baseline prompt. It shows until the baseline is saved or hidden on this device. Skipping is allowed
 * and the prompt comes back on the next visit. Every field is optional.
 */
export function BaselinePrompt({ rows }: { rows: BodyCheckin[] }) {
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [skipped, setSkipped] = useState(false)
  const [dismissed, setDismissed] = useState(() => isDismissed(userId))
  const [open, setOpen] = useState(false)

  if (userId === null || joinBaseline(rows) || dismissed || skipped) return null

  return (
    <Card>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>Add your baseline</CardTitle>
          <p className="subtitle">
            Record your weight, waist and body fat once, as a starting point. Every field is
            optional.
          </p>
        </div>
      </CardHeader>

      {open ? (
        <BodyCheckinForm isJoin onCancel={() => setOpen(false)} />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setOpen(true)}>Add baseline</Button>
          <Button variant="secondary" onClick={() => setSkipped(true)}>
            Skip for now
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              rememberDismissal(userId)
              setDismissed(true)
            }}
          >
            Hide on this device
          </Button>
        </div>
      )}
    </Card>
  )
}
