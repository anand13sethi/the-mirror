import { useId, useMemo, useState } from 'react'
import { useAuth } from '@/features/auth'
import {
  isShowingOffCategory,
  isUpdateCategory,
  PostPreview,
  REACTION_EMOJIS,
  type FeedPost,
} from '@/features/feed'
import { useDisplayName } from '@/features/profile'
import type { ComposerKind } from '../types'

type PreviewPanelProps = {
  kind: ComposerKind
  /** The form's raw values; any of them may be missing while the form is being filled in. */
  body: string | undefined
  updateCategory: string | undefined
  showingOffCategory: string | undefined
  /** A temporary URL for the chosen photo, if any. */
  photoUrl: string | null
}

const PLACEHOLDERS = {
  update: 'Your update will look like this.',
  showing_off: 'Your photo and caption will look like this.',
} as const

/**
 * What the post will look like in the feed, built from the form as it is filled in. It is not a
 * post: nothing here can be tapped, and screen readers get one sentence saying so instead of a
 * second copy of what was just typed.
 */
export function PreviewPanel({
  kind,
  body: rawBody,
  updateCategory,
  showingOffCategory,
  photoUrl,
}: PreviewPanelProps) {
  const { user } = useAuth()
  const name = useDisplayName()
  const headingId = useId()
  // One timestamp for the life of the panel, so the preview does not re-render on its own.
  const [createdAt] = useState(() => new Date().toISOString())

  const post = useMemo<FeedPost>(() => {
    const body = (rawBody ?? '').trim()
    const update = updateCategory ?? ''
    const showingOff = showingOffCategory ?? ''
    return {
      id: 'preview',
      kind,
      authorId: user?.id ?? 'preview-author',
      authorName: name ?? 'You',
      createdAt,
      editedAt: null,
      updateCategory: kind === 'update' && isUpdateCategory(update) ? update : null,
      showingOffCategory:
        kind === 'showing_off' && isShowingOffCategory(showingOff) ? showingOff : null,
      body: body === '' && photoUrl === null ? PLACEHOLDERS[kind] : body,
      photoUrl,
      photoPath: null,
      reactions: REACTION_EMOJIS.map((emoji) => ({ emoji, count: 0, mine: false, names: [] })),
      commentCount: 0,
      poll: null,
      recap: null,
    }
  }, [kind, rawBody, updateCategory, showingOffCategory, photoUrl, user, name, createdAt])

  return (
    <section
      aria-labelledby={headingId}
      className="grid gap-3 md:sticky md:top-6 md:max-w-none md:self-start"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={headingId} className="mb-0 text-[19px]">
          Preview
        </h2>
        <span className="eyebrow">Not posted yet</span>
      </div>
      <p className="sr-only">
        This is how your post will look in the feed. It is only a preview and has not been shared.
      </p>
      {/* Inert as well as hidden: a card may hold buttons, and none of them should be reachable. */}
      <div inert aria-hidden="true">
        <PostPreview post={post} />
      </div>
    </section>
  )
}
