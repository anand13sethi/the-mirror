import { Camera, Lock } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { toast } from 'sonner'
import { ErrorState } from '@/components/common/ErrorState'
import { FormAlert } from '@/components/common/FormAlert'
import { LoadingState } from '@/components/common/LoadingState'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { istDay, istWeekStart } from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import {
  useAddProgressPhoto,
  useDeleteProgressPhoto,
  useProgressPhotos,
} from '../hooks/use-progress'
import { formatShortDay } from '../summary'
import type { ProgressPhoto } from '../types'

/** The types the photo bucket accepts. The service checks again before it uploads. */
const ACCEPT = 'image/jpeg,image/png,image/webp'

function Picture({ photo, className }: { photo: ProgressPhoto | undefined; className?: string }) {
  if (!photo) return null
  if (photo.url === null) {
    return (
      <div
        className={`grid aspect-[3/4] place-items-center rounded-lg bg-soft p-3 text-center text-[13px] text-muted-foreground ${className ?? ''}`}
      >
        This photo can’t be shown right now.
      </div>
    )
  }
  return (
    <img
      src={photo.url}
      alt={`Progress photo, week of ${formatShortDay(photo.weekStart)}`}
      loading="lazy"
      decoding="async"
      className={`aspect-[3/4] w-full rounded-lg bg-soft object-cover ${className ?? ''}`}
    />
  )
}

function WeekSelect({
  label,
  photos,
  value,
  onChange,
}: {
  label: string
  photos: ProgressPhoto[]
  value: string
  onChange: (id: string) => void
}) {
  const id = useId()
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-[13px] text-muted-foreground">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 w-full rounded-md border border-input bg-surface px-3 text-[16px] sm:text-[15px]"
      >
        {photos.map((photo) => (
          <option key={photo.id} value={photo.id}>
            Week of {formatShortDay(photo.weekStart)}
          </option>
        ))}
      </select>
    </div>
  )
}

/** Then and now: two of your own photos side by side. Oldest and newest to begin with. */
function Compare({ photos }: { photos: ProgressPhoto[] }) {
  const newest = photos[0]
  const oldest = photos[photos.length - 1]
  const [thenId, setThenId] = useState(oldest?.id ?? '')
  const [nowId, setNowId] = useState(newest?.id ?? '')
  const then = photos.find((photo) => photo.id === thenId) ?? oldest
  const now = photos.find((photo) => photo.id === nowId) ?? newest

  return (
    <div className="grid gap-3 border-t border-border pt-5">
      <h3 className="mb-0 text-[17px]">Then and now</h3>
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        <div className="grid content-start gap-2">
          <WeekSelect label="Then" photos={photos} value={then?.id ?? ''} onChange={setThenId} />
          <Picture photo={then} />
        </div>
        <div className="grid content-start gap-2">
          <WeekSelect label="Now" photos={photos} value={now?.id ?? ''} onChange={setNowId} />
          <Picture photo={now} />
        </div>
      </div>
    </div>
  )
}

function Tile({ photo }: { photo: ProgressPhoto }) {
  const remove = useDeleteProgressPhoto()
  const [confirming, setConfirming] = useState(false)
  return (
    <li className="grid content-start gap-2">
      <Picture photo={photo} />
      <p className="text-[13px] text-muted-foreground">Week of {formatShortDay(photo.weekStart)}</p>
      {confirming ? (
        <div className="flex flex-wrap gap-1">
          <Button
            size="sm"
            variant="destructive"
            disabled={remove.isPending}
            onClick={() =>
              remove.mutate(photo.id, {
                onSuccess: () => toast('Photo removed.'),
                onError: (error) => toast.error(toAppError(error).message),
              })
            }
          >
            Remove it
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
            Keep
          </Button>
        </div>
      ) : (
        <div>
          <Button
            size="sm"
            variant="ghost"
            aria-label={`Remove the photo from the week of ${formatShortDay(photo.weekStart)}`}
            onClick={() => setConfirming(true)}
          >
            Remove
          </Button>
        </div>
      )}
    </li>
  )
}

/**
 * "Progress photos": one photo a week, kept private. Only the owner can read them (the storage
 * rules and the table both say so), they are never in the feed, and removing one clears the file.
 * Nothing is uploaded until a photo is chosen; it is shrunk on the device first.
 */
export function ProgressPhotos() {
  const photos = useProgressPhotos(true)
  const add = useAddProgressPhoto()
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const thisWeek = istWeekStart(istDay())

  async function onChoose(file: File | undefined) {
    if (!file) return
    setProblem(null)
    try {
      await add.mutateAsync(file)
      toast('Photo added for this week.')
    } catch (error) {
      setProblem(toAppError(error).message)
    } finally {
      if (input.current) input.current.value = ''
    }
  }

  let body
  if (photos.isPending) {
    body = <LoadingState label="Loading your photos…" />
  } else if (photos.isError) {
    body = (
      <ErrorState
        as="h3"
        title="Progress photos"
        message={toAppError(photos.error).message}
        onRetry={() => void photos.refetch()}
      />
    )
  } else {
    const list = photos.data
    const haveThisWeek = list.some((photo) => photo.weekStart === thisWeek)
    body = (
      <>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            id="progress-photo-input"
            aria-label="Choose a progress photo"
            tabIndex={-1}
            onChange={(event) => void onChoose(event.target.files?.[0])}
          />
          {haveThisWeek ? (
            <p className="subtitle">You added this week’s photo. Remove it to add another.</p>
          ) : (
            <Button
              variant="secondary"
              disabled={add.isPending}
              onClick={() => input.current?.click()}
            >
              <Camera aria-hidden="true" />
              {add.isPending ? 'Adding…' : 'Add this week’s photo'}
            </Button>
          )}
        </div>
        {problem && <FormAlert message={problem} />}
        {list.length === 0 ? (
          <p className="subtitle">
            No photos yet. Add one a week and compare then and now. They stay on your account only.
          </p>
        ) : (
          <>
            <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-3 sm:gap-5 md:grid-cols-4">
              {list.map((photo) => (
                <Tile key={photo.id} photo={photo} />
              ))}
            </ul>
            {list.length >= 2 && <Compare photos={list} />}
          </>
        )}
      </>
    )
  }

  return (
    <section aria-labelledby="progress-photos-heading" className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="progress-photos-heading" className="mb-0">
          Progress photos
        </h2>
        <Badge variant="neutral" className="gap-1.5">
          <Lock className="size-3" aria-hidden="true" />
          Only you can see these
        </Badge>
      </div>
      <div className="grid gap-4 surface p-5 sm:p-6">
        {body}
        <p className="subtitle text-[13px]">
          Never in the feed, the leaderboard or a report. Removing a photo deletes the file.
        </p>
      </div>
    </section>
  )
}
