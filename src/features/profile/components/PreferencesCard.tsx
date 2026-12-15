import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { NotificationPreferencesForm, useNotificationsEnabled } from '@/features/notifications'

/**
 * Preferences: the two notification switches (see docs/features/notifications.md). Members only:
 * the Ghost is not a member and has no notifications, so the card is not shown to them.
 */
export function PreferencesCard() {
  const { enabled } = useNotificationsEnabled()
  if (!enabled) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferences</CardTitle>
      </CardHeader>
      <NotificationPreferencesForm />
    </Card>
  )
}
