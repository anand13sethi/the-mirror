import { ImagePlus } from 'lucide-react'
import type { RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { describedBy } from '../aria'
import { PHOTO_ACCEPT } from '../photo'
import { FieldNotes, Optional } from './fields'

type PhotoFieldProps = {
  id: string
  /** Showing Off posts cannot be made without one. */
  required: boolean
  photo: File | null
  /** A temporary URL for `photo`, once it is ready. */
  previewUrl: string | null
  error: string | undefined
  inputRef: RefObject<HTMLInputElement | null>
  onChoose: (file: File | null) => void
}

const HINT = 'JPEG, PNG or WebP, up to 25 MB. It is shrunk before it is shared.'
const CROP_NOTE = 'Photos are cropped in the feed but open fullscreen at their original size.'

/**
 * The photo control. The file input is the real, focusable control (visually hidden); the tile or
 * the thumbnail row is a label for it, so a click, a tap and the keyboard all open the picker. Its
 * name comes from the heading above, which also says whether the photo is optional.
 */
export function PhotoField({
  id,
  required,
  photo,
  previewUrl,
  error,
  inputRef,
  onChoose,
}: PhotoFieldProps) {
  const labelId = `${id}-label`

  function remove() {
    // An <input type="file"> cannot be set from React; clearing the element is the reset.
    if (inputRef.current) {
      inputRef.current.value = ''
      inputRef.current.focus()
    }
    onChoose(null)
  }

  return (
    <div className="grid gap-2">
      <span id={labelId} className="text-[13px] font-medium">
        Photo
        {required ? (
          <span className="font-normal text-muted-foreground"> (required)</span>
        ) : (
          <Optional />
        )}
      </span>
      <p id={`${id}-note`} className="text-[12px]/[1.5] text-muted-foreground">
        {CROP_NOTE}
      </p>

      <input
        ref={inputRef}
        id={id}
        type="file"
        accept={PHOTO_ACCEPT}
        aria-labelledby={labelId}
        aria-invalid={error ? true : undefined}
        aria-describedby={[`${id}-note`, describedBy(id, true, error)].filter(Boolean).join(' ')}
        className="peer sr-only"
        onChange={(event) => onChoose(event.currentTarget.files?.[0] ?? null)}
      />

      {photo ? (
        <div className="flex items-center gap-4 rounded-lg bg-soft p-3 peer-aria-invalid:bg-destructive-soft">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Your chosen photo"
              className="h-28 w-[84px] shrink-0 rounded-md bg-surface object-cover"
            />
          )}
          <div className="grid min-w-0 gap-2">
            <p className="text-[13px] text-muted-foreground">
              Photo selected, {formatSize(photo.size)}.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="bg-surface hover:bg-surface/70"
                onClick={remove}
              >
                Remove photo
              </Button>
              <Button asChild variant="ghost" size="sm">
                <label htmlFor={id} className="cursor-pointer">
                  Change photo
                </label>
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={id}
          className="hover:bg-divider flex min-h-14 cursor-pointer items-center gap-3 rounded-lg bg-soft px-4 py-3 outline-offset-2 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-ring peer-focus-visible:outline-solid peer-aria-invalid:bg-destructive-soft"
        >
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-surface text-accent-foreground"
          >
            <ImagePlus className="size-4" />
          </span>
          <span className="text-[14px] font-semibold">Add a photo</span>
        </label>
      )}

      <FieldNotes id={id} hint={HINT} error={error} />
    </div>
  )
}

function formatSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
