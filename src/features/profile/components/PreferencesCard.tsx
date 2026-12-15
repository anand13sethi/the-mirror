import { Switch } from 'radix-ui'
import { useId } from 'react'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'

type Preference = {
  label: string
  description: string
}

// Stored nowhere yet: the toggles are shown disabled so nothing pretends to work.
const PREFERENCES: Preference[] = [
  { label: 'Activity notifications', description: 'Group posts and milestones' },
  { label: 'Accountability nudges', description: 'Reminders for your commitments' },
]

function PreferenceRow({ label, description }: Preference) {
  const labelId = useId()
  const descriptionId = useId()
  return (
    <li className="flex items-center justify-between gap-4">
      <span className="min-w-0">
        <span id={labelId} className="block text-[14px] font-semibold">
          {label}
        </span>
        <span id={descriptionId} className="subtitle block text-[12px]">
          {description}
        </span>
      </span>
      <Switch.Root
        disabled
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        className="relative inline-flex h-6 w-11 shrink-0 cursor-not-allowed items-center rounded-full bg-muted opacity-60 transition-colors"
      >
        <Switch.Thumb className="block size-5 translate-x-0.5 rounded-full bg-card shadow transition-transform data-[state=checked]:translate-x-[22px]" />
      </Switch.Root>
    </li>
  )
}

/** Preferences, all disabled for now (see docs/features/profile-ghost.md). */
export function PreferencesCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferences</CardTitle>
      </CardHeader>
      <ul className="grid gap-4">
        {PREFERENCES.map((preference) => (
          <PreferenceRow key={preference.label} {...preference} />
        ))}
      </ul>
      <p className="subtitle mt-4 text-[12px]">Notifications are coming soon</p>
    </Card>
  )
}
