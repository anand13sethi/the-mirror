import type { FeedPost } from '../types'
import { PostCard } from './PostCard'

/**
 * The feed card as it will look, for the Update page's live preview. It is the real card in its
 * static mode: nothing opens and nothing is saved, and it is labelled as a preview.
 */
export function PostPreview({ post }: { post: FeedPost }) {
  return (
    <PostCard
      post={post}
      userId={null}
      canInteract={false}
      isAdmin={false}
      online
      onReact={() => undefined}
      onDelete={() => undefined}
      onPhotoError={() => undefined}
      preview
    />
  )
}
