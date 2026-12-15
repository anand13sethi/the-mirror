import { zodResolver } from '@hookform/resolvers/zod'
import { Users } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FormAlert } from '@/components/common/FormAlert'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Card } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/features/auth'
import {
  SHOWING_OFF_CATEGORY_LABELS,
  UPDATE_CATEGORY_LABELS,
  isShowingOffCategory,
  isUpdateCategory,
} from '@/features/feed'
import { AppError, toAppError } from '@/lib/errors'
import {
  composerSchema,
  POST_BODY_MAX_LENGTH,
  type ComposerOutput,
  type ComposerValues,
} from '../form-schema'
import { describedBy } from '../aria'
import { useCreatePost } from '../hooks/use-composer'
import { useObjectUrl } from '../hooks/use-object-url'
import { photoProblem } from '../photo'
import type { ComposerKind, NewPost } from '../types'
import { Field, SelectInput } from './fields'
import { PhotoField } from './PhotoField'
import { PreviewPanel } from './PreviewPanel'

const COPY = {
  update: {
    heading: 'Share an update',
    submit: 'Share update',
    pending: 'Sharing…',
    done: 'Your update is now in the circle.',
  },
  showing_off: {
    heading: 'Share a Showing Off photo',
    submit: 'Share to the circle',
    pending: 'Sharing…',
    done: 'Peer review is open.',
  },
} as const

function emptyValues(kind: ComposerKind): ComposerValues {
  return { kind, updateCategory: '', showingOffCategory: '', body: '', photo: null }
}

/**
 * The form for an Update or a Showing Off post, with a live preview of the result beside it (below
 * it on a phone). Update takes text, a photo, or both; Showing Off needs a photo. The database
 * decides who may post; the form only checks what it can see before it asks. Who is allowed on the
 * page at all is decided by the page, not here.
 */
export function Composer({ kind }: { kind: ComposerKind }) {
  const { user } = useAuth()
  const createPost = useCreatePost()
  const inFlight = useRef(false)
  const photoInput = useRef<HTMLInputElement | null>(null)
  // The kind that was last posted, so the "posted" note shows only on the mode it belongs to.
  const [postedKind, setPostedKind] = useState<ComposerKind | null>(null)
  const ids = useId()

  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    clearErrors,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ComposerValues, unknown, ComposerOutput>({
    resolver: zodResolver(composerSchema),
    mode: 'onTouched',
    defaultValues: emptyValues(kind),
  })

  // The page owns the mode (it is in the URL). Switching keeps what was typed, drops stale errors.
  useEffect(() => {
    setValue('kind', kind)
    clearErrors()
  }, [kind, setValue, clearErrors])

  const values = useWatch({ control })
  const photo = values.photo ?? null
  // A photo that failed the checks is never previewed, only reported.
  const previewFile = photo && photoProblem(photo) === null ? photo : null
  const photoUrl = useObjectUrl(previewFile)

  const copy = COPY[kind]
  const isShowingOff = kind === 'showing_off'
  const bodyId = `${ids}-body`
  const categoryId = `${ids}-category`
  const photoId = `${ids}-photo`
  const categoryError = isShowingOff
    ? errors.showingOffCategory?.message
    : errors.updateCategory?.message

  function choosePhoto(file: File | null) {
    setValue('photo', file, { shouldValidate: true, shouldDirty: true })
  }

  async function onSubmit(checked: ComposerOutput) {
    if (inFlight.current) return
    inFlight.current = true
    setPostedKind(null)
    try {
      if (!user) throw new AppError('auth')
      await createPost.mutateAsync(toNewPost(checked, user.id))
      reset(emptyValues(checked.kind))
      if (photoInput.current) photoInput.current.value = ''
      setPostedKind(checked.kind)
      toast(COPY[checked.kind].done)
    } catch (error) {
      setError('root', { message: toAppError(error).message })
    } finally {
      inFlight.current = false
    }
  }

  const categoryField = (
    <Field id={categoryId} label="Category" error={categoryError}>
      {isShowingOff ? (
        <SelectInput
          key="showing_off"
          id={categoryId}
          invalid={Boolean(errors.showingOffCategory)}
          aria-describedby={describedBy(categoryId, false, categoryError)}
          {...register('showingOffCategory')}
        >
          <option value="">Choose a category</option>
          {Object.entries(SHOWING_OFF_CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectInput>
      ) : (
        <SelectInput
          key="update"
          id={categoryId}
          invalid={Boolean(errors.updateCategory)}
          aria-describedby={describedBy(categoryId, false, categoryError)}
          {...register('updateCategory')}
        >
          <option value="">Choose a category</option>
          {Object.entries(UPDATE_CATEGORY_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectInput>
      )}
    </Field>
  )

  const photoField = (
    <PhotoField
      id={photoId}
      required={isShowingOff}
      photo={photo}
      previewUrl={photoUrl}
      error={errors.photo?.message}
      inputRef={photoInput}
      onChoose={choosePhoto}
    />
  )

  const bodyField = (
    <Field
      id={bodyId}
      label={isShowingOff ? 'Caption (optional)' : 'What happened?'}
      hint={`Up to ${POST_BODY_MAX_LENGTH} characters.`}
      error={errors.body?.message}
    >
      <Textarea
        id={bodyId}
        rows={5}
        placeholder={
          isShowingOff
            ? 'A line or two, if you like.'
            : 'Share the win, the struggle or the suspiciously creative excuse…'
        }
        aria-invalid={errors.body ? true : undefined}
        aria-describedby={describedBy(bodyId, true, errors.body?.message)}
        {...register('body')}
      />
    </Field>
  )

  return (
    <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)] md:gap-10">
      <Card>
        <form
          noValidate
          aria-labelledby={`${ids}-heading`}
          onSubmit={(event) => void handleSubmit(onSubmit)(event)}
          className="grid gap-6"
        >
          <h2 id={`${ids}-heading`} className="sr-only">
            {copy.heading}
          </h2>

          {isShowingOff && (
            <p className="rounded-lg bg-soft px-4 py-3 text-[14px]/[1.5] text-foreground">
              Peers can rate this, by name, if they want to. Nobody has to.
            </p>
          )}

          {isShowingOff ? (
            <>
              {photoField}
              {categoryField}
              {bodyField}
            </>
          ) : (
            <>
              {bodyField}
              {categoryField}
              {photoField}
            </>
          )}

          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Users aria-hidden="true" className="size-4 shrink-0" />
            <span>
              <span className="font-medium text-foreground">Audience</span>
              <span aria-hidden="true"> · </span> Visible to the circle
            </span>
          </p>

          {errors.root?.message && <FormAlert message={errors.root.message} />}

          <div className="grid gap-3">
            <SubmitButton
              pending={isSubmitting}
              pendingLabel={copy.pending}
              className="w-full sm:w-auto sm:justify-self-start"
            >
              {copy.submit}
            </SubmitButton>
            {/* Always in the page, so the note is announced when it appears. */}
            <div role="status" className="text-[14px] text-muted-foreground">
              {postedKind === kind && (
                <>
                  <span>{COPY[kind].done} </span>
                  <Link
                    to="/home"
                    className="inline-flex min-h-11 items-center font-semibold text-accent-foreground underline underline-offset-4"
                  >
                    See it in the feed
                  </Link>
                </>
              )}
            </div>
          </div>
        </form>
      </Card>

      <PreviewPanel
        kind={kind}
        body={values.body}
        updateCategory={values.updateCategory}
        showingOffCategory={values.showingOffCategory}
        photoUrl={photoUrl}
      />
    </div>
  )
}

/** Builds the service's input from the checked values. The guards narrow the category types. */
function toNewPost(values: ComposerOutput, authorId: string): NewPost {
  if (values.kind === 'update') {
    if (!isUpdateCategory(values.updateCategory)) throw new AppError('validation')
    return {
      kind: 'update',
      authorId,
      updateCategory: values.updateCategory,
      body: values.body,
      photo: values.photo,
    }
  }
  if (!isShowingOffCategory(values.showingOffCategory) || values.photo === null) {
    throw new AppError('validation')
  }
  return {
    kind: 'showing_off',
    authorId,
    showingOffCategory: values.showingOffCategory,
    body: values.body,
    photo: values.photo,
  }
}
