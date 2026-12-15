import { useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet'
import type { Profile } from '../types'
import { formatMemberSince } from '../member-since'
import { DisplayNameForm } from './DisplayNameForm'

/**
 * Who you are in the circle: initials (there is no photo upload), the name in serif, since when,
 * and the one way to change the name. It carries the page's h1.
 */
export function ProfileHero({ profile }: { profile: Profile }) {
  const [editing, setEditing] = useState(false)
  const since = formatMemberSince(profile.memberSince)
  return (
    <Card className="flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-7 sm:p-8">
      <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-7">
        <Avatar name={profile.displayName} size="lg" className="sm:size-24 sm:text-[36px]" />
        <div className="min-w-0 flex-1">
          <p className="eyebrow">Your profile</p>
          <h1 className="mb-1 text-[clamp(28px,8vw,40px)] [overflow-wrap:anywhere]">
            {profile.displayName}
          </h1>
          {since && <p className="subtitle text-[15px]">Member since {since}</p>}
          <p className="subtitle text-[15px]">Part of the circle.</p>
        </div>
      </div>
      <Sheet open={editing} onOpenChange={setEditing}>
        <SheetTrigger asChild>
          <Button variant="secondary" className="w-full sm:w-auto">
            Edit profile
          </Button>
        </SheetTrigger>
        <SheetContent title="Edit profile" description="Change how you appear to the circle.">
          <DisplayNameForm initialName={profile.displayName} onSaved={() => setEditing(false)} />
        </SheetContent>
      </Sheet>
    </Card>
  )
}
