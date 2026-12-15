import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const COPY_FAILED = "Couldn't copy here. Select the link above and copy it yourself."

/**
 * The top of the circle sheet: how to invite someone. There is no emailing or link minting in the
 * backend, so an invite is the public sign-up link plus the circle's vote afterwards.
 */
export function InviteBlock() {
  const headingId = useId()
  const [note, setNote] = useState<string | null>(null)
  const link = `${window.location.origin}/register`

  async function copy() {
    try {
      // Not every browser or context (plain http, some webviews) offers the clipboard.
      if (!navigator.clipboard?.writeText) throw new Error('clipboard unavailable')
      await navigator.clipboard.writeText(link)
      setNote(null)
      toast('Link copied.')
    } catch {
      setNote(COPY_FAILED)
    }
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-4 surface-soft p-4 sm:p-5">
      <h3 id={headingId} className="mb-0 font-display text-[19px]/[1.2] font-medium">
        Invite someone
      </h3>
      <div className="grid gap-2">
        <p className="text-[14px] font-semibold">1. Send them the sign-up link</p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            readOnly
            value={link}
            aria-label="Sign-up link"
            onFocus={(event) => event.currentTarget.select()}
            className="min-w-0 sm:flex-1"
          />
          <Button type="button" onClick={() => void copy()}>
            Copy link
          </Button>
        </div>
        {note && (
          <p role="status" className="text-[13px] text-muted-foreground">
            {note}
          </p>
        )}
      </div>
      <p className="text-[14px]">
        <span className="font-semibold">2.</span> Once they have signed up they appear below,
        waiting. Propose them and the circle votes.
      </p>
    </section>
  )
}
