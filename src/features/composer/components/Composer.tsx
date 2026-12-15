import { zodResolver } from '@hookform/resolvers/zod'
import { PenLine } from 'lucide-react'
import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { FormAlert } from '@/components/common/FormAlert'
import { LoadingState } from '@/components/common/LoadingState'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import {
  SHOWING_OFF_CATEGORY_LABELS,
  UPDATE_CATEGORY_LABELS,
  isShowingOffCategory,
  isUpdateCategory,
} from '@/features/feed'
import { AppError, toAppError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import {
  composerSchema,
  POST_BODY_MAX_LENGTH,
  type ComposerOutput,
  type ComposerValues,
} from '../form-schema'
import { useCreatePost } from '../hooks/use-composer'
import { PHOTO_ACCEPT } from '../photo'
import type { ComposerKind, NewPost } from '../types'

const KINDS: { value: ComposerKind; label: string; hint: string }[] = [
  {
    value: 'update',
    label: 'Update',
    hint: 'Tell the group what happened. Text, a photo, or both.',
  },
  {
    value: 'showing_off',
    label: 'Showing Off',
    hint: 'A photo for the group to see, with an optional caption.',
  },
]

const EMPTY_VALUES: ComposerValues = {
  kind: 'update',
  updateCategory: '',
  showingOffCategory: '',
  body: '',
  photo: null,
}

/**
 * The composer, opened by the Update item. Members post an Update (text, a photo, or both) or a
 * Showing Off post (a photo, with an optional caption). The database decides who may post; the
 * form only checks what it can see before it asks.
 */
export function Composer() {
  const { user, isConfigured } = useAuth()
  const access = useAccess()
  const role = access.data
  const createPost = useCreatePost()
  const [posted, setPosted] = useState(false)
  // Changing the key empties the file input after a successful post.
  const [photoInputKey, setPhotoInputKey] = useState(0)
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
    defaultValues: EMPTY_VALUES,
  })
  const kind = useWatch({ control, name: 'kind' })
  const photo = useWatch({ control, name: 'photo' })

  // Without a backend there is nothing to post to: say so and offer no form.
  if (!isConfigured) {
    return (
      <Card>
        <EmptyState
          as="h2"
          icon={PenLine}
          title="Posting isn't available"
          description="This copy of The Mirror has no backend to post to."
        />
      </Card>
    )
  }
  if (!role) {
    if (access.isError) {
      return (
        <Card>
          <ErrorState
            as="h2"
            title="Update"
            message={toAppError(access.error).message}
            onRetry={() => void access.refetch()}
          />
        </Card>
      )
    }
    return (
      <Card>
        <LoadingState label="Checking your access…" />
      </Card>
    )
  }
  if (!canEnter(role) || !role.isMember) {
    return (
      <Card>
        <EmptyState
          as="h2"
          icon={PenLine}
          title="Only members can post"
          description="Updates and Showing Off posts are for members of the group."
        />
      </Card>
    )
  }

  function selectKind(next: ComposerKind) {
    setValue('kind', next)
    clearErrors()
    setPosted(false)
  }

  async function onSubmit(values: ComposerOutput) {
    setPosted(false)
    try {
      if (!user) throw new AppError('auth')
      await createPost.mutateAsync(toNewPost(values, user.id))
      reset({ ...EMPTY_VALUES, kind: values.kind })
      setPhotoInputKey((key) => key + 1)
      setPosted(true)
    } catch (error) {
      setError('root', { message: toAppError(error).message })
    }
  }

  const current = KINDS.find((item) => item.value === kind) ?? KINDS[0]!
  const bodyId = `${ids}-body`
  const categoryId = `${ids}-category`
  const photoId = `${ids}-photo`
  const isShowingOff = kind === 'showing_off'

  return (
    <Card className="max-w-[720px]">
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="grid gap-5"
      >
        <div role="group" aria-label="Post type" className="grid grid-cols-2 gap-2">
          {KINDS.map((item) => (
            <Button
              key={item.value}
              type="button"
              variant="secondary"
              className={cn(
                kind === item.value &&
                  'border-primary bg-accent text-accent-foreground shadow-none hover:bg-accent',
              )}
              aria-pressed={kind === item.value}
              onClick={() => selectKind(item.value)}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <p className="subtitle -mt-2">{current.hint}</p>

        {isShowingOff ? (
          <Field id={categoryId} label="Category" error={errors.showingOffCategory?.message}>
            <Select
              id={categoryId}
              invalid={Boolean(errors.showingOffCategory)}
              {...register('showingOffCategory')}
            >
              <option value="">Choose a category</option>
              {Object.entries(SHOWING_OFF_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        ) : (
          <Field id={categoryId} label="Category" error={errors.updateCategory?.message}>
            <Select
              id={categoryId}
              invalid={Boolean(errors.updateCategory)}
              {...register('updateCategory')}
            >
              <option value="">Choose a category</option>
              {Object.entries(UPDATE_CATEGORY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field
          id={bodyId}
          label={isShowingOff ? 'Caption (optional)' : 'What happened'}
          hint={`Up to ${POST_BODY_MAX_LENGTH} characters.`}
          error={errors.body?.message}
        >
          <Textarea
            id={bodyId}
            rows={4}
            aria-invalid={errors.body ? true : undefined}
            aria-describedby={describedBy(bodyId, true, errors.body?.message)}
            {...register('body')}
          />
        </Field>

        <Field
          id={photoId}
          label={isShowingOff ? 'Photo' : 'Photo (optional)'}
          hint="JPEG, PNG or WebP, 5 MB or less."
          error={errors.photo?.message}
        >
          <Input
            key={photoInputKey}
            id={photoId}
            type="file"
            accept={PHOTO_ACCEPT}
            aria-invalid={errors.photo ? true : undefined}
            aria-describedby={describedBy(photoId, true, errors.photo?.message)}
            onChange={(event) =>
              setValue('photo', event.currentTarget.files?.[0] ?? null, {
                shouldValidate: true,
                shouldDirty: true,
              })
            }
          />
          {photo && (
            <p className="subtitle text-[12px]">Photo selected, {formatSize(photo.size)}.</p>
          )}
        </Field>

        {posted && (
          <p role="status" className="subtitle">
            Posted. It will show in the feed on Home.
          </p>
        )}
        {errors.root?.message && <FormAlert message={errors.root.message} />}

        <SubmitButton pending={isSubmitting} pendingLabel="Posting…" className="justify-self-start">
          {isShowingOff ? 'Post Showing Off' : 'Post update'}
        </SubmitButton>
      </form>
    </Card>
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

function describedBy(id: string, hasHint: boolean, error: string | undefined) {
  const parts = [hasHint ? `${id}-hint` : null, error ? `${id}-error` : null].filter(Boolean)
  return parts.length > 0 ? parts.join(' ') : undefined
}

function formatSize(bytes: number) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

type FieldProps = {
  id: string
  label: string
  hint?: string
  error?: string
  children: ReactNode
}

/** A label, its control, then the hint and the error, wired the way `FormField` wires them. */
function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-[11px] text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-[12px] font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

type SelectProps = ComponentProps<'select'> & { invalid: boolean }

function Select({ invalid, className, ...props }: SelectProps) {
  return (
    <select
      aria-invalid={invalid ? true : undefined}
      className={`w-full rounded-md border border-input bg-card p-[11px] text-[16px] text-foreground outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid aria-invalid:border-destructive sm:text-[15px] ${className ?? ''}`}
      {...props}
    />
  )
}
