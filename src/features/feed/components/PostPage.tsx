import { ArrowLeft, FileX } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { useOnline } from '@/lib/use-online'
import { useFeedActions, usePost } from '../hooks/use-feed'
import { formatDateTime } from '@/lib/date-format'
import { postAuthorLabel } from '../labels'
import { MediaViewer } from './MediaViewer'
import { PostSheet } from './PostSheet'

/**
 * One post on its own address, /post/:id: where a notification or a "Waiting for your rating" row
 * lands. The post opens in the same sheet as in the feed, reading the post by id, so it works for a
 * post far down the feed. A post that was deleted, or that the person cannot read, gets a calm
 * message with a way back.
 */
export function PostPage({ postId }: { postId: string }) {
  const { user, status, isConfigured } = useAuth()
  const access = useAccess()
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)
  const post = usePost(postId, allowed)
  const { toggleReaction, removePost, resignPhoto } = useFeedActions()
  const online = useOnline()
  const navigate = useNavigate()
  const location = useLocation()
  const [viewerOpen, setViewerOpen] = useState(false)

  // Back to where the person came from; a link opened cold has no history, so Home.
  const leave = useCallback(() => {
    if (location.key === 'default') void navigate('/home')
    else void navigate(-1)
  }, [location.key, navigate])

  if (!isConfigured) return <GonePost description="This copy of The Mirror has no backend." />
  if (!role) {
    if (access.isError) {
      return (
        <Card>
          <ErrorState
            as="h2"
            title="Post"
            message={toAppError(access.error).message}
            onRetry={() => void access.refetch()}
          />
        </Card>
      )
    }
    return <LoadingPost />
  }
  if (!canEnter(role)) return <GonePost description="Only members of the group can read posts." />

  if (post.data === null) return <GonePost />
  if (!post.data) {
    if (post.isError) {
      return (
        <Card>
          <ErrorState
            as="h2"
            title="Post"
            message={toAppError(post.error).message}
            onRetry={() => void post.refetch()}
          />
        </Card>
      )
    }
    return <LoadingPost />
  }

  const loaded = post.data
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-3">
        <Link to="/home">
          <ArrowLeft aria-hidden="true" />
          Back to the feed
        </Link>
      </Button>
      <PostSheet
        post={loaded}
        open
        onOpenChange={(open) => {
          if (!open) leave()
        }}
        userId={user?.id ?? null}
        canInteract={role.isMember}
        isAdmin={role.isAdmin}
        online={online}
        onReact={toggleReaction}
        onDelete={(id) => {
          void removePost(id)
          void navigate('/home', { replace: true })
        }}
        onViewPhoto={loaded.photoUrl ? () => setViewerOpen(true) : undefined}
        onPhotoError={() => void resignPhoto(loaded.id, loaded.photoPath)}
      />
      {loaded.photoUrl && (
        <MediaViewer
          open={viewerOpen}
          onOpenChange={setViewerOpen}
          src={loaded.photoUrl}
          alt={`Photo from ${postAuthorLabel(loaded)}${loaded.body ? `: ${loaded.body.slice(0, 120)}` : ''}`}
          author={postAuthorLabel(loaded)}
          when={formatDateTime(loaded.createdAt)}
          caption={loaded.body}
        />
      )}
    </>
  )
}

function LoadingPost() {
  return (
    <Card>
      <LoadingState label="Loading the post…" />
    </Card>
  )
}

function GonePost({ description = 'It may have been deleted.' }: { description?: string }) {
  return (
    <Card>
      <EmptyState
        as="h2"
        icon={FileX}
        title="This post isn't here"
        description={description}
        action={
          <Button asChild variant="secondary">
            <Link to="/home">Back to the feed</Link>
          </Button>
        }
      />
    </Card>
  )
}
