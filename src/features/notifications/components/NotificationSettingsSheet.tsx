import { Sheet, SheetContent } from '@/components/ui/sheet'
import type * as React from 'react'
import { NotificationPreferencesForm } from './NotificationPreferencesForm'

type NotificationSettingsSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where focus goes when the sheet closes. Without it Radix has no trigger to return to. */
  onCloseAutoFocus?: React.ComponentProps<typeof SheetContent>['onCloseAutoFocus']
}

/**
 * Notification preferences and phone push, in a sheet opened from the bell. Members only: the form
 * renders nothing for anyone else, and the bell that opens this is not shown to them.
 */
export function NotificationSettingsSheet({
  open,
  onOpenChange,
  onCloseAutoFocus,
}: NotificationSettingsSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="Notification settings"
        description="Choose what reaches you."
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <NotificationPreferencesForm />
      </SheetContent>
    </Sheet>
  )
}
