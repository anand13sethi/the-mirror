import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { SECTION_COPY } from '../copy'
import { useNotificationsEnabled } from '../hooks/use-notifications'
import { NotificationSettingsSheet } from './NotificationSettingsSheet'

/**
 * The Notifications section on Profile: one line about what it does and a button that opens the same
 * settings sheet as the bell (the two switches and phone notifications). Members only: it renders
 * nothing for the Ghost or anyone outside the group.
 */
export function NotificationsSection() {
  const headingId = useId()
  const { enabled } = useNotificationsEnabled()
  const [open, setOpen] = useState(false)
  if (!enabled) return null
  return (
    <section aria-labelledby={headingId} className="grid content-start justify-items-start gap-3">
      <div>
        <h2 id={headingId} className="mb-1">
          {SECTION_COPY.title}
        </h2>
        <p className="subtitle text-[15px]">{SECTION_COPY.body}</p>
      </div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {SECTION_COPY.button}
      </Button>
      <NotificationSettingsSheet open={open} onOpenChange={setOpen} />
    </section>
  )
}
