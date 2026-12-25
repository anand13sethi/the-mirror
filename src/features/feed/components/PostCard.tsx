import { Expand, ImageOff, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { splitCheckinBody } from '../checkin-body'
import { formatPostTime } from '../format'
import { postCategoryLabel } from '../labels'
import type { FeedPost, ReactionEmoji } from '../types'
import { MediaViewer } from './MediaViewer'
import { PostSheet } from './PostSheet'
import { ReactionPopover } from './ReactionPopover'

type PostCardProps = {
  post: FeedPost
  /** The signed-in person, to decide whose post this is. Null when nobody is signed in. */
  userId: string | null
  canInteract: boolean
  busy: boolean
  onReact: (emoji: ReactionEmoji, on: boolean) => void
  onDelete: () => void
  onPhotoError: () => void
  /** False while the feed is still reading the ratings of its Showing Off posts in one request. */
  ratingsReady?: boolean
  /** A static look at the card (the Update page's live preview): nothing opens, nothing is saved. */
  preview?: boolean
}

// Photo cards: the photo sits on top and takes whatever the lower surface leaves; text, reactions and
// comments sit in that surface, which overlaps it a little. A text-only card is half as tall (its
// quote is clamped to two lines; the whole text opens in the sheet). These are minimums, not fixed
// heights, so larger text sizes grow the card instead of clipping it.
const PHOTO_CARD_HEIGHT = 'min-h-[468px] sm:min-h-[480px]'
const TEXT_CARD_HEIGHT = 'min-h-[236px] sm:min-h-[240px]'

/** The quiet line every post carries. Check-ins also say where the body numbers are. */
function audienceLabel(post: FeedPost): string {
  if (post.kind === 'checkin') return 'Visible to the circle · Body metrics stay private'
  if (post.kind === 'showing_off')
    return 'Visible to the circle · Feedback is voluntary and attributed'
  return 'Visible to the circle'
}

/** The greeting-card quote on a soft colour field: how a text-only post looks. Two lines, then the sheet. */
function QuoteField({ post, onOpen }: { post: FeedPost; onOpen?: () => void }) {
  const checkin = post.kind === 'checkin'
  const { stats, verdict } = checkin ? splitCheckinBody(post.body) : { stats: '', verdict: '' }
  const content = (
    <>
      <span
        aria-hidden="true"
        className="absolute top-3 left-4 rounded-pill bg-paper/80 px-3 py-1.5 text-[12px] leading-none font-medium text-checkin-done"
      >
        {postCategoryLabel(post)}
      </span>
      {checkin ? (
        // What was logged, then the wins and losses. Not clamped: the whole line is the point, so
        // the card grows to fit it and the group can react to it without opening the post.
        <span className="flex flex-col gap-2.5 px-6">
          {stats && (
            <span className="text-[13px]/[1.4] font-medium text-checkin-done/80 tabular-nums">
              {stats}
            </span>
          )}
          <span className="font-display text-[19px]/[1.3] tracking-[-0.01em] text-checkin-done sm:text-[20px]/[1.3]">
            {verdict || 'A quiet one.'}
          </span>
        </span>
      ) : (
        <span className="line-clamp-2 px-6 font-display text-[22px]/[1.2] tracking-[-0.02em] text-checkin-done sm:text-[24px]/[1.15]">
          {post.body || 'A quiet one.'}
        </span>
      )}
    </>
  )
  const field = cn(
    // Top-aligned, and clear of the lower surface, which overlaps the bottom 24px of this field.
    // A check-in is as tall as its words (plus that clearance), so none of them sit under the surface.
    checkin
      ? 'relative flex flex-none items-start justify-start pt-10 pb-8'
      : 'relative flex min-h-[120px] flex-1 items-start justify-start pt-10',
    checkin ? 'bg-soft' : 'bg-success-soft',
  )
  if (!onOpen) return <div className={field}>{content}</div>
  return (
    <button
      type="button"
      onClick={onOpen}
      // The name holds the quote itself, so a screen reader hears the post, not just "open".
      aria-label={`Open ${post.authorName ?? 'Former member'}'s post, ${postCategoryLabel(post)}: ${post.body || 'A quiet one.'}`}
      className={cn(field, 'w-full cursor-pointer text-left')}
    >
      {content}
    </button>
  )
}

/** The photo, cropped for the card (portrait friendly). Tapping it opens the original fullscreen. */
function PhotoField({
  post,
  onOpen,
  onPhotoError,
}: {
  post: FeedPost
  onOpen?: () => void
  onPhotoError: () => void
}) {
  const authorName = post.authorName ?? 'Former member'
  const alt = post.body
    ? `Photo from ${authorName}: ${post.body.slice(0, 120)}`
    : `Photo from ${authorName}`
  const label = (
    <span className="absolute top-4 left-4 rounded-pill bg-ink/60 px-3 py-1.5 text-[12px] leading-none font-medium text-paper backdrop-blur-sm">
      {postCategoryLabel(post)}
    </span>
  )
  const image = (
    <>
      <img
        src={post.photoUrl ?? undefined}
        alt={alt}
        loading="lazy"
        onError={onPhotoError}
        // Faces and subjects tend to sit in the upper part of a portrait: crop towards the top.
        className="absolute inset-0 size-full object-cover object-[50%_28%]"
      />
      {label}
      <span
        aria-hidden="true"
        className="absolute right-4 bottom-8 inline-flex items-center gap-1.5 rounded-pill bg-ink/60 px-3 py-1.5 text-[12px] leading-none font-medium text-paper backdrop-blur-sm"
      >
        <Expand className="size-3.5" strokeWidth={2} />
        Tap to view
      </span>
    </>
  )
  const field = 'relative min-h-[220px] flex-1 overflow-hidden bg-soft'
  if (!onOpen) return <div className={field}>{image}</div>
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`View photo from ${authorName} fullscreen`}
      className={cn(field, 'w-full cursor-zoom-in')}
    >
      {image}
    </button>
  )
}

/**
 * One post in the feed. Photo cards share one height, and text-only cards are half that height (see
 * D-40): the photo, or for a text-only post a soft colour field with the text set large, fills the top,
 * and a lower surface holds who, what,
 * reactions, comments and who can see it. Anything longer (the whole text, comments, ratings,
 * delete) opens in a sheet, so the feed stays an even rhythm.
 */
export function PostCard({
  post,
  userId,
  canInteract,
  busy,
  onReact,
  onDelete,
  onPhotoError,
  ratingsReady = true,
  preview = false,
}: PostCardProps) {
  const [viewerOpen, setViewerOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const authorName = post.authorName ?? 'Former member'
  const hasPhoto = post.photoUrl !== null
  const photoMissing = post.photoPath !== null && post.photoUrl === null
  const isOwn = post.authorId === userId
  const openSheet = preview ? undefined : () => setSheetOpen(true)

  return (
    <article
      aria-label={preview ? 'Preview of your post' : `Post by ${authorName}`}
      className={cn(
        'relative flex flex-col overflow-hidden surface',
        hasPhoto || photoMissing ? PHOTO_CARD_HEIGHT : TEXT_CARD_HEIGHT,
      )}
    >
      {hasPhoto ? (
        <PhotoField
          post={post}
          onPhotoError={onPhotoError}
          onOpen={preview ? undefined : () => setViewerOpen(true)}
        />
      ) : photoMissing ? (
        <div className="relative flex min-h-[200px] flex-1 flex-col items-center justify-center gap-2 bg-soft pb-8 text-muted-foreground">
          <ImageOff aria-hidden="true" className="size-6" strokeWidth={1.5} />
          <p className="text-[13px]">Photo unavailable</p>
        </div>
      ) : (
        <QuoteField post={post} onOpen={openSheet} />
      )}

      <div className="relative -mt-6 grid flex-none gap-2.5 rounded-t-[24px] bg-card px-5 pt-4 pb-3 sm:px-6">
        <div className="flex items-center gap-3">
          <Avatar name={authorName} size="sm" />
          <p className="min-w-0 flex-1 truncate text-[14px] font-medium">
            {authorName}
            {isOwn && !preview && <span className="font-normal text-muted-foreground"> · you</span>}
          </p>
          <time dateTime={post.createdAt} className="shrink-0 text-[12px] text-muted-foreground">
            {preview ? 'Just now' : formatPostTime(post.createdAt)}
          </time>
        </div>

        {hasPhoto && post.body && (
          <button
            type="button"
            onClick={openSheet}
            disabled={preview}
            className="text-left disabled:cursor-default"
          >
            <span className="line-clamp-2 font-display text-[19px]/[1.25] tracking-[-0.01em]">
              {post.body}
            </span>
          </button>
        )}

        <div className="-mx-2 flex items-center gap-1">
          {preview ? (
            <span className="px-3 text-[13px] text-muted-foreground">
              Reactions and comments appear here.
            </span>
          ) : (
            <>
              <ReactionPopover
                reactions={post.reactions}
                canReact={canInteract}
                onToggle={onReact}
              />
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                aria-label={`Comments, ${post.commentCount}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-pill px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-soft hover:text-foreground"
              >
                <MessageCircle aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
                <span aria-hidden="true" className="tabular-nums">
                  {post.commentCount}
                </span>
              </button>
              {post.kind === 'showing_off' && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="ml-auto"
                  onClick={() => setSheetOpen(true)}
                >
                  {isOwn ? 'See reviews' : canInteract ? 'Review' : 'See ratings'}
                </Button>
              )}
            </>
          )}
        </div>

        <p className="text-[12px]/[1.35] text-muted-foreground">{audienceLabel(post)}</p>
      </div>

      {!preview && hasPhoto && post.photoUrl && (
        <MediaViewer
          open={viewerOpen}
          onOpenChange={setViewerOpen}
          src={post.photoUrl}
          alt={`Photo from ${authorName}${post.body ? `: ${post.body.slice(0, 120)}` : ''}`}
          author={authorName}
          when={formatPostTime(post.createdAt)}
          caption={post.body}
        />
      )}
      {!preview && (
        <PostSheet
          post={post}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          userId={userId}
          canInteract={canInteract}
          busy={busy}
          onDelete={onDelete}
          ratingsReady={ratingsReady}
          onViewPhoto={
            hasPhoto
              ? () => {
                  setSheetOpen(false)
                  setViewerOpen(true)
                }
              : undefined
          }
        />
      )}
    </article>
  )
}
